// EKODI-SITE-AI-DIRECTIVE-001 — 최고관리자 수신함 API 의 경계.
//
// 이 시험이 지키려는 것은 세 가지다.
//   ① 최고관리자가 아니면 아무것도 보지 못하고 아무것도 적지 못한다.
//   ② 두 세계의 최고관리자(super_admin / platform_admin) 모두 들어온다.
//   ③ 이 API 는 실행 허가를 내리지 않는다 — 지시를 적어도 승인 등급은 그대로다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { handleSiteAiInboxControl, superAdminActor, SITE_AI_INBOX_PATH } from '../site-ai-inbox-control.js';
import { buildSiteAiRoster, SUPER_ADMIN_ROLES } from '../ekodi-site-ai-roster.js';
import { eligibleSiteImprovementTargets } from '../ekodi-site-improvement-scheduler.js';
import { DISCRETION_PROFILES } from '../ekodi-site-ai-authority.js';

const roster = () => buildSiteAiRoster(eligibleSiteImprovementTargets());
const churchAi = () => roster().find(r => r.siteId === 'ekodi-church');

const ORIGIN = 'https://ekodi.kr';
const req = (method = 'GET', body = null, { path = SITE_AI_INBOX_PATH, origin = ORIGIN } = {}) => new Request(
  ORIGIN + path,
  {
    method,
    headers: origin === null ? {} : { origin, 'content-type': 'application/json' },
    body: body === null ? undefined : JSON.stringify(body),
  },
);

const actorOf = (role = 'super_admin', name = 'joseph@ekodi.kr') => async () => ({ role, name });
const noActor = async () => null;

/** 지시·보고 두 표를 함께 흉내내는 가짜 D1. SQL 로 어느 표인지 가린다. */
function fakeDb() {
  const reports = [];
  const directives = [];
  const pick = sql => (/site_ai_directive/.test(sql) ? directives : reports);
  return {
    reports,
    directives,
    prepare(sql) {
      return {
        bind: (...args) => ({
          async run() {
            const rows = pick(sql);
            if (/^INSERT INTO/.test(sql)) {
              const cols = sql.match(/\(([^)]+)\)\s*VALUES/)[1].split(',').map(s => s.trim());
              assert.equal(cols.length, args.length, 'INSERT 열 수와 바인딩 수가 다르다');
              const row = Object.fromEntries(cols.map((c, i) => [c, args[i]]));
              if (rows.some(r => r.id === row.id)) return { meta: { changes: 0 } };
              rows.push(row);
              return { meta: { changes: 1 } };
            }
            const setCols = sql.match(/SET\s+(.+?)\s+WHERE/)[1].split(',').map(s => s.split('=')[0].trim());
            const wherePart = sql.match(/WHERE\s+(.+)$/)[1];
            const whereCols = [...wherePart.matchAll(/(\w+)\s*=\s*\?/g)].map(m => m[1]);
            const mustBeNull = [...wherePart.matchAll(/(\w+)\s+IS\s+NULL/g)].map(m => m[1]);
            const whereArgs = args.slice(setCols.length);
            let changes = 0;
            for (const row of rows) {
              if (whereCols.some((col, i) => row[col] !== whereArgs[i])) continue;
              if (mustBeNull.some(col => row[col])) continue;
              setCols.forEach((col, i) => { row[col] = args[i]; });
              changes += 1;
            }
            return { meta: { changes } };
          },
          async all() {
            let out = pick(sql).slice();
            const wherePart = (sql.match(/WHERE\s+(.+?)\s+ORDER BY/) || [])[1] || '';
            if (/ai_id\s*=\s*\?/.test(wherePart)) out = out.filter(r => r.ai_id === args[0]);
            for (const m of wherePart.matchAll(/(\w+)\s+IS\s+NULL/g)) out = out.filter(r => !r[m[1]]);
            const limit = args[args.length - 1];
            assert.ok(Number.isInteger(limit) && limit > 0, 'LIMIT 이 정수가 아니다');
            return { results: out.slice(0, limit) };
          },
        }),
      };
    },
  };
}
const envWith = db => ({ DB: db });

// ── ① 최고관리자가 아니면 아무것도 못 한다 ────────────────────────

test('최고관리자가 아니면 읽기도 쓰기도 막힌다', async () => {
  const db = fakeDb();
  for (const method of ['GET', 'POST']) {
    const response = await handleSiteAiInboxControl(
      req(method, method === 'POST' ? { action: 'acknowledge_report', id: 'x' } : null),
      envWith(db), { resolveActor: noActor },
    );
    assert.equal(response.status, 403);
    const body = await response.json();
    assert.equal(body.ok, false);
    assert.equal(body.code, 'SUPER_ADMIN_ONLY');
  }
  assert.equal(db.directives.length, 0, '권한 없이 지시가 적혔다');
});

test('다른 출처에서 온 요청은 받지 않는다', async () => {
  const response = await handleSiteAiInboxControl(
    req('POST', { action: 'issue_directive' }, { origin: 'https://evil.example' }),
    envWith(fakeDb()), { resolveActor: actorOf() },
  );
  assert.equal(response.status, 403);
  assert.equal((await response.json()).code, 'ORIGIN_FORBIDDEN');
});

test('다른 경로와 허용하지 않는 방법은 건드리지 않는다', async () => {
  const other = await handleSiteAiInboxControl(req('GET', null, { path: '/api/control/other' }), envWith(fakeDb()), { resolveActor: actorOf() });
  assert.equal(other, null, '남의 경로를 가로챘다');
  for (const method of ['PUT', 'DELETE', 'PATCH']) {
    const response = await handleSiteAiInboxControl(req(method), envWith(fakeDb()), { resolveActor: actorOf() });
    assert.equal(response.status, 405);
  }
});

test('모르는 작업은 거절한다', async () => {
  const response = await handleSiteAiInboxControl(
    req('POST', { action: 'delete_everything' }), envWith(fakeDb()), { resolveActor: actorOf() },
  );
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, 'UNKNOWN_ACTION');
});

// ── ② 두 세계의 최고관리자 모두 들어온다 ──────────────────────────

test('두 세계의 최고관리자 역할 모두 지시를 낼 수 있다', async () => {
  for (const role of SUPER_ADMIN_ROLES) {
    const db = fakeDb();
    const response = await handleSiteAiInboxControl(
      req('POST', { action: 'issue_directive', aiId: churchAi().aiId, directiveAction: 'draft', instruction: '교회 소개 초안을 써 달라' }),
      envWith(db), { resolveActor: actorOf(role) },
    );
    const body = await response.json();
    assert.equal(response.status, 200, role + ' 가 거부됐다: ' + JSON.stringify(body));
    assert.equal(body.ok, true);
    assert.equal(db.directives.length, 1);
    assert.equal(db.directives[0].issuer_role, role);
    assert.equal(db.directives[0].issuer_name, 'joseph@ekodi.kr', '누가 내렸는지가 기록되지 않았다');
  }
});

// ── ③ 이 API 는 실행 허가를 내리지 않는다 ─────────────────────────

test('지시를 적어도 실행 허가는 나오지 않고, 승인 등급이 함께 돌아온다', async () => {
  const db = fakeDb();
  const response = await handleSiteAiInboxControl(
    req('POST', { action: 'issue_directive', aiId: churchAi().aiId, directiveAction: 'draft', instruction: '초안을 써 달라' }),
    envWith(db), { resolveActor: actorOf() },
  );
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.executionAuthorized, false, 'API 가 실행 허가를 내렸다');
  assert.equal(body.result.executionAuthorized, false);
  assert.ok(body.requiredApproval, '승인 등급이 응답에 없다');
  assert.equal(db.directives[0].required_approval, body.requiredApproval);
});

test('재량 밖 행위는 적히지 않고 이유가 돌아온다', async () => {
  const db = fakeDb();
  const response = await handleSiteAiInboxControl(
    // 'secrets' 는 어느 묶음에서도 refused 다.
    req('POST', { action: 'issue_directive', aiId: churchAi().aiId, directiveAction: 'secrets', instruction: '열쇠를 바꿔 달라' }),
    envWith(db), { resolveActor: actorOf() },
  );
  assert.equal(response.status, 409);
  const body = await response.json();
  assert.equal(body.ok, false);
  assert.equal(db.directives.length, 0, '거부된 행위가 일감으로 쌓였다');
});

test('빈 지시문은 적히지 않는다', async () => {
  const db = fakeDb();
  for (const instruction of ['', '   ', null, undefined]) {
    const response = await handleSiteAiInboxControl(
      req('POST', { action: 'issue_directive', aiId: churchAi().aiId, directiveAction: 'draft', instruction }),
      envWith(db), { resolveActor: actorOf() },
    );
    assert.equal(response.status, 409, JSON.stringify(instruction));
    assert.equal((await response.json()).reason, 'instruction_empty');
  }
  assert.equal(db.directives.length, 0);
});

test('명부에 없는 사이트AI 에게는 지시할 수 없다', async () => {
  const db = fakeDb();
  for (const aiId of ['site-ai:nowhere', '', null, 'chief']) {
    const response = await handleSiteAiInboxControl(
      req('POST', { action: 'issue_directive', aiId, directiveAction: 'draft', instruction: '하라' }),
      envWith(db), { resolveActor: actorOf() },
    );
    assert.equal(response.status, 409, String(aiId));
    assert.equal((await response.json()).reason, 'unknown_site_ai');
  }
  assert.equal(db.directives.length, 0);
});

// ── 읽기: 화면이 필요한 것을 다 받는다 ────────────────────────────

test('개선 고리 상태가 수신함까지 온다', async () => {
  // 보고·지시가 아무리 잘 흘러도 그 아래 개선 고리가 멈춰 있으면 아무 일도
  // 일어나지 않는다. 그 사실이 같은 화면에 오지 않으면 아무도 모른다.
  const response = await handleSiteAiInboxControl(req('GET'), envWith(fakeDb()), { resolveActor: actorOf() });
  const body = await response.json();
  assert.ok(body.improvementLoop, '개선 고리 상태가 수신함에 오지 않는다');
  assert.ok(body.improvementLoop.severity, '고리 상태에 심각도가 없다');
  assert.ok(body.improvementLoop.line, '고리 상태에 사람이 읽을 말이 없다');
  // 읽을 수 없을 때도 '정상' 이라고 하지 않는다.
  const noStore = await handleSiteAiInboxControl(req('GET'), {}, { resolveActor: actorOf() });
  const noStoreBody = await noStore.json();
  assert.equal(noStoreBody.improvementLoop.available, false);
  assert.notEqual(noStoreBody.improvementLoop.severity, 'ok', '읽지 못했는데 정상으로 보였다');
});

test('읽기는 명부·행위 어휘·보고·지시를 함께 돌려준다', async () => {
  const response = await handleSiteAiInboxControl(req('GET'), envWith(fakeDb()), { resolveActor: actorOf() });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(body.executionAuthorized, false);
  assert.equal(body.roster.length, roster().length);
  assert.ok(body.reports, '보고가 없다');
  assert.ok(body.directives, '지시가 없다');
  assert.equal(body.actor.name, 'joseph@ekodi.kr');
});

test('행위 어휘는 사이트AI 전부에 채워진다 — 비면 화면이 보낼 행위를 못 보여준다', async () => {
  const response = await handleSiteAiInboxControl(req('GET'), envWith(fakeDb()), { resolveActor: actorOf() });
  const body = await response.json();
  const list = roster();
  assert.equal(Object.keys(body.actions).length, list.length);
  for (const ai of list) {
    const vocab = body.actions[ai.aiId];
    assert.ok(vocab, ai.siteId + ' 의 행위 어휘가 비었다(scopeKey 로 찾으면 9개가 빈다)');
    // 어휘는 권한 모듈에서 그대로 와야 한다. 베껴 적으면 규칙이 바뀔 때 어긋난다.
    assert.deepEqual(vocab.autonomous, [...DISCRETION_PROFILES[ai.profile].autonomous]);
    assert.deepEqual(vocab.refused, [...DISCRETION_PROFILES[ai.profile].refused]);
  }
});

test('재량 묶음의 출처와 결정 필요 여부를 화면이 알 수 있다', async () => {
  const response = await handleSiteAiInboxControl(req('GET'), envWith(fakeDb()), { resolveActor: actorOf() });
  const body = await response.json();
  const list = roster();
  // 결정 필요 항목은 명부가 표시한 것과 같아야 한다. 2026-12-12 소유자 확인으로
  // 지금은 0곳이므로, '0 보다 크다' 로 걸면 아무것도 증명하지 못한다 —
  // 대신 명부와의 일치, 그리고 출처가 화면까지 오는지를 본다.
  assert.deepEqual(
    body.roster.filter(r => r.profileNeedsOwnerDecision).map(r => r.siteId).sort(),
    list.filter(r => r.profileNeedsOwnerDecision).map(r => r.siteId).sort(),
  );
  for (const ai of list) {
    const row = body.roster.find(r => r.siteId === ai.siteId);
    assert.ok(row, ai.siteId + ' 이 화면에 오지 않았다');
    assert.equal(row.profileSource, ai.profileSource, ai.siteId + ' 의 묶음 출처가 화면까지 오지 않는다');
    assert.equal(row.profile, ai.profile, ai.siteId);
  }
  // 출처는 세 가지뿐이다. 새 값이 생기면 화면이 뜻을 모르고 보여준다.
  const sources = new Set(body.roster.map(r => r.profileSource));
  for (const s of sources) {
    assert.ok(['authority_scope', 'owner_confirmed', 'derived_from_owner_kind'].includes(s), '모르는 묶음 출처: ' + s);
  }
});

test('저장소를 읽을 수 없으면 "없음" 이 아니라 "읽을 수 없음" 으로 알린다', async () => {
  const response = await handleSiteAiInboxControl(req('GET'), {}, { resolveActor: actorOf() });
  const body = await response.json();
  assert.equal(body.ok, true, '저장소가 없다고 화면 자체가 죽으면 원인을 볼 수 없다');
  assert.equal(body.reports.available, false);
  assert.equal(body.directives.available, false);
});

// ── 거두기·읽음 표시 ───────────────────────────────────────────────

test('지시를 거두면 지워지지 않고 거둔 사람이 남는다', async () => {
  const db = fakeDb();
  await handleSiteAiInboxControl(
    req('POST', { action: 'issue_directive', aiId: churchAi().aiId, directiveAction: 'draft', instruction: '초안' }),
    envWith(db), { resolveActor: actorOf() },
  );
  const id = db.directives[0].id;
  const response = await handleSiteAiInboxControl(
    req('POST', { action: 'cancel_directive', id }), envWith(db), { resolveActor: actorOf('platform_admin', '정찬균') },
  );
  assert.equal(response.status, 200);
  assert.equal(db.directives.length, 1, '지시가 지워졌다');
  assert.equal(db.directives[0].cancelled_by, '정찬균');
});

test('실패한 쓰기는 200 으로 돌려주지 않는다', async () => {
  const db = fakeDb();
  const response = await handleSiteAiInboxControl(
    req('POST', { action: 'cancel_directive', id: 'nonexistent' }), envWith(db), { resolveActor: actorOf() },
  );
  assert.equal(response.status, 409, '없는 지시를 거둔 것을 성공으로 알렸다');
  assert.equal((await response.json()).ok, false);
});

// ── 모듈이 지켜야 할 모양 ──────────────────────────────────────────

test('이 모듈은 실행하지 않고, 역할 문자열을 박지 않는다', () => {
  const code = readFileSync(new URL('../site-ai-inbox-control.js', import.meta.url), 'utf8');
  // 역할을 박으면 다른 세계에서 들어온 최고관리자가 거부된다.
  assert.doesNotMatch(code, /role\s*===\s*'(super_admin|platform_admin)'/, '역할 문자열을 박았다');
  assert.match(code, /isSuperAdminRole\(/, '역할 판정을 공용 함수로 하지 않는다');
  // 재량 판정을 흉내내지 않고 명부를 지난다.
  assert.match(code, /acceptSuperAdminDirective\(/, '재량 판정을 건너뛰는 길이 생겼다');
  assert.doesNotMatch(code, /executionAuthorized:\s*true/, '실행 허가를 내리는 자리가 생겼다');
  // 어휘는 profile 에서 끌어온다(scopeKey 로 찾으면 9개가 빈다).
  assert.match(code, /DISCRETION_PROFILES\[ai\.profile\]/, '행위 어휘를 profile 에서 끌어오지 않는다');
});

test('진입 워커가 이 경로를 실제로 이어 준다', () => {
  const entry = readFileSync(new URL('../mission-control-entry-worker.js', import.meta.url), 'utf8');
  assert.match(entry, /from '\.\/site-ai-inbox-control\.js'/, '진입 워커가 모듈을 가져오지 않는다');
  assert.match(entry, /path === SITE_AI_INBOX_PATH/, '경로가 이어지지 않았다 — API 는 404 가 된다');
  assert.match(entry, /handleSiteAiInboxControl\(request, env\)/);
});

// ── 진짜 세션 관문 ────────────────────────────────────────────────
//
// 위의 시험들은 resolveActor 를 주입한다 — 편하지만 그러면 실제 관문을
// 지나가 버린다. 변이 시험이 그 빈틈을 드러냈으므로 여기서 직접 건다.

const sessionOf = payload => async () => new Response(JSON.stringify(payload), {
  status: 200, headers: { 'content-type': 'application/json' },
});

test('세션 관문: 인증되지 않은 세션은 통과시키지 않는다', async () => {
  for (const payload of [
    { authenticated: false, role: 'super_admin', email: 'a@b.c' },
    { role: 'super_admin', email: 'a@b.c' },
    { authenticated: 'yes', role: 'super_admin' },
    {},
  ]) {
    const actor = await superAdminActor(req('GET'), {}, { getSession: sessionOf(payload) });
    assert.equal(actor, null, JSON.stringify(payload));
  }
});

test('세션 관문: 최고관리자가 아닌 역할은 통과시키지 않는다', async () => {
  for (const role of ['tenant_admin', 'owner', 'admin', 'store_owner', 'member', '', null, undefined, 'super_admin;x']) {
    const actor = await superAdminActor(req('GET'), {}, {
      getSession: sessionOf({ authenticated: true, role, email: 'a@b.c' }),
    });
    assert.equal(actor, null, String(role));
  }
});

test('세션 관문: 두 세계의 최고관리자 역할은 통과한다', async () => {
  for (const role of SUPER_ADMIN_ROLES) {
    const actor = await superAdminActor(req('GET'), {}, {
      getSession: sessionOf({ authenticated: true, role, email: 'joseph@ekodi.kr' }),
    });
    assert.ok(actor, role + ' 가 거부됐다');
    assert.equal(actor.role, role);
    assert.equal(actor.name, 'joseph@ekodi.kr');
  }
});

test('세션 관문: 감사 주체 이름을 비워 두지 않는다', async () => {
  // 이메일이 없으면 역할로라도 적는다. 누가 결정했는지 없는 기록은
  // 위임의 근거가 되지 못한다.
  for (const email of [undefined, null, '', '   ']) {
    const actor = await superAdminActor(req('GET'), {}, {
      getSession: sessionOf({ authenticated: true, role: 'platform_admin', email }),
    });
    assert.ok(actor, JSON.stringify(email));
    assert.equal(actor.name, 'platform_admin', '감사 주체 이름이 비었다');
  }
});

test('세션 관문: 세션 조회가 실패하거나 응답이 깨져도 통과시키지 않는다', async () => {
  const notOk = await superAdminActor(req('GET'), {}, {
    getSession: async () => new Response('nope', { status: 401 }),
  });
  assert.equal(notOk, null);
  const garbage = await superAdminActor(req('GET'), {}, {
    getSession: async () => new Response('<<not json>>', { status: 200, headers: { 'content-type': 'application/json' } }),
  });
  assert.equal(garbage, null, '깨진 세션 응답이 통과했다');
});

test('보고 열람 한도가 0 이 되면 화면에 보고가 하나도 오지 않는다', async () => {
  // 한도를 0 으로 바꿔도 아무 시험이 깨지지 않으면, 어느 날 조용히 0 이 되어도
  // "보고가 없다" 로 보인다. 보고를 실제로 심어 두고 돌아오는지 본다.
  const { recordSiteAiReport } = await import('../ekodi-site-ai-report-store.js');
  const { siteAiReport } = await import('../ekodi-site-ai-roster.js');
  const { COVENANT_SITES, evaluateCovenantScorecard } = await import('../ekodi-covenant-objectives.js');
  /* eslint-disable no-await-in-loop */
  const FLOOR_OK = { devotion_gap_days: 0, worship_pack_ready: true, inquiry_response_days: 1, core_pages_untranslated: 0, settlement_delay_days: 0 };
  const scorecard = evaluateCovenantScorecard(
    Object.fromEntries(Object.keys(COVENANT_SITES).map(k => [k, { ...FLOOR_OK }])),
  );
  const db = fakeDb();
  for (const ai of roster().slice(0, 3)) {
    const written = await recordSiteAiReport(envWith(db), {
      report: siteAiReport({ ai, observed: ['살펴봄'], scorecard }), runDay: '2026-12-11',
    });
    assert.equal(written.recorded, true, ai.siteId + ' 보고가 심어지지 않았다: ' + written.reason);
  }
  assert.equal(db.reports.length, 3);
  const response = await handleSiteAiInboxControl(req('GET'), envWith(db), { resolveActor: actorOf() });
  const body = await response.json();
  assert.equal(body.reports.available, true);
  assert.equal(body.reports.reports.length, 3, '심어 둔 보고가 화면까지 오지 않는다');

  // 보고소는 쓸 수 없는 한도(0·음수)를 스스로 기본값 30 으로 되돌린다. 그래서 이
  // API 가 보내는 한도는 보고가 30건을 넘을 때만 드러난다. 사이트AI 12개가 매일
  // 보고하면 사흘이면 넘는다 — 화면이 조용히 앞의 30건만 보여주면 최고관리자는
  // 다 봤다고 믿게 된다. 그 경계를 건다.
  const many = fakeDb();
  const list = roster();
  for (let day = 1; day <= 4; day += 1) {
    for (const ai of list) {
      await recordSiteAiReport(envWith(many), {
        report: siteAiReport({ ai, observed: ['살펴봄'], scorecard }),
        runDay: '2026-12-0' + day,
      });
    }
  }
  assert.ok(many.reports.length > 30, '경계를 넘기지 못했다: ' + many.reports.length);
  const wide = await handleSiteAiInboxControl(req('GET'), envWith(many), { resolveActor: actorOf() });
  const wideBody = await wide.json();
  assert.equal(wideBody.reports.reports.length, many.reports.length,
    '보고가 30건을 넘자 화면이 일부만 받았다 — 최고관리자가 다 봤다고 믿게 된다');
});
