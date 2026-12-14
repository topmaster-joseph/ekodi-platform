import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleUserCommand, parseIntent, principalKindFromClaims } from '../ekodi-user-command.js';
import { handleContacts } from '../ekodi-contacts.js';
import { applyContactRule, appendLogLines, classifyDuplicate, formatRegistrationName, isYYMMDD, normalizePhone } from '../ekodi-contact-rules.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, args = []) => ({
    sql, args,
    bind: (...v) => st(sql, v),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { raw: db, prepare: sql => st(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
// 합성 테스트 데이터(실존 인물 아님).
const SELF = '010-0000-1111', OTHER = '010-0000-2222';
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const tokenFor = (user, claims = {}) => `h.${b64({ sub: user, ...claims })}.s`;
const USERS = { A: { id: 'user-a', email: 'a@example.test', email_confirmed_at: '2026-01-01' }, B: { id: 'user-b', email: 'b@example.test', email_confirmed_at: '2026-01-01' } };

function installAuth() {
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init = {}) => {
    const auth = String(init.headers?.authorization || init.headers?.Authorization || '');
    const sub = JSON.parse(Buffer.from(auth.split('.')[1] || 'e30', 'base64url').toString()).sub;
    const user = Object.values(USERS).find(u => u.id === sub);
    if (String(url).includes('/auth/v1/user')) return user ? new Response(JSON.stringify(user)) : new Response('{}', { status: 401 });
    if (String(url).includes('current_site_activity_contexts')) return new Response('[]');
    return original(url, init);
  };
  return () => { globalThis.fetch = original; };
}
const req = (method, path, token, body, extra = {}) => new Request(`https://ekodi.kr${path}`, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...extra }, body: body ? JSON.stringify(body) : undefined });
const call = async (env, ...a) => { const r = await handleUserCommand(req(...a), env); return { status: r.status, body: await r.json() }; };

test('rule helpers: name format, phones, dates, memo append', () => {
  assert.equal(formatRegistrationName({ country: '우즈베키스탄', name: '테스트', note: '유학생' }), '우즈베키스탄.테스트.유학생');
  assert.equal(formatRegistrationName({ country: 'A.B', name: 'x' }), 'A·B.x');
  assert.equal(normalizePhone('+82 10-0000-1111'), '01000001111');
  assert.equal(isYYMMDD('261214'), true); assert.equal(isYYMMDD('261332'), false);
  const r = applyContactRule('country-name-note', { country: '우즈베키스탄', name: '테스트', note: '유학생', profile: '근무 가능 시간 주말', phones: [{ value: SELF, owner: 'self' }, { value: OTHER, owner: 'other' }], logs: [{ date: '261214', kind: 'received', text: '연락처 접수' }] });
  assert.deepEqual(r.entry.phones.map(p => p.value), ['01000001111']);
  assert.ok(r.warnings.includes('NON_SELF_PHONE_EXCLUDED'));
  assert.equal(r.entry.memo, '우즈베키스탄.테스트.유학생\n근무 가능 시간 주말\n261214 [정보접수] 연락처 접수');
  assert.deepEqual(applyContactRule('country-name-note', { name: 'x', logs: [{ date: '2612', text: 'y' }] }).errors, ['INVALID_LOG_DATE']);
  const a = appendLogLines('L1\nL2\n261214 [정보접수] 연락처 접수', [{ date: '261214', kind: 'received', text: '연락처 접수' }, { date: '261220', kind: 'meeting', text: '첫 만남' }]);
  assert.equal(a.memo, 'L1\nL2\n261214 [정보접수] 연락처 접수\n261220 [만남] 첫 만남');
  assert.equal(a.added.length, 1);
});

test('duplicate classification separates same person and homonyms', () => {
  const entries = [{ id: '1', name: '한국.홍길동.교회', phones: [{ value: '01000001111' }] }, { id: '2', name: '일본.홍길동', phones: [] }];
  assert.equal(classifyDuplicate(entries, { name: '미국.새사람', phones: [{ value: '010-0000-1111' }] }).decision, 'SAME_PERSON');
  const homonym = classifyDuplicate(entries, { name: '중국.홍길동', phones: [{ value: '01099998888' }] });
  assert.equal(homonym.decision, 'NEEDS_CONFIRMATION'); assert.equal(homonym.reason, 'POSSIBLE_HOMONYM');
  assert.equal(classifyDuplicate(entries, { name: '중국.새사람', phones: [] }).decision, 'NEW');
});

test('intent parsing and principal classification', () => {
  assert.equal(parseIntent('에코디 주소록에 등록해줘'), 'contacts.create');
  assert.equal(parseIntent('주소록에서 찾아줘'), 'contacts.search');
  assert.equal(parseIntent('에코디 일정에 등록해줘'), 'unsupported');
  assert.equal(principalKindFromClaims({}).kind, 'first-party');
  assert.equal(principalKindFromClaims({ client_id: 'c1', ekodi_ai_client: true }).kind, 'delegated');
});

test('end-to-end: auth, rule, create, re-read, idempotency, isolation, delegation, revoke', async () => {
  const restore = installAuth();
  const logs = []; const origError = console.error; console.error = (...a) => logs.push(a.join(' '));
  try {
    const env = { DB: d1() };
    env.DB.raw.exec(`CREATE TABLE mail_accounts (id INTEGER PRIMARY KEY, owner_type TEXT, owner_key TEXT, provider TEXT, email_address TEXT, connection_status TEXT, enabled INTEGER DEFAULT 1, last_error TEXT DEFAULT '', created_by_email TEXT, updated_at TEXT);
      CREATE TABLE mail_credentials (id TEXT, account_id INTEGER UNIQUE, provider TEXT, credential_ciphertext TEXT, credential_iv TEXT, scopes TEXT, token_type TEXT, created_at TEXT, updated_at TEXT, last_refreshed_at TEXT);`);
    const A = tokenFor('user-a'), B = tokenFor('user-b');
    // 미인증 → AUTH_REQUIRED + 해결 경로
    let r = await call(env, 'GET', '/api/ekodi/auth/status');
    assert.equal(r.status, 401); assert.equal(r.body.code, 'AUTH_REQUIRED'); assert.ok(r.body.resolution.url);
    r = await call(env, 'GET', '/api/ekodi/auth/status', A);
    assert.equal(r.body.mcpRequired, false); assert.equal(r.body.principal, 'first-party');
    r = await call(env, 'POST', '/api/ekodi/contact-rules', A, { preset: 'country-name-note' });
    assert.equal(r.body.preset, 'country-name-note');

    const input = { country: '우즈베키스탄', name: '테스트', note: '유학생', profile: '인물정보', phones: [{ value: SELF, owner: 'self' }, { value: OTHER, owner: 'other' }], logs: [{ date: '261214', kind: 'received', text: '연락처 확인' }] };
    r = await call(env, 'POST', '/api/ekodi/commands', A, { text: '에코디 주소록에 등록해줘', input }, { 'idempotency-key': 'k1' });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.state, 'verified'); assert.equal(r.body.result.verification.verified, true);
    const entryId = r.body.result.entryId; const taskId = r.body.taskId;
    // 중복 실행 방지
    const again = await call(env, 'POST', '/api/ekodi/commands', A, { text: '에코디 주소록에 등록해줘', input }, { 'idempotency-key': 'k1' });
    assert.equal(again.body.duplicate, true); assert.equal(again.body.taskId, taskId);
    const rows = env.DB.raw.prepare('SELECT * FROM contacts_book_entries').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].memo, '우즈베키스탄.테스트.유학생\n인물정보\n261214 [정보접수] 연락처 확인');
    assert.equal(rows[0].group_label, '우즈베키스탄');
    assert.equal(rows[0].phones, JSON.stringify([{ value: '01000001111', label: 'mobile' }]));
    // 원장에 개인정보 없음
    const ledger = JSON.stringify(env.DB.raw.prepare('SELECT * FROM ekodi_user_commands').all());
    for (const pii of ['테스트', '01000001111', '인물정보']) assert.ok(!ledger.includes(pii), `ledger leaks ${pii}`);
    // 같은 번호 재등록 → 기존 연락처에 기록만 추가
    r = await call(env, 'POST', '/api/ekodi/commands', A, { intent: 'contacts.create', input: { ...input, logs: [{ date: '261220', kind: 'meeting', text: '첫 만남' }] } }, { 'idempotency-key': 'k2' });
    assert.equal(r.body.result.action, 'memo_appended'); assert.equal(r.body.result.entryId, entryId);
    assert.ok(env.DB.raw.prepare('SELECT memo FROM contacts_book_entries').get().memo.endsWith('\n261220 [만남] 첫 만남'));
    // 동명이인 → 사람 확인 단계
    r = await call(env, 'POST', '/api/ekodi/commands', A, { intent: 'contacts.create', input: { ...input, phones: [{ value: '010-0000-3333', owner: 'self' }] } }, { 'idempotency-key': 'k3' });
    assert.equal(r.body.state, 'human_gate'); assert.ok(!JSON.stringify(r.body.result.candidates).includes('테스트'));
    // 검증 재조회
    r = await call(env, 'POST', `/api/ekodi/commands/${taskId}/verify`, A, {});
    assert.equal(r.body.present, true);
    // 타인 격리
    r = await call(env, 'GET', `/api/ekodi/commands/${taskId}`, B); assert.equal(r.status, 404);
    r = await call(env, 'POST', '/api/ekodi/commands', B, { intent: 'contacts.list' }, { 'idempotency-key': 'k1' });
    assert.equal(r.body.result.count, 0);
    // 외부 AI 위임 토큰: 위임 없으면 차단
    const AI = tokenFor('user-a', { client_id: 'chatgpt-test', ekodi_ai_client: true });
    r = await call(env, 'POST', '/api/ekodi/commands', AI, { intent: 'contacts.list' }, { 'idempotency-key': 'ai1' });
    assert.equal(r.status, 403); assert.equal(r.body.code, 'DELEGATION_REQUIRED');
    r = await call(env, 'POST', '/api/ekodi/delegations', AI, { clientId: 'chatgpt-test', capabilities: ['contacts:read'] });
    assert.equal(r.body.code, 'FIRST_PARTY_SESSION_REQUIRED');
    r = await call(env, 'POST', '/api/ekodi/delegations', A, { clientId: 'chatgpt-test', capabilities: ['contacts:delete'] });
    assert.equal(r.body.code, 'INVALID_DELEGATION');
    r = await call(env, 'POST', '/api/ekodi/delegations', A, { clientId: 'chatgpt-test', capabilities: ['contacts:read'], days: 400 });
    assert.equal(r.status, 201); const delegationId = r.body.id;
    assert.ok(new Date(r.body.expiresAt) - Date.now() <= 90 * 86400000 + 5000);
    r = await call(env, 'POST', '/api/ekodi/commands', AI, { intent: 'contacts.list' }, { 'idempotency-key': 'ai2' });
    assert.equal(r.body.result.count, 1);
    r = await call(env, 'POST', '/api/ekodi/commands', AI, { intent: 'contacts.create', input }, { 'idempotency-key': 'ai3' });
    assert.equal(r.body.code, 'DELEGATION_REQUIRED');
    r = await call(env, 'DELETE', `/api/ekodi/delegations/${delegationId}`, A); assert.equal(r.body.ok, true);
    r = await call(env, 'POST', '/api/ekodi/commands', AI, { intent: 'contacts.list' }, { 'idempotency-key': 'ai4' });
    assert.equal(r.body.code, 'DELEGATION_REQUIRED');
    // 다른 출처 차단, 비지원 의도 안내
    r = await call(env, 'GET', '/api/ekodi/auth/status', A, undefined, { origin: 'https://evil.example' }); assert.equal(r.status, 403);
    r = await call(env, 'POST', '/api/ekodi/commands', A, { text: '에코디 일정에 등록해줘' }, { 'idempotency-key': 'k9' });
    assert.equal(r.body.code, 'UNSUPPORTED_INTENT');
    assert.ok(!logs.join('\n').includes('01000001111'));
    assert.equal(await handleUserCommand(req('GET', '/api/ekodi/admin/config', A), env), null);
    // 직접 주소록 API로 위임 우회 차단, 1차 세션은 그대로 동작(비회귀)
    assert.equal((await handleContacts(req('GET', '/api/contacts', AI), env)).status, 403);
    assert.equal((await handleContacts(req('GET', '/api/contacts', A), env)).status, 200);
  } finally { restore(); console.error = origError; }
});

test('CLI never accepts personal data or tokens as arguments', () => {
  const src = readFileSync(new URL('../tools/ekodi-cli/ekodi.mjs', import.meta.url), 'utf8');
  assert.match(src, /contacts create --stdin/);
  assert.match(src, /idempotency-key/);
  assert.match(src, /0o600/);
  assert.doesNotMatch(src, /--token|--phone|--password/);
});
