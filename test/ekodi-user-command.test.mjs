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

test('rule helpers: four name formats, region prefix, phones, dates, memo', () => {
  const N = i => formatRegistrationName(i).name;
  assert.equal(N({ category: 'foreigner', country: '우즈베키스탄', name: '테스트', note: '유학생' }), '우즈베키스탄.테스트.유학생');
  assert.equal(N({ category: 'business', org: '가나상회', name: '홍길동', title: '대표', businessAddress: '전남 무안군 청계면 어딘가로 1' }), '상인.가나상회.홍길동.대표');
  // 접두어 중복 방지
  assert.equal(N({ category: 'business', org: '상인.가나상회', name: '홍길동', title: '대표', businessAddress: '전라남도 무안군 청계면 1' }), '상인.가나상회.홍길동.대표');
  assert.equal(N({ category: 'business', org: '다라컨설팅', name: '김갑', title: '대표', businessAddress: '광주광역시 서구 1' }), '다라컨설팅.김갑.대표');
  // 사업장 주소 불명 → 접두어 없이, 경고
  const unknown = formatRegistrationName({ category: 'business', org: '마바', name: '이을', title: '' });
  assert.equal(unknown.name, '마바.이을'); assert.ok(unknown.warnings.includes('BUSINESS_ADDRESS_UNKNOWN_NO_REGION_PREFIX'));
  // 청계면 거주자라도 기관은 접두어 없음(사업장 기준, 업체만)
  assert.equal(N({ category: 'organization', org: '무안군청', name: '박병', title: '주무관', businessAddress: '전남 무안군 청계면' }), '무안군청.박병.주무관');
  assert.equal(N({ category: 'foreigner', country: 'A.B', name: 'x' }), 'A·B.x');
  assert.equal(normalizePhone('+82 10-0000-1111'), '01000001111');
  assert.equal(isYYMMDD('261214'), true); assert.equal(isYYMMDD('261332'), false);
  const r = applyContactRule('country-name-note', { category: 'business', org: '가나상회', name: '홍길동', title: '대표', businessAddress: '전남 무안군 청계면 1', email: 'a@example.test', fax: '061-000-0000', phones: [{ value: SELF, owner: 'self' }, { value: OTHER, owner: 'other' }], logs: [{ date: '261214', kind: 'received', text: '명함 정보 접수.' }] });
  assert.deepEqual(r.entry.phones.map(p => p.value), ['01000001111']);
  assert.ok(r.warnings.includes('NON_SELF_PHONE_EXCLUDED'));
  assert.equal(r.entry.memo, '상인.가나상회.홍길동.대표\n전남 무안군 청계면 1, a@example.test, 팩스 061-000-0000\n261214 명함 정보 접수.');
  assert.equal(r.entry.organization, '가나상회'); assert.equal(r.entry.emails[0].value, 'a@example.test');
  assert.deepEqual(applyContactRule('country-name-note', { name: 'x', logs: [{ date: '2612', text: 'y' }] }).errors, ['INVALID_LOG_DATE']);
  const a = appendLogLines('L1\nL2\n261214 명함 정보 접수.', [{ date: '261214', text: '명함 정보 접수.' }, { date: '261220', text: '사업 관련 협의.' }]);
  assert.equal(a.memo, 'L1\nL2\n261214 명함 정보 접수.\n261220 사업 관련 협의.');
  assert.equal(a.added.length, 1);
});

test('duplicates are never merged automatically', () => {
  const entries = [{ id: '1', name: '한국.홍길동.교회', phones: [{ value: '01000001111' }] }, { id: '2', name: '일본.홍길동', phones: [] }];
  const samePhone = classifyDuplicate(entries, { name: '미국.새사람', phones: [{ value: '010-0000-1111' }] });
  assert.equal(samePhone.decision, 'NEEDS_CONFIRMATION'); assert.equal(samePhone.reason, 'SAME_PHONE');
  const homonym = classifyDuplicate(entries, { name: '중국.홍길동', personName: '홍길동', phones: [{ value: '01099998888' }] });
  assert.equal(homonym.decision, 'NEEDS_CONFIRMATION'); assert.equal(homonym.reason, 'POSSIBLE_HOMONYM');
  assert.equal(classifyDuplicate(entries, { name: '중국.새사람', personName: '새사람', phones: [] }).decision, 'NEW');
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
    // 2026-12-23: 주소록·명령은 최고관리자 전용 — 시험 사용자 A·B를 최고관리자 명단으로 둔다.
    const env = { DB: d1(), OPERATOR_PUSH_EMAILS: 'a@example.test,b@example.test' };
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

    const input = { category: 'foreigner', country: '우즈베키스탄', name: '테스트', note: '유학생', profile: '인물정보', phones: [{ value: SELF, owner: 'self' }, { value: OTHER, owner: 'other' }], logs: [{ date: '261214', kind: 'received', text: '연락처 확인' }] };
    r = await call(env, 'POST', '/api/ekodi/commands', A, { text: '에코디 주소록에 등록해줘', input }, { 'idempotency-key': 'k1' });
    assert.equal(r.status, 200, JSON.stringify(r.body)); assert.equal(r.body.state, 'verified'); assert.equal(r.body.result.verification.verified, true);
    const entryId = r.body.result.entryId; const taskId = r.body.taskId;
    // 중복 실행 방지
    const again = await call(env, 'POST', '/api/ekodi/commands', A, { text: '에코디 주소록에 등록해줘', input }, { 'idempotency-key': 'k1' });
    assert.equal(again.body.duplicate, true); assert.equal(again.body.taskId, taskId);
    const rows = env.DB.raw.prepare('SELECT * FROM contacts_book_entries').all();
    assert.equal(rows.length, 1);
    assert.equal(rows[0].memo, '우즈베키스탄.테스트.유학생\n인물정보\n261214 연락처 확인');
    assert.equal(rows[0].group_label, '우즈베키스탄');
    assert.equal(rows[0].phones, JSON.stringify([{ value: '01000001111', label: 'mobile' }]));
    // 원장에 개인정보 없음
    const ledger = JSON.stringify(env.DB.raw.prepare('SELECT * FROM ekodi_user_commands').all());
    for (const pii of ['테스트', '01000001111', '인물정보']) assert.ok(!ledger.includes(pii), `ledger leaks ${pii}`);
    // 같은 번호 재등록 → 자동 병합하지 않고 확인 단계, 확인 후 기록만 추가
    r = await call(env, 'POST', '/api/ekodi/commands', A, { intent: 'contacts.create', input: { ...input, logs: [{ date: '261220', kind: 'meeting', text: '첫 만남' }] } }, { 'idempotency-key': 'k2' });
    assert.equal(r.body.state, 'human_gate'); assert.equal(r.body.code, 'SAME_PHONE'); assert.equal(r.body.result.candidates[0].id, entryId);
    r = await call(env, 'POST', '/api/ekodi/commands', A, { intent: 'contacts.append', input: { targetId: entryId, logs: [{ date: '261220', text: '첫 만남' }] } }, { 'idempotency-key': 'k2b' });
    assert.equal(r.body.result.action, 'memo_appended');
    assert.ok(env.DB.raw.prepare('SELECT memo FROM contacts_book_entries').get().memo.endsWith('\n261220 첫 만남'));
    assert.equal(env.DB.raw.prepare('SELECT COUNT(*) n FROM contacts_book_entries').get().n, 1);
    // 여러 명은 각각 독립 등록
    r = await call(env, 'POST', '/api/ekodi/commands', A, { intent: 'contacts.create', input: { contacts: [
      { category: 'business', org: '가나상회', name: '갑', title: '대표', businessAddress: '전남 무안군 청계면 1', phones: [{ value: '010-0000-4444', owner: 'self' }] },
      { category: 'business', org: '다라컨설팅', name: '을', title: '대표', businessAddress: '광주 서구', phones: [{ value: '010-0000-5555', owner: 'self' }] },
    ] } }, { 'idempotency-key': 'kb' });
    assert.equal(r.body.state, 'verified'); assert.equal(r.body.result.items.length, 2);
    const names = env.DB.raw.prepare('SELECT name FROM contacts_book_entries ORDER BY name').all().map(x => x.name);
    assert.ok(names.includes('상인.가나상회.갑.대표') && names.includes('다라컨설팅.을.대표'));
    env.DB.raw.prepare("DELETE FROM contacts_book_entries WHERE name<>'우즈베키스탄.테스트.유학생'").run();
    // 동명이인 → 사람 확인 단계
    r = await call(env, 'POST', '/api/ekodi/commands', A, { intent: 'contacts.create', input: { ...input, phones: [{ value: '010-0000-3333', owner: 'self' }] } }, { 'idempotency-key': 'k3' });
    assert.equal(r.body.state, 'human_gate'); assert.equal(r.body.result.candidates[0].name, '우즈베키스탄.테스트.유학생');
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

test('contacts page has an owner-session 에코디 명령 tab wired to the command gateway', async () => {
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  const cmd = readFileSync(new URL('../my/contacts/command.js', import.meta.url), 'utf8');
  assert.match(html, /data-tab="command"/);
  assert.match(html, /data-panel="command"/);
  assert.match(app, /mountCommand\(\{sb,/);
  assert.match(app, /'google','card','command'\]\.includes/);
  assert.match(cmd, /'idempotency-key':pendingKey/);
  assert.match(cmd, /owner:'self'/);
  assert.doesNotMatch(cmd, /localStorage|sessionStorage|console\.log/);
  const { previewName, previewMemo, todayYYMMDD } = await import('../my/contacts/command.js');
  assert.equal(previewName({ category: 'foreigner', country: '우즈베키스탄', name: '테스트', note: '유학생' }), '우즈베키스탄.테스트.유학생');
  assert.equal(previewName({ category: 'business', org: '상인.가나', name: '갑', title: '대표', businessAddress: '전남 무안군 청계면' }), '상인.가나.갑.대표');
  assert.equal(previewMemo({ category: 'foreigner', country: 'A', name: 'B', note: '', profile: 'P', logDate: '261214', logText: '첫 만남' }), 'A.B\nP\n261214 첫 만남');
  assert.equal(todayYYMMDD(Date.UTC(2026, 11, 14, 16)), '261215');
});

test('screen preview and server rule produce the same name and memo', async () => {
  const { previewName, previewMemo } = await import('../my/contacts/command.js');
  const cases = [
    { category: 'business', org: '상인. 가나상회', name: '갑', title: '대표', businessAddress: '전라남도 무안군 청계면 1', email: 'a@example.test', fax: '061', profile: '오전 근무', logDate: '261214', logText: '명함 정보 접수.' },
    { category: 'business', org: '다라', name: '을', title: '', businessAddress: '', profile: '', logDate: '261214', logText: '' },
    { category: 'organization', org: '기관', name: '병', title: '팀장', businessAddress: '무안군 청계면', email: '', fax: '', profile: 'p', logDate: '261220', logText: '협의.' },
    { category: 'foreigner', country: '우즈베키스탄', name: '정', note: '유학생', profile: '근무 가능 시간 주말', logDate: '261214', logText: '연락처 및 근무 가능 시간 확인' },
  ];
  for (const f of cases) {
    const server = applyContactRule('country-name-note', { ...f, logs: f.logText ? [{ date: f.logDate, text: f.logText }] : [] });
    assert.equal(previewName(f), server.entry.name);
    assert.equal(previewMemo(f), server.entry.memo);
  }
});

test('contacts tab bar fits five tabs and stays hidden when logged out', () => {
  const css = readFileSync(new URL('../my/contacts/styles.css', import.meta.url), 'utf8');
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  const tabs = (html.match(/<nav id="tabs"[\s\S]*?<\/nav>/)?.[0].match(/data-tab=/g) || []).length;
  assert.match(css, new RegExp(`\\.ct-tabs\\{display:grid;grid-template-columns:repeat\\(${tabs},1fr\\)`));
  assert.match(css, /\.ct-tabs\[hidden\]\{display:none!important\}/);
});

test('paste box parses AI-prepared batch safely and matches server rule', async () => {
  const { parsePaste, previewName } = await import('../my/contacts/command.js');
  assert.ok(parsePaste('not json').error);
  assert.ok(parsePaste('{"contacts":[{"category":"business"}]}').error);
  const r = parsePaste(JSON.stringify({ contacts: [{ category: 'business', org: '가나', name: '갑', title: '대표', businessAddress: '전남 무안군 청계면 1', phones: [{ value: '010-0000-1111', owner: 'self' }, '010-0000-2222'], evil: '<script>', logs: [{ date: '261214', text: '명함 정보 접수.' }] }] }));
  assert.equal(r.contacts.length, 1); assert.equal(r.contacts[0].evil, undefined);
  assert.deepEqual(r.contacts[0].phones.map(p => p.owner), ['self', 'other']);
  assert.equal(previewName(r.contacts[0]), applyContactRule('country-name-note', r.contacts[0]).entry.name);
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="cmdPasteSubmit"/);
});

test('saves trigger an immediate Google sync and the list refreshes pending badges', () => {
  const worker = readFileSync(new URL('../api-worker.js', import.meta.url), 'utf8');
  const contacts = readFileSync(new URL('../ekodi-contacts.js', import.meta.url), 'utf8');
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../my/contacts/styles.css', import.meta.url), 'utf8');
  assert.match(worker, /ctx\?\.waitUntil\?\.\(syncContactsAfterWrite\(syncRequest, env\)\)/);
  assert.match(worker, /endsWith\('\/google\/sync'\)/);
  assert.match(contacts, /export async function syncContactsAfterWrite/);
  assert.match(contacts, /NOTHING_PENDING/);
  assert.match(app, /pendingTries<3/);
  assert.match(css, /#cmdForm :is\(input:not\(\[type=checkbox\]\),select\)\{display:block;width:100%/);
});

test('instant sync skips when nothing is pending and never throws', async () => {
  const { syncContactsAfterWrite } = await import('../ekodi-contacts.js');
  assert.deepEqual(await syncContactsAfterWrite(new Request('https://ekodi.kr/api/contacts', { method: 'POST' }), {}), { ok: false, skipped: 'NO_ACTOR' });
});

test('Google changes are pulled every cron run (≈10 min) and on opening the page', async () => {
  const { CONTACTS_AUTO_SYNC_MS } = await import('../ekodi-contacts.js');
  assert.ok(CONTACTS_AUTO_SYNC_MS <= 10 * 60 * 1000);
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  assert.match(app, /async function syncOnOpen\(\)/);
  assert.match(app, /Date\.now\(\)-last<120000/);
  const src = readFileSync(new URL('../ekodi-contacts.js', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /if \(minute < 10\) \{\n    let budget/);
});

test('contact groups are chosen from a count-sorted select; only 전체 stays a button', () => {
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  assert.match(app, /filter\(\(\[x,n\]\)=>n>=2\|\|x===cur\)/);
  assert.match(app, /\$\{esc\(x\)\} \(\$\{n\}\)<\/option>/);
  assert.doesNotMatch(app, /top\.map\(\(\[x,n\]\)=>`<button/);
});

test('pending contacts cannot starve: new first, push-only on save, header re-checks login', () => {
  const src = readFileSync(new URL('../ekodi-contacts.js', import.meta.url), 'utf8');
  assert.match(src, /ORDER BY \(google_resource_name IS NULL\) DESC, updated_at DESC LIMIT/);
  assert.match(src, /syncOwner\(env, owner, \{ pushOnly: true \}\)/);
  assert.match(src, /while \(!options\.pushOnly && pages < MAX_PULL_PAGES\)/);
  assert.match(src, /: link === links\[0\];/);
  const shell = readFileSync(new URL('../shell/unified-user-auth.js', import.meta.url), 'utf8');
  assert.match(shell, /setInterval\(\(\)=>\{if\(document\.visibilityState!=='hidden'\)schedule\(\);\},20000\)/);
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  assert.match(app, /new CustomEvent\('ekodi:auth-state'/);
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /본인만 봅니다 · 기념일은/);
});

test('contacts list toolbar: search + 새 연락처 on one row, 전체 + 분류 선택 on the next', () => {
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.match(html, /<div class="ct-bar">\s*<input id="search"[^>]*>\s*<button id="addButton"/);
  assert.match(html, /<div class="ct-bar">\s*<div id="groupChips"[^>]*><\/div>\s*<select id="groupFilter"/);
  const css = readFileSync(new URL('../my/contacts/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.ct-bar #search\{[^}]*padding:10px 12px 10px 14px!important/);
});

test('명함 tab reuses EKODI digital card: share link, received contacts, prefill without guessing category', async () => {
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.match(html, /data-tab="card"[^>]*>명함</);
  assert.match(html, /id="cardInbox"/);
  const card = readFileSync(new URL('../my/contacts/card.js', import.meta.url), 'utf8');
  assert.match(card, /rpc\('get_my_contact_exchanges',\{p_limit:50\}\)/);
  assert.match(card, /rpc\('get_my_public_profile'\)/);
  const { exchangeToForm, isRegistered, yymmdd } = await import('../my/contacts/card.js');
  const f = exchangeToForm({ name: '갑', affiliation: '가나상회', title: '대표', phone: '010-0000-1111', email: 'a@example.test', last_shared_at: '2026-12-27T16:30:00Z' });
  assert.deepEqual([f.org, f.title, f.name, f.phone, f.logDate, f.logText], ['가나상회', '대표', '갑', '010-0000-1111', '261228', '디지털 명함 교환.']);
  assert.equal('category' in f, false);
  assert.equal(isRegistered({ phone: '010-0000-1111' }, [{ phones: [{ value: '01000001111' }] }]), true);
  assert.equal(isRegistered({ phone: '' }, [{ phones: [{ value: '01000001111' }] }]), false);
  assert.equal(yymmdd('bad'), '');
  const cmd = readFileSync(new URL('../my/contacts/command.js', import.meta.url), 'utf8');
  assert.match(cmd, /return \{prefill,async open\(\)/);
});

test('명함 tab drafts a 1:1 greeting by SMS or mail (draft only, no auto-send)', async () => {
  const { greetingText, mailtoHref, DEFAULT_GREETING } = await import('../my/contacts/card.js');
  assert.equal(greetingText(DEFAULT_GREETING, { name: '갑' }, 'https://ekodi.kr/x'), '갑님, 반갑습니다. 명함 교환 감사드립니다. 제 명함입니다: https://ekodi.kr/x');
  assert.equal(greetingText(DEFAULT_GREETING, { name: '갑' }, ''), '갑님, 반갑습니다. 명함 교환 감사드립니다.');
  assert.match(mailtoHref('a@example.test', '명함 교환 인사', 'hi'), /^mailto:a@example\.test\?subject=/);
  assert.equal(mailtoHref('bad', 's', 'b'), '');
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="cardGreeting"/);
});

test('돌봄 tab is removed from the contacts page and the script tolerates its absence', () => {
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.doesNotMatch(html, /data-tab="care"|data-panel="care"|id="careGroup"/);
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  assert.match(app, /if\(!\$\('careList'\)\)return;/);
  assert.match(app, /\$\('careDays'\)\?\.addEventListener/);
  assert.doesNotMatch(app, /'list','care'/);
});

test('signed-out contacts page says login is needed (not a permission error) and returns here after login', () => {
  const app = readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8');
  assert.match(app, /sb\.auth\.refreshSession\(\)/);
  assert.match(app, /for\(const id of \['mhubLogout','switchAccount'\]\)\{const el=\$\(id\);if\(el\)el\.hidden=!signedIn\}/);
  assert.match(app, /return_to','https:\/\/ekodi\.kr\/mail\/contacts\/'/);
  assert.match(app, /if\(!signedIn\)\{[\s\S]{0,400}로그인이 필요합니다/);
  assert.match(app, /SUPER_ADMIN_ONLY'\)\{status\('notice','에코디 주소록은 최고관리자 전용 페이지입니다/);
  const html = readFileSync(new URL('../my/contacts/index.html', import.meta.url), 'utf8');
  assert.match(html, /id="loginLink"[^>]*return_to=https%3A%2F%2Fekodi\.kr%2Fmail%2Fcontacts%2F/);
});

test('hidden header links stay hidden despite the shared mail-hub important rule', () => {
  const css = readFileSync(new URL('../my/contacts/styles.css', import.meta.url), 'utf8');
  assert.match(css, /\.mhub-account a\[hidden\]\{display:none!important\}/);
});
