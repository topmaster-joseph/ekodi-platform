// EKODI-SITE-AI-REPORT-001 의 경계.
//
// 가짜 D1 은 SQL 에서 동작을 끌어낸다 — 열 목록, ON CONFLICT, WHERE 조건을 읽어
// 그대로 흉내낸다. 규칙을 다시 구현하면 모듈과 시험이 어긋나도 통과해 버린다.
import test from 'node:test';
import assert from 'node:assert/strict';

import {
  SITE_AI_REPORT_CONTRACT, recordSiteAiReport, readSiteAiReports,
  acknowledgeSiteAiReport, presentSiteAiReportRow,
} from '../ekodi-site-ai-report-store.js';
import { buildSiteAiRoster, siteAiReport, SUPER_ADMIN_ROLE } from '../ekodi-site-ai-roster.js';
import { eligibleSiteImprovementTargets } from '../ekodi-site-improvement-scheduler.js';
import { COVENANT_SITES, evaluateCovenantScorecard } from '../ekodi-covenant-objectives.js';

const FLOOR_OK = { devotion_gap_days: 0, worship_pack_ready: true, inquiry_response_days: 1, core_pages_untranslated: 0, settlement_delay_days: 0 };
const okScorecard = (over = {}) => evaluateCovenantScorecard(
  Object.fromEntries(Object.keys(COVENANT_SITES).map(k => [k, { ...FLOOR_OK, ...(over[k] || {}) }]))
);
const roster = () => buildSiteAiRoster(eligibleSiteImprovementTargets());
const churchAi = () => roster().find(r => r.siteId === 'ekodi-church');

// ── SQL 에서 동작을 끌어내는 가짜 D1 ───────────────────────────────

function fakeDb({ failOn = null } = {}) {
  const rows = [];
  const api = {
    rows,
    prepare(sql) {
      if (failOn && sql.includes(failOn)) {
        return { bind: () => ({ run: async () => { throw new Error('d1 거부'); }, all: async () => { throw new Error('d1 거부'); } }) };
      }
      return {
        bind(...args) {
          return {
            async run() {
              if (/^INSERT INTO site_ai_report/.test(sql)) {
                const cols = sql.match(/\(([^)]+)\)\s*VALUES/)[1].split(',').map(s => s.trim());
                assert.equal(cols.length, args.length, 'INSERT 열 수와 바인딩 수가 다르다');
                const row = Object.fromEntries(cols.map((c, i) => [c, args[i]]));
                const pk = sql.includes('ON CONFLICT(id) DO NOTHING');
                if (pk && rows.some(r => r.id === row.id)) return { success: true };
                if (!pk && rows.some(r => r.id === row.id)) throw new Error('UNIQUE constraint failed: site_ai_report.id');
                rows.push(row);
                return { success: true };
              }
              if (/^UPDATE site_ai_report SET/.test(sql)) {
                const sets = sql.match(/SET\s+(.+?)\s+WHERE/)[1].split(',').map(s => s.split('=')[0].trim());
                const whereCols = sql.match(/WHERE\s+(.+)$/)[1];
                const idIndex = sets.length; // SET 값들 다음이 WHERE 의 ?
                const requiresUnacked = /acknowledged_at IS NULL/.test(whereCols);
                for (const row of rows) {
                  if (row.id !== args[idIndex]) continue;
                  if (requiresUnacked && row.acknowledged_at) continue;
                  sets.forEach((col, i) => { row[col] = args[i]; });
                }
                return { success: true };
              }
              throw new Error('가짜 D1 이 모르는 SQL: ' + sql.slice(0, 50));
            },
            async all() {
              assert.match(sql, /^SELECT \* FROM site_ai_report/);
              let out = rows.slice();
              if (/WHERE acknowledged_at IS NULL/.test(sql)) out = out.filter(r => !r.acknowledged_at);
              assert.match(sql, /ORDER BY created_at DESC/);
              out.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
              const limit = args[args.length - 1];
              assert.ok(Number.isInteger(limit) && limit > 0, 'LIMIT 이 정수가 아니다');
              return { results: out.slice(0, limit) };
            },
          };
        },
      };
    },
  };
  return api;
}
const envWith = db => ({ DB: db });

// ── 적는다 ──────────────────────────────────────────────────────────

test('보고 한 건이 적힌다', async () => {
  const db = fakeDb();
  const report = siteAiReport({ ai: churchAi(), observed: ['첫 화면 느림'], acted: ['문구 수선'], proposed: ['이미지 축소'], scorecard: okScorecard() });
  const out = await recordSiteAiReport(envWith(db), { report, runDay: '2026-12-11', taskId: 'task-1' });
  assert.equal(out.recorded, true);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].site_id, 'ekodi-church');
  assert.equal(db.rows[0].reports_to, SUPER_ADMIN_ROLE);
  assert.deepEqual(JSON.parse(db.rows[0].observed), ['첫 화면 느림']);
});

test('같은 실행에서 두 번 적지 않는다', async () => {
  const db = fakeDb();
  const report = siteAiReport({ ai: churchAi(), scorecard: okScorecard() });
  const args = { report, runDay: '2026-12-11', taskId: 'task-1' };
  assert.equal((await recordSiteAiReport(envWith(db), args)).recorded, true);
  assert.equal((await recordSiteAiReport(envWith(db), args)).recorded, true);
  assert.equal(db.rows.length, 1, '같은 실행의 보고가 두 줄이 되었다');
});

test('명부가 만들지 않은 보고는 적지 않는다', async () => {
  const db = fakeDb();
  for (const report of [null, undefined, {}, 'report', { ok: true }, { contract: 'other', ok: true },
                        { contract: 'ekodi.site-ai.roster.v1', ok: false, reason: 'unknown_site_ai' }]) {
    const out = await recordSiteAiReport(envWith(db), { report, runDay: '2026-12-11' });
    assert.equal(out.recorded, false, JSON.stringify(report));
    assert.equal(out.reason, 'report_invalid');
  }
  assert.equal(db.rows.length, 0);
});

test('어느 실행에서 나온 보고인지 없으면 적지 않는다', async () => {
  const db = fakeDb();
  const report = siteAiReport({ ai: churchAi(), scorecard: okScorecard() });
  // 달력에 없는 날짜도 거른다. 잘라내기로 모양만 맞추면 13월 99일이 통과한다.
  for (const runDay of [undefined, null, '', '2026-12', '20261211', 'today', '2026-13-99x', 0, {},
                        '2026-13-01', '2026-00-10', '2026-02-30', '2026-12-32', '2026-12-00', '2025-02-29']) {
    const out = await recordSiteAiReport(envWith(db), { report, runDay });
    assert.equal(out.recorded, false, JSON.stringify(runDay));
    assert.equal(out.reason, 'run_day_required');
  }
  assert.equal(db.rows.length, 0);
});

test('달력에 있는 날짜는 받는다', async () => {
  const db = fakeDb();
  const report = siteAiReport({ ai: churchAi(), scorecard: okScorecard() });
  for (const runDay of ['2026-12-11', '2024-02-29', '2026-01-01', '2026-12-31']) {
    assert.equal((await recordSiteAiReport(envWith(db), { report, runDay })).recorded, true, runDay);
  }
});

test('저장소가 없거나 쓰기가 실패해도 던지지 않는다', async () => {
  const report = siteAiReport({ ai: churchAi(), scorecard: okScorecard() });
  for (const env of [{}, { DB: null }, { DB: {} }, null, undefined]) {
    const out = await recordSiteAiReport(env, { report, runDay: '2026-12-11' });
    assert.equal(out.recorded, false);
    assert.equal(out.reason, 'report_store_unavailable');
  }
  const out = await recordSiteAiReport(envWith(fakeDb({ failOn: 'INSERT INTO site_ai_report' })), { report, runDay: '2026-12-11' });
  assert.equal(out.recorded, false);
  assert.equal(out.reason, 'report_write_failed');
});

test('바닥이 깨진 사이트의 보류 사실이 보고에 남는다', async () => {
  const db = fakeDb();
  const report = siteAiReport({ ai: churchAi(), proposed: ['신규 기능'], scorecard: okScorecard({ church: { devotion_gap_days: 7 } }) });
  await recordSiteAiReport(envWith(db), { report, runDay: '2026-12-11' });
  assert.equal(db.rows[0].proposals_withheld, 1);
  assert.deepEqual(JSON.parse(db.rows[0].proposed), [], '보류했는데 제안이 적혔다');
  assert.match(JSON.parse(db.rows[0].decision_needed)[0], /언약 바닥/);
});

test('목록은 길이를 제한해 담는다', async () => {
  const db = fakeDb();
  // 명부가 이미 20개로 자르므로, 저장소 자체의 상한을 보려면 계약만 맞춘 보고를
  // 손으로 만들어 먹인다. 두 겹 중 한 겹만 믿으면 다른 겹이 사라져도 모른다.
  const base = siteAiReport({ ai: churchAi(), scorecard: okScorecard() });
  const raw = { ...base, observed: Array.from({ length: 40 }, (_, i) => '항목 ' + i) };
  await recordSiteAiReport(envWith(db), { report: raw, runDay: '2026-12-11' });
  assert.equal(JSON.parse(db.rows[0].observed).length, 20, '저장소의 길이 상한이 사라졌다');
  // 빈 항목과 공백은 담지 않는다.
  const db2 = fakeDb();
  await recordSiteAiReport(envWith(db2), { report: { ...base, acted: ['한 일', '', '   ', null] }, runDay: '2026-12-11' });
  assert.deepEqual(JSON.parse(db2.rows[0].acted), ['한 일']);
});

// ── 읽는다 ──────────────────────────────────────────────────────────

test('최근 보고를 읽고 결정 필요 건수를 함께 준다', async () => {
  const db = fakeDb();
  const list = roster();
  for (const [i, ai] of list.slice(0, 3).entries()) {
    const report = siteAiReport({ ai, decisionNeeded: i === 0 ? ['예산 승인'] : [], scorecard: okScorecard() });
    await recordSiteAiReport(envWith(db), { report, runDay: '2026-12-1' + (i + 1) });
  }
  const view = await readSiteAiReports(envWith(db));
  assert.equal(view.available, true);
  assert.equal(view.reports.length, 3);
  assert.equal(view.reportsTo, SUPER_ADMIN_ROLE);
  // 유도된 묶음은 명부가 '결정 필요' 에 자동으로 올리므로 최소 1건 이상이다.
  assert.ok(view.decisionNeededCount >= 1);
  assert.equal(view.unacknowledgedCount, 3);
});

test('읽지 않은 보고만 따로 볼 수 있다', async () => {
  const db = fakeDb();
  const list = roster();
  for (const [i, ai] of list.slice(0, 2).entries()) {
    await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai, scorecard: okScorecard() }), runDay: '2026-12-1' + (i + 1) });
  }
  await acknowledgeSiteAiReport(envWith(db), { id: db.rows[0].id, actorRole: SUPER_ADMIN_ROLE, actorName: '최고관리자' });
  const pending = await readSiteAiReports(envWith(db), { pendingOnly: true });
  assert.equal(pending.reports.length, 1);
  assert.equal(pending.reports[0].acknowledged, false);
});

test('저장소가 없으면 보고가 없다고 말하지 않는다', async () => {
  for (const env of [{}, { DB: null }, null, undefined]) {
    const view = await readSiteAiReports(env);
    assert.equal(view.available, false, '읽을 수 없는 것을 비어 있다고 말했다');
    assert.deepEqual(view.reports, []);
  }
  const broken = await readSiteAiReports(envWith(fakeDb({ failOn: 'SELECT * FROM site_ai_report' })));
  assert.equal(broken.available, false);
  assert.equal(broken.reason, 'report_read_failed');
});

test('엉뚱한 limit 은 기본값으로 떨어진다', async () => {
  const db = fakeDb();
  await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai: churchAi(), scorecard: okScorecard() }), runDay: '2026-12-11' });
  for (const limit of [0, -5, 1.5, NaN, null, undefined, 'ten', {}, 9999]) {
    const view = await readSiteAiReports(envWith(db), { limit });
    assert.equal(view.available, true, JSON.stringify(limit));
  }
});

// ── 읽음 표시 ───────────────────────────────────────────────────────

test('최고관리자만 읽음 표시를 할 수 있다', async () => {
  const db = fakeDb();
  await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai: churchAi(), scorecard: okScorecard() }), runDay: '2026-12-11' });
  for (const actorRole of ['site_admin', 'tenant_admin', '', undefined, null, 'central_ai', 'platform_admin;x']) {
    const out = await acknowledgeSiteAiReport(envWith(db), { id: db.rows[0].id, actorRole, actorName: '누군가' });
    assert.equal(out.acknowledged, false, JSON.stringify(actorRole));
    assert.equal(out.reason, 'actor_not_super_admin');
  }
  assert.ok(!db.rows[0].acknowledged_at, '권한 없는 표시가 기록되었다');
});

test('두 세계의 최고관리자 역할 모두 읽음 표시를 할 수 있다', async () => {
  // EKODI 세션은 'super_admin', Supabase 프로필은 'platform_admin' 으로 같은 두 사람을
  // 부른다. 한쪽만 받으면 다른 문으로 들어온 최고관리자가 거부되고, 보고는 쌓이는데
  // 아무도 확인할 수 없는 상태가 된다.
  for (const actorRole of ['super_admin', 'platform_admin', '  Super_Admin  ']) {
    const db = fakeDb();
    await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai: churchAi(), scorecard: okScorecard() }), runDay: '2026-12-11' });
    const out = await acknowledgeSiteAiReport(envWith(db), { id: db.rows[0].id, actorRole, actorName: '정찬균' });
    assert.equal(out.acknowledged, true, actorRole + ' 가 거부됐다: ' + out.reason);
    assert.ok(db.rows[0].acknowledged_at, actorRole + ' 의 표시가 기록되지 않았다');
    assert.equal(db.rows[0].acknowledged_by, '정찬균');
  }
});

test('누가 읽었는지 없으면 표시하지 않는다', async () => {
  const db = fakeDb();
  await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai: churchAi(), scorecard: okScorecard() }), runDay: '2026-12-11' });
  for (const actorName of ['', '   ', null, undefined]) {
    const out = await acknowledgeSiteAiReport(envWith(db), { id: db.rows[0].id, actorRole: SUPER_ADMIN_ROLE, actorName });
    assert.equal(out.reason, 'actor_name_required', JSON.stringify(actorName));
  }
  for (const id of ['', '  ', null, undefined]) {
    const out = await acknowledgeSiteAiReport(envWith(db), { id, actorRole: SUPER_ADMIN_ROLE, actorName: '최고관리자' });
    assert.equal(out.reason, 'id_required', JSON.stringify(id));
  }
});

test('먼저 읽은 사람의 기록을 덮지 않는다', async () => {
  const db = fakeDb();
  await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai: churchAi(), scorecard: okScorecard() }), runDay: '2026-12-11' });
  const id = db.rows[0].id;
  await acknowledgeSiteAiReport(envWith(db), { id, actorRole: SUPER_ADMIN_ROLE, actorName: '첫째 최고관리자' });
  const first = db.rows[0].acknowledged_by;
  await acknowledgeSiteAiReport(envWith(db), { id, actorRole: SUPER_ADMIN_ROLE, actorName: '둘째 최고관리자' });
  assert.equal(db.rows[0].acknowledged_by, first, '먼저 읽은 사람의 기록이 덮였다');
});

test('읽음 표시가 보고 내용을 건드리지 않는다', async () => {
  const db = fakeDb();
  const report = siteAiReport({ ai: churchAi(), observed: ['원문'], acted: ['한 일'], scorecard: okScorecard() });
  await recordSiteAiReport(envWith(db), { report, runDay: '2026-12-11' });
  const before = { ...db.rows[0] };
  await acknowledgeSiteAiReport(envWith(db), { id: before.id, actorRole: SUPER_ADMIN_ROLE, actorName: '최고관리자' });
  for (const key of ['observed', 'acted', 'proposed', 'decision_needed', 'site_id', 'ai_id', 'proposals_withheld']) {
    assert.deepEqual(db.rows[0][key], before[key], key + ' 가 바뀌었다');
  }
});

// ── 사람이 읽을 모양 ───────────────────────────────────────────────

test('깨진 줄도 빈 자리로 읽어낸다', () => {
  // 자리를 잃으면 '결정 필요' 가 조용히 사라진다.
  const row = presentSiteAiReportRow({ id: 'x', observed: 'not json', decision_needed: null, proposals_withheld: 'yes' });
  for (const key of ['observed', 'acted', 'proposed', 'decisionNeeded']) assert.deepEqual(row[key], [], key);
  assert.equal(row.reportsTo, SUPER_ADMIN_ROLE);
  assert.equal(row.proposalsWithheld, false, '참값 아닌 것을 보류로 읽었다');
  assert.equal(presentSiteAiReportRow({ proposals_withheld: 1 }).proposalsWithheld, true);
  assert.throws(() => { row.id = 'y'; }, TypeError);
});

test('모든 결과는 바꿀 수 없다', async () => {
  const db = fakeDb();
  const out = await recordSiteAiReport(envWith(db), { report: siteAiReport({ ai: churchAi(), scorecard: okScorecard() }), runDay: '2026-12-11' });
  assert.throws(() => { out.recorded = false; }, TypeError);
  const view = await readSiteAiReports(envWith(db));
  assert.throws(() => { view.reports.push({}); }, TypeError);
  assert.equal(view.contract, SITE_AI_REPORT_CONTRACT);
});

// ── 마이그레이션과 코드가 같은 표를 본다(표류 방지) ────────────────

test('코드가 쓰는 열이 마이그레이션에 모두 있다', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync(new URL('../migrations/202612112330_site_ai_reports.sql', import.meta.url), 'utf8');
  const code = readFileSync(new URL('../ekodi-site-ai-report-store.js', import.meta.url), 'utf8');
  const insert = code.match(/INSERT INTO site_ai_report \(([^)]+)\)/);
  assert.ok(insert, '코드에서 INSERT 열 목록을 찾지 못했다');
  for (const col of insert[1].split(',').map(s => s.trim())) {
    assert.match(sql, new RegExp('^\\s*' + col + '\\s', 'm'), `마이그레이션에 ${col} 열이 없다`);
  }
  // 읽음 표시 열도 함께 확인한다.
  for (const col of ['acknowledged_at', 'acknowledged_by']) assert.match(sql, new RegExp('^\\s*' + col + '\\s', 'm'), col);
  // 추가 전용을 지키는 장치.
  assert.match(sql, /ON site_ai_report\(ai_id, run_day, task_id\)/, '같은 실행의 중복을 막는 색인이 없다');
  assert.doesNotMatch(code, /DELETE FROM site_ai_report/, '보고를 지우는 경로가 생겼다');
});

// ── 개선 고리에 실제로 연결되었는가 ─────────────────────────────────

test('개선 고리가 사이트AI 이름으로 보고를 남긴다', async () => {
  // 모듈만 있고 불리지 않으면 아무것도 고쳐지지 않는다. 호출 자리를 본다.
  const { readFileSync } = await import('node:fs');
  const worker = readFileSync(new URL('../ai-control-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /ekodi-site-ai-report-store\.js/, 'ai-control-worker 가 보고 저장소를 불러오지 않는다');
  assert.match(worker, /ekodi-site-ai-roster\.js/, 'ai-control-worker 가 명부를 불러오지 않는다');
  assert.match(worker, /^async function fileSiteAiImprovementReport\(/m, '보고 함수가 없다');
  // 성공·클라우드·실패 세 갈래 모두에서 보고한다. 실패를 조용히 넘기면
  // 최고관리자는 고리가 멈춘 것을 모른다.
  const calls = worker.match(/await fileSiteAiImprovementReport\(/g) || [];
  assert.ok(calls.length >= 3, `보고 호출이 ${calls.length}곳뿐 — 성공·클라우드·실패 세 갈래를 모두 덮어야 한다`);
  // 과제 기록에 그 사이트의 AI 이름이 남는다.
  assert.match(worker, /siteAiId:siteAiFor\(claim\.site\.id\)\?\.aiId\|\|null/, '과제에 사이트AI 이름을 남기지 않는다');
});

test('보고가 실패해도 개선 작업을 막지 않는다', async () => {
  const { readFileSync } = await import('node:fs');
  const worker = readFileSync(new URL('../ai-control-worker.js', import.meta.url), 'utf8');
  const body = worker.match(/async function fileSiteAiImprovementReport[\s\S]*?\n\}/)[0];
  assert.match(body, /try\{/, '보고가 감싸이지 않았다 — 실패가 개선을 멈춘다');
  assert.match(body, /catch\(error\)\{return\{recorded:false/, '보고 실패를 삼키지 않는다');
  // 명부에서 못 찾아도 멈추지 않는다.
  assert.match(body, /site_ai_not_in_roster/);
});
