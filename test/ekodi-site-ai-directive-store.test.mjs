// EKODI-SITE-AI-DIRECTIVE-001 의 경계.
//
// 가짜 D1 은 SQL 에서 동작을 끌어낸다 — INSERT 열 목록, ON CONFLICT, UPDATE 의 SET·WHERE
// 를 실제로 읽어 흉내내고, D1 처럼 meta.changes 를 돌려준다. 규칙을 다시 구현하면
// 모듈과 시험이 어긋나도 통과해 버린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  SITE_AI_DIRECTIVE_CONTRACT, issueSiteAiDirective, openSiteAiDirectives,
  readSiteAiDirectives, claimSiteAiDirective, completeSiteAiDirective, cancelSiteAiDirective,
} from '../ekodi-site-ai-directive-store.js';
import {
  buildSiteAiRoster, acceptSuperAdminDirective, SUPER_ADMIN_ROLES,
} from '../ekodi-site-ai-roster.js';
import { eligibleSiteImprovementTargets } from '../ekodi-site-improvement-scheduler.js';
import { COVENANT_SITES, evaluateCovenantScorecard } from '../ekodi-covenant-objectives.js';

const FLOOR_OK = { devotion_gap_days: 0, worship_pack_ready: true, inquiry_response_days: 1, core_pages_untranslated: 0, settlement_delay_days: 0 };
const okScorecard = (over = {}) => evaluateCovenantScorecard(
  Object.fromEntries(Object.keys(COVENANT_SITES).map(k => [k, { ...FLOOR_OK, ...(over[k] || {}) }]))
);
const roster = () => buildSiteAiRoster(eligibleSiteImprovementTargets());
const churchAi = () => roster().find(r => r.siteId === 'ekodi-church');

/** 명부를 지나온 '결정' 을 만든다. 저장소는 사람의 말이 아니라 이것만 받는다. */
function decisionFor(overrides = {}, { scorecard = okScorecard() } = {}) {
  const list = roster();
  const ai = overrides.ai || churchAi();
  return acceptSuperAdminDirective({
    directive: {
      issuerRole: 'platform_admin', aiId: ai.aiId,
      action: overrides.action ?? 'draft',
      instruction: overrides.instruction ?? '교회 소개 문장을 다듬어 달라',
      crossSite: overrides.crossSite === true, material: overrides.material === true,
    },
    roster: list, scorecard,
  });
}

// ── SQL 에서 동작을 끌어내는 가짜 D1 ───────────────────────────────

function fakeDb({ failOn = null } = {}) {
  const rows = [];
  return {
    rows,
    prepare(sql) {
      if (failOn && sql.includes(failOn)) {
        return { bind: () => ({ run: async () => { throw new Error('d1 거부'); }, all: async () => { throw new Error('d1 거부'); } }) };
      }
      return {
        bind(...args) {
          return {
            async run() {
              if (/^INSERT INTO site_ai_directive/.test(sql)) {
                const cols = sql.match(/\(([^)]+)\)\s*VALUES/)[1].split(',').map(s => s.trim());
                assert.equal(cols.length, args.length, 'INSERT 열 수와 바인딩 수가 다르다');
                const row = Object.fromEntries(cols.map((c, i) => [c, args[i]]));
                if (rows.some(r => r.id === row.id)) {
                  // ON CONFLICT DO NOTHING 이면 조용히 0건, 아니면 D1 처럼 터진다.
                  if (sql.includes('ON CONFLICT(id) DO NOTHING')) return { meta: { changes: 0 } };
                  throw new Error('UNIQUE constraint failed: site_ai_directive.id');
                }
                rows.push(row);
                return { meta: { changes: 1 } };
              }
              if (/^UPDATE site_ai_directive SET/.test(sql)) {
                const setPart = sql.match(/SET\s+(.+?)\s+WHERE/)[1];
                const setCols = setPart.split(',').map(s => s.split('=')[0].trim());
                const wherePart = sql.match(/WHERE\s+(.+)$/)[1];
                // WHERE 의 ? 들은 SET 값 뒤에 순서대로 온다.
                const whereCols = [...wherePart.matchAll(/(\w+)\s*=\s*\?/g)].map(m => m[1]);
                const whereArgs = args.slice(setCols.length);
                // IS NULL 조건은 SQL 에서 그대로 읽어 적용한다.
                const mustBeNull = [...wherePart.matchAll(/(\w+)\s+IS\s+NULL/g)].map(m => m[1]);
                let changes = 0;
                for (const row of rows) {
                  if (whereCols.some((col, i) => row[col] !== whereArgs[i])) continue;
                  if (mustBeNull.some(col => row[col])) continue;
                  setCols.forEach((col, i) => { row[col] = args[i]; });
                  changes += 1;
                }
                return { meta: { changes } };
              }
              throw new Error('가짜 D1 이 모르는 SQL: ' + sql.slice(0, 60));
            },
            async all() {
              assert.match(sql, /^SELECT \* FROM site_ai_directive/);
              let out = rows.slice();
              const wherePart = (sql.match(/WHERE\s+(.+?)\s+ORDER BY/) || [])[1] || '';
              if (/ai_id\s*=\s*\?/.test(wherePart)) out = out.filter(r => r.ai_id === args[0]);
              for (const m of wherePart.matchAll(/(\w+)\s+IS\s+NULL/g)) out = out.filter(r => !r[m[1]]);
              const desc = /ORDER BY created_at DESC/.test(sql);
              assert.match(sql, /ORDER BY created_at (ASC|DESC)/);
              out.sort((a, b) => (desc ? 1 : -1) * String(b.created_at).localeCompare(String(a.created_at)));
              const limit = args[args.length - 1];
              assert.ok(Number.isInteger(limit) && limit > 0, 'LIMIT 이 정수가 아니다');
              return { results: out.slice(0, limit) };
            },
          };
        },
      };
    },
  };
}
const envWith = db => ({ DB: db });

// ── 발행: 명부를 지나온 결정만 받는다 ──────────────────────────────

test('명부를 지나온 결정만 적는다', async () => {
  const db = fakeDb();
  const out = await issueSiteAiDirective(envWith(db), {
    decision: decisionFor(), issuerRole: 'platform_admin', issuerName: '정찬균',
  });
  assert.equal(out.contract, SITE_AI_DIRECTIVE_CONTRACT);
  assert.equal(out.issued, true, out.reason);
  assert.equal(db.rows.length, 1);
  assert.equal(db.rows[0].ai_id, churchAi().aiId);
  assert.equal(db.rows[0].instruction, '교회 소개 문장을 다듬어 달라');
  assert.equal(db.rows[0].issuer_name, '정찬균');
  // 적혔다는 것이 해도 된다는 뜻이 아니다.
  assert.equal(out.executionAuthorized, false);
});

test('사람의 말을 직접 받지 않는다 — 재량 판정을 건너뛰는 두 번째 길을 만들지 않는다', async () => {
  const db = fakeDb();
  const rawLookalikes = [
    null, undefined, 'hi', 42, {},
    // 모양만 흉내낸 것들: 계약이 다르거나 accepted 가 아니다.
    { accepted: true, aiId: 'site-ai:ekodi-church', instruction: '하라', requiredApproval: 'autonomous' },
    { contract: 'ekodi.site-ai.roster.v1', accepted: false, aiId: 'x', instruction: '하라', requiredApproval: 'autonomous' },
    { contract: 'other.contract', accepted: true, aiId: 'x', instruction: '하라', requiredApproval: 'autonomous' },
  ];
  for (const decision of rawLookalikes) {
    const out = await issueSiteAiDirective(envWith(db), { decision, issuerRole: 'platform_admin', issuerName: '정찬균' });
    assert.equal(out.issued, false, JSON.stringify(decision));
    assert.equal(out.reason, 'decision_invalid');
  }
  assert.equal(db.rows.length, 0, '위조된 모양이 적혔다');
});

test('실행 허가를 들고 온 결정은 적지 않는다', async () => {
  const db = fakeDb();
  const forged = { ...decisionFor(), executionAuthorized: true };
  const out = await issueSiteAiDirective(envWith(db), { decision: forged, issuerRole: 'platform_admin', issuerName: '정찬균' });
  assert.equal(out.issued, false);
  assert.equal(out.reason, 'decision_claims_execution');
  assert.equal(db.rows.length, 0);
});

test('두 세계의 최고관리자 역할 모두 발행할 수 있고, 그 밖의 역할은 못 한다', async () => {
  for (const issuerRole of SUPER_ADMIN_ROLES) {
    const db = fakeDb();
    const out = await issueSiteAiDirective(envWith(db), { decision: decisionFor(), issuerRole, issuerName: '정찬균' });
    assert.equal(out.issued, true, issuerRole + ' 가 거부됐다: ' + out.reason);
    // 역할은 소문자로 정규화되어 저장된다 — 나중에 집계할 때 같은 역할이 갈라지지 않게.
    assert.equal(db.rows[0].issuer_role, issuerRole);
  }
  for (const issuerRole of ['tenant_admin', 'owner', 'admin', 'store_owner', '', null, undefined, 'platform_admin;x']) {
    const db = fakeDb();
    const out = await issueSiteAiDirective(envWith(db), { decision: decisionFor(), issuerRole, issuerName: '정찬균' });
    assert.equal(out.issued, false, String(issuerRole) + ' 가 통과했다');
    assert.equal(out.reason, 'issuer_not_super_admin');
    assert.equal(db.rows.length, 0);
  }
});

test('대문자 역할도 받고, 저장은 소문자로 한다', async () => {
  const db = fakeDb();
  const out = await issueSiteAiDirective(envWith(db), { decision: decisionFor(), issuerRole: '  Platform_Admin ', issuerName: '정찬균' });
  assert.equal(out.issued, true, out.reason);
  assert.equal(db.rows[0].issuer_role, 'platform_admin', '역할 표기가 갈라져 저장됐다');
});

test('누가 내렸는지 없으면 적지 않는다', async () => {
  for (const issuerName of ['', '   ', null, undefined]) {
    const db = fakeDb();
    const out = await issueSiteAiDirective(envWith(db), { decision: decisionFor(), issuerRole: 'platform_admin', issuerName });
    assert.equal(out.issued, false, JSON.stringify(issuerName));
    assert.equal(out.reason, 'issuer_name_required');
  }
});

test('승인 등급을 반드시 저장한다 — 잃으면 owner 급 지시가 자율 실행으로 오해된다', async () => {
  // 기대값을 손으로 적지 않는다. 권한 모듈이 정하는 등급을 그대로 비교한다 —
  // 베껴 적으면 권한 규칙이 바뀔 때 시험이 옛 규칙을 지키게 된다.
  for (const [action, material] of [['draft', false], ['create', false], ['publish', false], ['draft', true]]) {
    const db = fakeDb();
    const decision = decisionFor({ action, material });
    assert.equal(decision.accepted, true, action + ' 가 거부됐다: ' + decision.reason);
    await issueSiteAiDirective(envWith(db), { decision, issuerRole: 'platform_admin', issuerName: '정찬균' });
    assert.equal(db.rows[0].required_approval, decision.requiredApproval,
      action + ' 의 승인 등급이 권한 모듈의 판정과 다르게 저장됐다');
  }
});

test('행위 이름을 모르면 닫힌 쪽으로 떨어진다 — 화면은 실제 어휘만 내보여야 한다', () => {
  // 'content_copy_edit' 처럼 없는 이름을 보내면 autonomous 로 새지 않고 owner 로
  // 떨어진다(= 사람이 결정). 이 사실을 고정해 두어야, 관리 화면이 엉뚱한 행위
  // 이름을 쓸 때 "AI 가 아무것도 자율로 못 한다" 는 증상의 원인을 찾을 수 있다.
  const made_up = decisionFor({ action: 'content_copy_edit' });
  assert.equal(made_up.accepted, true);
  assert.equal(made_up.requiredApproval, 'owner', '없는 행위 이름이 자율 등급으로 샜다');
  const real = decisionFor({ action: 'draft' });
  assert.equal(real.requiredApproval, 'autonomous', 'content 묶음의 draft 가 자율이 아니다');
});

test('등급이 없는 결정은 적지 않는다', async () => {
  const db = fakeDb();
  for (const requiredApproval of [undefined, null, '', '   ']) {
    const out = await issueSiteAiDirective(envWith(db), {
      decision: { ...decisionFor(), requiredApproval }, issuerRole: 'platform_admin', issuerName: '정찬균',
    });
    assert.equal(out.issued, false, JSON.stringify(requiredApproval));
    assert.equal(out.reason, 'required_approval_missing');
  }
  assert.equal(db.rows.length, 0);
});

test('거부된 행위는 일감으로 쌓지 않고 이유를 돌려준다', async () => {
  const db = fakeDb();
  const out = await issueSiteAiDirective(envWith(db), {
    decision: { ...decisionFor(), requiredApproval: 'refused', authorityReason: '금전 행위는 사이트AI 재량 밖' },
    issuerRole: 'platform_admin', issuerName: '정찬균',
  });
  assert.equal(out.issued, false);
  assert.equal(out.reason, 'action_refused_by_authority');
  assert.equal(out.authorityReason, '금전 행위는 사이트AI 재량 밖');
  assert.equal(db.rows.length, 0, '아무도 할 수 없는 일감이 줄에 쌓였다');
});

test('같은 지시를 두 번 적지 않는다', async () => {
  const db = fakeDb();
  const args = { decision: decisionFor(), issuerRole: 'platform_admin', issuerName: '정찬균', id: 'fixed-id' };
  const first = await issueSiteAiDirective(envWith(db), args);
  const second = await issueSiteAiDirective(envWith(db), args);
  assert.equal(first.issued, true);
  assert.equal(second.issued, false);
  assert.equal(second.reason, 'duplicate_directive');
  assert.equal(db.rows.length, 1);
});

test('저장소가 없으면 적지 않고, 터져도 조용히 알린다', async () => {
  const none = await issueSiteAiDirective({}, { decision: decisionFor(), issuerRole: 'platform_admin', issuerName: '정찬균' });
  assert.equal(none.reason, 'directive_store_unavailable');
  const broken = await issueSiteAiDirective(envWith(fakeDb({ failOn: 'INSERT INTO site_ai_directive' })), {
    decision: decisionFor(), issuerRole: 'platform_admin', issuerName: '정찬균',
  });
  assert.equal(broken.issued, false);
  assert.equal(broken.reason, 'directive_write_failed');
});

// ── 수령: 남의 일감을 집어들 수 없다 ──────────────────────────────

async function seeded({ count = 1 } = {}) {
  const db = fakeDb();
  const ids = [];
  for (let i = 0; i < count; i += 1) {
    const id = 'd' + i;
    await issueSiteAiDirective(envWith(db), {
      decision: decisionFor({ instruction: '일감 ' + i }), issuerRole: 'platform_admin', issuerName: '정찬균', id,
    });
    db.rows[i].created_at = '2026-12-1' + i + 'T00:00:00.000Z';
    ids.push(id);
  }
  return { db, ids };
}

test('열린 일감은 오래된 것부터 나온다', async () => {
  const { db } = await seeded({ count: 3 });
  const out = await openSiteAiDirectives(envWith(db), { aiId: churchAi().aiId });
  assert.equal(out.available, true);
  assert.equal(out.directives.length, 3);
  assert.deepEqual(out.directives.map(d => d.instruction), ['일감 0', '일감 1', '일감 2']);
  assert.equal(out.directives[0].executionAuthorized, false);
});

test('끝났거나 거둔 일감은 열린 목록에서 빠진다', async () => {
  const { db, ids } = await seeded({ count: 3 });
  await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId, note: '문장 다듬음' });
  await cancelSiteAiDirective(envWith(db), { id: ids[1], actorRole: 'super_admin', actorName: '정찬균' });
  const out = await openSiteAiDirectives(envWith(db), { aiId: churchAi().aiId });
  assert.deepEqual(out.directives.map(d => d.instruction), ['일감 2']);
  // 지우지 않는다 — 왜 그 일을 했는지가 남아야 한다.
  assert.equal(db.rows.length, 3);
});

test('남의 일감은 집어들 수도, 끝낼 수도 없다', async () => {
  const { db, ids } = await seeded({ count: 1 });
  const otherAi = roster().find(r => r.siteId !== 'ekodi-church');
  const claim = await claimSiteAiDirective(envWith(db), { id: ids[0], aiId: otherAi.aiId });
  assert.equal(claim.claimed, false);
  assert.equal(claim.reason, 'not_claimable');
  const done = await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: otherAi.aiId, note: '내가 했다' });
  assert.equal(done.completed, false);
  assert.equal(done.reason, 'not_completable');
  assert.ok(!db.rows[0].claimed_at && !db.rows[0].completed_at, '남의 일감이 처리됐다');
});

test('집어들기는 한 번만 통한다', async () => {
  const { db, ids } = await seeded({ count: 1 });
  const first = await claimSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId });
  const second = await claimSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId });
  assert.equal(first.claimed, true, first.reason);
  assert.equal(second.claimed, false);
  assert.equal(second.reason, 'not_claimable');
  assert.equal(first.executionAuthorized, false, '집어들었다고 실행 허가가 나왔다');
});

test('무엇을 했는지 없는 완료는 완료가 아니다', async () => {
  const { db, ids } = await seeded({ count: 1 });
  for (const note of ['', '   ', null, undefined]) {
    const out = await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId, note });
    assert.equal(out.completed, false, JSON.stringify(note));
    assert.equal(out.reason, 'completion_note_required');
  }
  assert.ok(!db.rows[0].completed_at);
});

test('끝낸 일감을 다시 끝낼 수 없다', async () => {
  const { db, ids } = await seeded({ count: 1 });
  await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId, note: '처음 기록' });
  const again = await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId, note: '덮어쓰기 시도' });
  assert.equal(again.completed, false);
  assert.equal(db.rows[0].completion_note, '처음 기록', '먼저 적힌 기록이 덮였다');
});

// ── 거두기: 최고관리자만 ───────────────────────────────────────────

test('최고관리자만 지시를 거둘 수 있다', async () => {
  const { db, ids } = await seeded({ count: 1 });
  for (const actorRole of ['tenant_admin', 'owner', '', null, 'central_ai', 'super_admin;x']) {
    const out = await cancelSiteAiDirective(envWith(db), { id: ids[0], actorRole, actorName: '누군가' });
    assert.equal(out.cancelled, false, String(actorRole));
    assert.equal(out.reason, 'actor_not_super_admin');
  }
  assert.ok(!db.rows[0].cancelled_at);
  for (const actorRole of SUPER_ADMIN_ROLES) {
    const fresh = await seeded({ count: 1 });
    const out = await cancelSiteAiDirective(envWith(fresh.db), { id: fresh.ids[0], actorRole, actorName: '정찬균' });
    assert.equal(out.cancelled, true, actorRole + ' 가 거부됐다: ' + out.reason);
    assert.equal(fresh.db.rows[0].cancelled_by, '정찬균');
  }
});

test('누가 거뒀는지 없으면 거두지 않는다', async () => {
  const { db, ids } = await seeded({ count: 1 });
  for (const actorName of ['', '  ', null, undefined]) {
    const out = await cancelSiteAiDirective(envWith(db), { id: ids[0], actorRole: 'super_admin', actorName });
    assert.equal(out.cancelled, false, JSON.stringify(actorName));
    assert.equal(out.reason, 'actor_name_required');
  }
});

// ── 최고관리자 화면용 열람 ─────────────────────────────────────────

test('화면용 열람은 최근 것부터, 열린 건수와 owner 승인 대기 건수를 센다', async () => {
  const { db, ids } = await seeded({ count: 3 });
  await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId, note: '끝' });
  // 셈을 확정하려면 등급을 손으로 정한다. seeded() 의 기본 등급에 기대면
  // 권한 규칙이 바뀔 때 이 시험이 엉뚱한 이유로 깨진다.
  // 끝난 건을 owner 로 둔다. 그래야 '끝난 것도 세기' 로 망가뜨릴 때 셈이 달라지고,
  // 시험이 그것을 잡을 수 있다. 끝난 건이 autonomous 면 어떻게 망가뜨려도 셈이 같다.
  db.rows[0].required_approval = 'owner';
  db.rows[1].required_approval = 'autonomous';
  db.rows[2].required_approval = 'owner';
  const out = await readSiteAiDirectives(envWith(db), {});
  assert.equal(out.available, true);
  assert.deepEqual(out.directives.map(d => d.instruction), ['일감 2', '일감 1', '일감 0']);
  assert.equal(out.openCount, 2);
  assert.equal(out.ownerApprovalCount, 1);
});

test('아직 끝나지 않은 지시만 볼 수 있다', async () => {
  const { db, ids } = await seeded({ count: 3 });
  await completeSiteAiDirective(envWith(db), { id: ids[0], aiId: churchAi().aiId, note: '끝' });
  const out = await readSiteAiDirectives(envWith(db), { pendingOnly: true });
  assert.deepEqual(out.directives.map(d => d.instruction), ['일감 2', '일감 1']);
});

test('읽을 수 없는 것과 지시가 없는 것을 구분한다', async () => {
  const none = await readSiteAiDirectives({}, {});
  assert.equal(none.available, false, '저장소가 없는데 available 이 true 다');
  assert.equal(none.reason, 'directive_store_unavailable');
  const broken = await readSiteAiDirectives(envWith(fakeDb({ failOn: 'SELECT * FROM site_ai_directive' })), {});
  assert.equal(broken.available, false);
  assert.equal(broken.reason, 'directive_read_failed');
  // 지시가 0건인 것은 '읽을 수 있고 비어 있음' 이다.
  const empty = await readSiteAiDirectives(envWith(fakeDb()), {});
  assert.equal(empty.available, true);
  assert.equal(empty.directives.length, 0);
  const noAi = await openSiteAiDirectives(envWith(fakeDb()), { aiId: '  ' });
  assert.equal(noAi.available, false);
  assert.equal(noAi.reason, 'ai_id_required');
});

test('열람 한도는 정수로 묶는다', async () => {
  const { db } = await seeded({ count: 3 });
  for (const limit of [0, -5, 1.7, '2', NaN, undefined, 99999]) {
    const out = await readSiteAiDirectives(envWith(db), { limit });
    assert.equal(out.available, true, String(limit));
  }
  // 열린 일감 쪽도 같은 잡음을 먹인다. 한쪽만 시험하면 다른 쪽에서 LIMIT 에
  // 소수나 NaN 이 그대로 흘러가도 아무도 모른다(가짜 D1 이 정수인지 확인한다).
  for (const limit of [0, -5, 1.7, '2', NaN, undefined, 99999]) {
    const out = await openSiteAiDirectives(envWith(db), { aiId: churchAi().aiId, limit });
    assert.equal(out.available, true, '열린 일감 한도 ' + String(limit) + ' 에서 깨졌다: ' + out.reason);
  }
  assert.equal((await readSiteAiDirectives(envWith(db), { limit: 1 })).directives.length, 1);
  assert.equal((await openSiteAiDirectives(envWith(db), { aiId: churchAi().aiId, limit: 2 })).directives.length, 2);
});

// ── 표와 코드가 어긋나지 않게 ──────────────────────────────────────

test('코드가 쓰는 열이 모두 이관에 있고, 지우는 길이 없다', () => {
  const code = readFileSync(new URL('../ekodi-site-ai-directive-store.js', import.meta.url), 'utf8');
  const raw = readFileSync(new URL('../migrations/202612120015_site_ai_directives.sql', import.meta.url), 'utf8');
  // 주석은 표가 아니다. '-- execution_authorized 열을 두지 않는다' 라는 설명을
  // 열이 있다고 읽으면, 설명을 지우는 것으로 시험을 통과시킬 수 있게 된다.
  const sql = raw.split('\n').filter(line => !line.trim().startsWith('--')).join('\n');

  const insertCols = code.match(/INSERT INTO site_ai_directive \(([^)]+)\)/)[1].split(',').map(s => s.trim());
  for (const col of insertCols) {
    assert.match(sql, new RegExp('^\\s*' + col + '\\s', 'm'), '이관에 없는 열에 적는다: ' + col);
  }
  // UPDATE 가 건드리는 열도 표에 있어야 한다.
  for (const m of code.matchAll(/UPDATE site_ai_directive SET\s+(.+?)\s+WHERE/g)) {
    for (const col of m[1].split(',').map(s => s.split('=')[0].trim())) {
      assert.match(sql, new RegExp('^\\s*' + col + '\\s', 'm'), '이관에 없는 열을 고친다: ' + col);
    }
  }
  // 추가 전용: 지우는 길이 없다.
  assert.doesNotMatch(code, /DELETE FROM site_ai_directive/, '지시를 지우는 길이 생겼다');
  // 승인 등급을 고치는 길이 없다 — 발행 시점의 판정이 뒤에서 바뀌면 안 된다.
  assert.doesNotMatch(code, /SET[^;]*required_approval\s*=/, '승인 등급을 고치는 길이 생겼다');
  // 표에 실행 허가 열이 없다 — 둘 수 있는 열은 켜질 수 있다.
  assert.doesNotMatch(sql, /execution_authorized/, '실행 허가 열이 표에 생겼다');
  // 남의 일감을 막는 관문이 SQL 안에 있다.
  const guards = [...code.matchAll(/UPDATE site_ai_directive SET[^']*WHERE([^']+)/g)].map(m => m[1]);
  assert.ok(guards.length >= 2, 'UPDATE 문을 찾지 못했다');
  for (const where of guards.slice(0, 2)) {
    assert.match(where, /ai_id=\?/, 'claim·complete 에 ai_id 관문이 없다');
  }
});

test('이관은 필요한 색인을 만든다', () => {
  const sql = readFileSync(new URL('../migrations/202612120015_site_ai_directives.sql', import.meta.url), 'utf8');
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_site_ai_directive_open[\s\S]*ai_id/);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_site_ai_directive_pending/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS site_ai_directive/);
  assert.match(sql, /required_approval TEXT NOT NULL/, '승인 등급이 선택 열이 되었다');
});
