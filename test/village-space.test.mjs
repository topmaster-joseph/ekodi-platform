import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleVillageApi, purgeExpiredVillageProposals, PROPOSAL_DAILY_LIMIT, VILLAGE_AI_DAILY_LIMIT } from '../village-space-api.js';
import { cleanFinance, publishBlock, villageSlug, youtubeId } from '../village-space-core.js';
import { matchNotices, pageSlug } from '../community/villages/live.js';
import community from '../community-worker.js';
globalThis.HTMLRewriter ??= class { on() { return this; } transform(r) { return r; } };

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE customer_tenants (id INTEGER PRIMARY KEY, slug TEXT UNIQUE, name TEXT, domain TEXT UNIQUE, status TEXT, created_at TEXT); CREATE TABLE customer_access_grants (tenant_id INTEGER, email TEXT, role TEXT, enabled INTEGER, expires_at TEXT);");
  db.exec(read('migrations/202612230900_village_space.sql'));
  db.exec(read('migrations/202612270200_village_residents.sql'));
  const stmt = (sql, b = []) => ({ sql, b, bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...b) ?? null, all: async () => ({ results: db.prepare(sql).all(...b) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...b).changes) } }) });
  return { raw: db, prepare: (sql) => stmt(sql), batch: async (list) => { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
function bucket() { const m = new Map(); return { m, put: async (k, v) => { m.set(k, v); }, get: async (k) => (m.has(k) ? { body: m.get(k) } : null), delete: async (k) => { m.delete(k); } }; }
// root=최고관리자, admin/admin2=dorim3 관리자, staff=운영위원, jumin=주민, guest=로그인만, other=다른 마을 관리자
function setup() {
  const env = { DB: d1(), WORKSPACE_DOCUMENT_FILES: bucket() }, db = env.DB.raw;
  const grant = (tenant, who, role) => db.prepare('INSERT INTO customer_access_grants SELECT id,?,?,1,NULL FROM customer_tenants WHERE slug=?').run(`${who}@x.kr`, role, tenant);
  grant('village-dorim3', 'staff', 'staff'); grant('village-dorim3', 'jumin', 'member');
  const ADMIN = { admin: 'village-dorim3', admin2: 'village-dorim3', other: 'village-other' };
  const call = async (who, method, path, body, headers = {}) => {
    const form = body instanceof FormData;
    const res = await handleVillageApi(new Request('https://ekodi.kr/api/village' + path, { method, headers: method === 'GET' ? headers : { 'x-ekodi-village-request': '1', origin: 'https://ekodi.kr', ...headers }, body: body ? (form ? body : JSON.stringify(body)) : undefined }), env, {
      principal: async () => (who ? { id: 'person:' + who, email: `${who}@x.kr` } : null),
      resolveAuthority: async (_r, _e, { tenantSlug }) => (!who ? { ok: false, status: 401 } : who === 'root' ? { ok: true, scope: 'platform', email: 'root@x.kr' } : tenantSlug && ADMIN[who] === tenantSlug ? { ok: true, scope: 'tenant', email: `${who}@x.kr` } : { ok: false, status: 403 }) });
    const type = res.headers.get('content-type') || '';
    return { status: res.status, headers: res.headers, data: type.includes('json') ? await res.json() : null };
  };
  return { env, db, call };
}
const DOC = { category: 'news', title: '마을 청소', body: '토요일 아침에 모입니다.', asOf: '2026-12-23' };
const SET = { tagline: '함께 사는 마을', theme: 'blue', proposalsEnabled: true, retentionDays: 365 };
const PROPOSAL = { area: '안전', title: '가로등 점검', body: '마을회관 앞 가로등이 어둡습니다.', publicOk: true, agreed: true };

test('migration is idempotent, grants nobody anything and never takes over another space', () => {
  const { db } = setup(); const sql = read('migrations/202612230900_village_space.sql');
  db.exec(sql);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM customer_tenants WHERE slug='village-dorim3'").get().n, 1);
  assert.equal(db.prepare('SELECT official_approval a, proposals_enabled p FROM village_spaces').get().a, 0);
  assert.doesNotMatch(sql, /INTO customer_access_grants/i);
  const other = new DatabaseSync(':memory:');
  other.exec("CREATE TABLE customer_tenants (id INTEGER PRIMARY KEY, slug TEXT, name TEXT, domain TEXT, status TEXT, created_at TEXT); INSERT INTO customer_tenants (slug,name,domain,status) VALUES ('village-dorim3','다른 곳','ekodi.kr/x','active')");
  other.exec(sql);
  assert.equal(other.prepare('SELECT COUNT(*) n FROM village_spaces').get().n, 0);
});

test('anonymous sees only published data; roles are separated on the server', async () => {
  const { call } = setup();
  assert.equal((await call('', 'GET', '/dorim3/public')).status, 200);
  assert.equal((await call('', 'GET', '/dorim3/me')).status, 401);
  assert.equal((await call('', 'GET', '/dorim3/manage')).status, 401);
  for (const who of ['guest', 'jumin', 'other']) assert.equal((await call(who, 'GET', '/dorim3/manage')).status, 403, who);
  const roles = {}; for (const who of ['guest', 'jumin', 'staff', 'admin', 'root']) roles[who] = (await call(who, 'GET', '/dorim3/me')).data.me;
  assert.deepEqual(Object.values(roles).map((m) => m.role), ['visitor', 'resident', 'committee', 'site_admin', 'site_admin']);
  assert.equal(roles.root.representative, false); assert.equal(roles.root.platform, true); assert.equal(roles.root.resident, false);
  const staff = (await call('staff', 'GET', '/dorim3/manage')).data;
  assert.deepEqual([staff.proposals.length, staff.finance.length, staff.events.length, staff.me.canManage], [0, 0, 0, false]);
  assert.equal((await call('staff', 'PUT', '/dorim3/settings', SET)).status, 403);
  assert.equal((await call('guest', 'POST', '/dorim3/contents', DOC)).status, 403);
});

test('expired or disabled grants give no role', async () => {
  const { call, db } = setup();
  db.exec("UPDATE customer_access_grants SET expires_at='2020-01-01T00:00:00Z' WHERE email='staff@x.kr'; UPDATE customer_access_grants SET enabled=0 WHERE email='jumin@x.kr'");
  assert.equal((await call('staff', 'GET', '/dorim3/me')).data.me.role, 'visitor');
  assert.equal((await call('jumin', 'GET', '/dorim3/me')).data.me.role, 'visitor');
});

test('draft → review → publish keeps the published snapshot while editing; stale writes refused', async () => {
  const { call } = setup(); const pub = async () => (await call('', 'GET', '/dorim3/public')).data.contents;
  const { data: { id } } = await call('staff', 'POST', '/dorim3/contents', DOC);
  assert.equal((await pub()).length, 0);
  assert.equal((await call('staff', 'POST', `/dorim3/contents/${id}/submit`, { version: 1 })).status, 200);
  assert.equal((await call('staff', 'POST', `/dorim3/contents/${id}/publish`, { version: 2, confirmed: true })).status, 403);
  assert.equal((await call('admin', 'POST', `/dorim3/contents/${id}/publish`, { version: 2 })).data.code, 'CONFIRM_REQUIRED');
  assert.equal((await call('admin', 'POST', `/dorim3/contents/${id}/publish`, { version: 1, confirmed: true })).data.code, 'STALE_VERSION');
  assert.equal((await call('admin', 'POST', `/dorim3/contents/${id}/publish`, { version: 2, confirmed: true })).status, 200);
  assert.equal((await pub())[0].title, '마을 청소');
  assert.equal(JSON.stringify(await pub()).includes('@x.kr'), false);
  assert.equal((await call('staff', 'PUT', `/dorim3/contents/${id}`, { ...DOC, title: '바꿈', version: 3 })).status, 200);
  assert.equal((await pub())[0].title, '마을 청소');
  assert.equal((await call('admin', 'POST', `/dorim3/contents/${id}/archive`, { version: 4 })).data.code, 'STATE_CONFLICT');
  assert.equal((await call('admin', 'POST', `/dorim3/contents/${id}/unpublish`, { version: 4 })).status, 200);
  assert.equal((await pub()).length, 0);
  assert.equal((await call('admin', 'POST', `/dorim3/contents/${id}/archive`, { version: 5 })).status, 200);
});

test('a published post cannot be moved into another menu to skip that menu’s publication rules', async () => {
  const { call } = setup();
  const { data: { id } } = await call('admin', 'POST', '/dorim3/contents', DOC);
  await call('admin', 'POST', `/dorim3/contents/${id}/publish`, { version: 1, confirmed: true });
  await call('admin', 'PUT', `/dorim3/contents/${id}`, { ...DOC, category: 'finance', version: 2 });
  assert.equal((await call('admin', 'GET', '/dorim3/manage')).data.contents[0].category, 'news');
});

test('source, date and official-approval requirements block publication', () => {
  const ok = { confirmed: true };
  assert.equal(publishBlock('stats', { asOf: '2026-12-23' }, ok)[0], 'SOURCE_REQUIRED');
  assert.equal(publishBlock('news', {}, ok)[0], 'AS_OF_REQUIRED');
  assert.equal(publishBlock('schedule', { asOf: '2026-12-23' }, ok)[0], 'EVENT_DATE_REQUIRED');
  assert.equal(publishBlock('finance', { asOf: '2026-12-23', source: 'x' }, ok)[0], 'OFFICIAL_APPROVAL_REQUIRED');
  assert.equal(publishBlock('finance', { asOf: '2026-12-23' }, { ...ok, official: true }), null);
});

test('villages are isolated: another village’s admin, ids and photos never cross over', async () => {
  const { call } = setup();
  assert.equal((await call('admin', 'POST', '', { slug: 'other' })).status, 403);
  assert.equal((await call('', 'POST', '', { slug: 'other' })).status, 401);
  assert.equal((await call('root', 'POST', '', { slug: 'other', name: '이웃마을', province: '전남', county: '무안군', town: '청계면', ri: '' })).status, 201);
  assert.equal((await call('root', 'POST', '', { slug: 'other', name: '중복', province: '전남', county: '무안군', town: '청계면' })).data.code, 'SLUG_TAKEN');
  assert.equal((await call('', 'GET', '')).data.villages.length, 2);
  const { data: { id } } = await call('admin', 'POST', '/dorim3/contents', DOC);
  assert.equal((await call('other', 'GET', '/other/manage')).data.contents.length, 0);
  assert.equal((await call('other', 'PUT', `/other/contents/${id}`, { ...DOC, version: 1 })).status, 409);
  assert.equal((await call('other', 'POST', `/other/contents/${id}/publish`, { version: 1, confirmed: true })).status, 404);
  assert.equal((await call('other', 'PUT', `/dorim3/contents/${id}`, { ...DOC, version: 1 })).status, 403);
  const form = new FormData(); form.append('file', new Blob([new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9])], { type: 'image/jpeg' }), 'a.jpg');
  const photo = (await call('admin', 'POST', '/dorim3/media', form)).data.id;
  assert.equal((await call('other', 'POST', '/other/contents', { ...DOC, mediaId: photo, mediaAlt: '사진' })).data.code, 'MEDIA_NOT_FOUND');
  assert.equal((await call('other', 'GET', `/other/media/${photo}`)).status, 404);
  assert.equal((await call('', 'GET', '/unknown/public')).status, 404);
});

test('photos stay private until a published post uses them; disguised files are refused', async () => {
  const { call, env } = setup(); const file = (bytes, type) => { const f = new FormData(); f.append('file', new Blob([bytes], { type }), 'x'); return f; };
  assert.equal((await call('admin', 'POST', '/dorim3/media', file('<svg onload=1>', 'image/jpeg'))).data.code, 'CONTENT_MISMATCH');
  assert.equal((await call('admin', 'POST', '/dorim3/media', file('<svg/>', 'image/svg+xml'))).data.code, 'UNSUPPORTED_TYPE');
  assert.equal((await call('jumin', 'POST', '/dorim3/media', file('x', 'image/jpeg'))).status, 403);
  const { data: { id } } = await call('staff', 'POST', '/dorim3/media', file(new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 'image/jpeg'));
  assert.ok([...env.WORKSPACE_DOCUMENT_FILES.m.keys()][0].startsWith('village/dorim3/media/'));
  assert.equal((await call('', 'GET', `/dorim3/media/${id}`)).status, 404);
  assert.equal((await call('staff', 'GET', `/dorim3/media/${id}`)).headers.get('cache-control'), 'private, no-store');
  const { data: c } = await call('admin', 'POST', '/dorim3/contents', { ...DOC, mediaId: id, mediaAlt: '청소하는 주민' });
  await call('admin', 'POST', `/dorim3/contents/${c.id}/publish`, { version: 1, confirmed: true });
  assert.equal((await call('', 'GET', `/dorim3/media/${id}`)).status, 200);
  await call('admin', 'POST', `/dorim3/contents/${c.id}/unpublish`, { version: 2 });
  assert.equal((await call('', 'GET', `/dorim3/media/${id}`)).status, 404);
});

test('proposals: closed by default, consent, own records only, public only with author consent, withdrawal erases', async () => {
  const { call, db } = setup();
  assert.equal((await call('guest', 'POST', '/dorim3/proposals', PROPOSAL)).data.code, 'INTAKE_CLOSED');
  await call('admin', 'PUT', '/dorim3/settings', SET);
  assert.equal((await call('', 'POST', '/dorim3/proposals', PROPOSAL)).status, 401);
  assert.equal((await call('guest', 'POST', '/dorim3/proposals', { ...PROPOSAL, agreed: false })).data.code, 'CONSENT_REQUIRED');
  const { data: { id, message } } = await call('guest', 'POST', '/dorim3/proposals', PROPOSAL);
  assert.match(message, /정상 접수/);
  const hidden = (await call('jumin', 'POST', '/dorim3/proposals', { ...PROPOSAL, title: '비공개 건', publicOk: false })).data.id;
  assert.equal(JSON.stringify(db.prepare('SELECT * FROM village_proposals').all()).includes('@'), false);
  assert.equal((await call('jumin', 'GET', '/dorim3/me')).data.proposals.length, 1);
  assert.equal((await call('jumin', 'POST', `/dorim3/proposals/${id}/withdraw`, {})).status, 404);
  assert.equal((await call('staff', 'POST', `/dorim3/proposals/${id}/process`, { version: 1, state: 'reviewing' })).status, 403);
  assert.equal((await call('admin', 'POST', `/dorim3/proposals/${hidden}/process`, { version: 1, state: 'answered', reply: '답', publish: true })).data.code, 'AUTHOR_CONSENT_REQUIRED');
  assert.equal((await call('admin', 'POST', `/dorim3/proposals/${id}/process`, { version: 1, state: 'answered', reply: '점검하겠습니다.', publish: true })).status, 200);
  const pub = (await call('', 'GET', '/dorim3/public')).data.proposals;
  assert.equal(pub.items.length, 1); assert.equal(pub.items[0].reply, '점검하겠습니다.'); assert.equal(JSON.stringify(pub).includes('어둡습니다'), false);
  assert.equal((await call('guest', 'POST', `/dorim3/proposals/${id}/withdraw`, {})).status, 200);
  assert.equal(db.prepare('SELECT body FROM village_proposals WHERE id=?').get(id).body, '');
  assert.equal((await call('', 'GET', '/dorim3/public')).data.proposals.items.length, 0);
});

test('proposal daily limit and retention purge', async () => {
  const { call, db, env } = setup(); await call('admin', 'PUT', '/dorim3/settings', { ...SET, retentionDays: 180 });
  for (let i = 0; i < PROPOSAL_DAILY_LIMIT; i++) assert.equal((await call('guest', 'POST', '/dorim3/proposals', PROPOSAL)).status, 201);
  assert.equal((await call('guest', 'POST', '/dorim3/proposals', PROPOSAL)).status, 429);
  const ids = db.prepare('SELECT id FROM village_proposals').all().map((r) => r.id), old = new Date(Date.now() - 200 * 864e5).toISOString();
  db.prepare("UPDATE village_proposals SET state='done',updated_at=? WHERE id=?").run(old, ids[0]);
  db.prepare('UPDATE village_proposals SET updated_at=? WHERE id=?').run(old, ids[1]);
  db.prepare("UPDATE village_proposals SET state='done' WHERE id=?").run(ids[2]);
  assert.equal(await purgeExpiredVillageProposals(env), 1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM village_proposals').get().n, PROPOSAL_DAILY_LIMIT - 1);
});

test('finance: balance is computed, publication needs official approval and a second person', async () => {
  const { call, db } = setup(); const F = { asOf: '2026-12-31', note: '', items: [{ side: 'income', item: '회비', amount: 300000 }, { side: 'expense', item: '행사', amount: 120000 }] };
  assert.equal(cleanFinance(F, 2026).balance, 180000);
  for (const bad of [-1, 1.5, '1e99', 'abc']) assert.throws(() => cleanFinance({ ...F, items: [{ side: 'income', item: 'x', amount: bad }] }, 2026));
  assert.equal((await call('admin', 'PUT', '/dorim3/finance/2026', F)).status, 200);
  assert.equal((await call('admin', 'PUT', '/dorim3/finance/2026', F)).data.code, 'STALE_VERSION');
  for (const who of ['admin2', 'root']) assert.equal((await call(who, 'POST', '/dorim3/finance/2026/approve', { version: 1, confirmed: true })).data.code, 'OFFICIAL_APPROVAL_REQUIRED');
  db.exec("UPDATE village_spaces SET official_approval=1,approval_ref='총회의결-합성시험'");
  assert.equal((await call('admin', 'POST', '/dorim3/finance/2026/approve', { version: 1, confirmed: true })).data.code, 'INDEPENDENT_REVIEW_REQUIRED');
  assert.equal((await call('admin2', 'POST', '/dorim3/finance/2026/approve', { version: 1, confirmed: true })).status, 200);
  assert.equal((await call('', 'GET', '/dorim3/public')).data.finance[0].balance, 180000);
  db.exec('UPDATE village_spaces SET official_approval=0');
  assert.equal((await call('', 'GET', '/dorim3/public')).data.finance.length, 0);
});

test('no request can turn official approval on', async () => {
  const { call, db } = setup();
  await call('root', 'PUT', '/dorim3/settings', { ...SET, official_approval: 1, official: true, approval_ref: 'x', representative_email: 'root@x.kr' });
  await call('root', 'POST', '', { slug: 'other', name: '이웃', province: '전남', county: '무안군', town: '청계면', official_approval: 1 });
  assert.equal(db.prepare('SELECT SUM(official_approval) s FROM village_spaces').get().s, 0);
});

test('cross-site writes, bad methods, bad input and script-like content are handled safely', async () => {
  const { call } = setup();
  assert.equal((await call('admin', 'POST', '/dorim3/contents', DOC, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await call('admin', 'POST', '/dorim3/contents', DOC, { 'x-ekodi-village-request': '0' })).status, 403);
  assert.equal((await call('admin', 'DELETE', '/dorim3/contents')).status, 405);
  for (const bad of [{ category: 'constructor' }, { title: '' }, { sourceUrl: 'javascript:alert(1)' }, { asOf: '2026-02-30' }, { youtube: 'https://evil.example/watch?v=aaaaaaaaaaa' }]) assert.equal((await call('admin', 'POST', '/dorim3/contents', { ...DOC, ...bad })).status, 400, JSON.stringify(bad));
  assert.equal(youtubeId('https://youtu.be/abcdefghijk?t=3'), 'abcdefghijk');
  for (const s of ['live.js', 'manage.js']) assert.doesNotMatch(read('community/villages/' + s), /innerHTML|insertAdjacentHTML|document\.write/);
  assert.deepEqual(['my', 'a', '도림', '../x', 'dorim3'].map(villageSlug), ['', '', '', '', 'dorim3']);
});

test('AI only drafts, within a daily limit, and never stores or publishes', async () => {
  const { call, env, db } = setup(); env.AI = { run: async () => ({ response: '설명 {"title":"초안","body":"정리한 글"}' }) };
  const r = await call('staff', 'POST', '/dorim3/ai-draft', { category: 'news', notes: '토요일 청소 메모입니다.' });
  assert.deepEqual(r.data, { ok: true, draft: { title: '초안', body: '정리한 글' }, saved: false });
  assert.equal(db.prepare('SELECT COUNT(*) n FROM village_contents').get().n, 0);
  assert.equal((await call('jumin', 'POST', '/dorim3/ai-draft', { category: 'news', notes: '토요일 청소 메모입니다.' })).status, 403);
  for (let i = 1; i < VILLAGE_AI_DAILY_LIMIT; i++) db.prepare("INSERT INTO village_events (village,action,actor,created_at) VALUES ('dorim3','ai-draft','x',?)").run(new Date().toISOString());
  assert.equal((await call('staff', 'POST', '/dorim3/ai-draft', { category: 'news', notes: '토요일 청소 메모입니다.' })).status, 429);
});

test('notice matching keeps village topics in range and drops other regions and closed notices', () => {
  const n = (title, x = {}) => ({ title, url: 'https://www.bizinfo.go.kr/', applicationPeriod: '2026-12-01 ~ 2027-01-31', ...x }), v = { county: '무안군', town: '청계면' };
  const list = [n('2027년 마을공동체 공모'), n('[대구] 농촌 시범사업'), n('수출 상담회'), n('전남 주민참여 사업'), n('마을 돌봄', { applicationPeriod: '2026-01-01 ~ 2026-02-01' }), n('마을 사업', { url: 'javascript:1' })];
  assert.deepEqual(matchNotices(list, v, '2026-12-23').map((i) => i.title), ['2027년 마을공동체 공모', '전남 주민참여 사업']);
  assert.equal(pageSlug('/village/dorim3/my'), 'dorim3'); assert.equal(pageSlug('/village'), '');
});

test('registered villages open from the shared template with escaped names; unregistered stay 404', async () => {
  const env = { ASSETS: { fetch: async (r) => { const p = new URL(r.url).pathname, f = { '/villages/space/': 'space/index.html', '/villages/dorim3/my/': 'dorim3/my/index.html' }[p]; return f ? new Response(read('community/villages/' + f), { headers: { 'content-type': 'text/html' } }) : new Response(null, { status: 404 }); } },
    CONTROL_API: { fetch: async () => Response.json({ villages: [{ slug: 'other', name: '<b>이웃</b>', province: '전남', county: '무안군', town: '청계면', ri: '', official: false }] }) } };
  const get = (p, e = env) => community.fetch(new Request('https://ekodi.kr/community/villages' + p), e);
  const html = await (await get('/other')).text();
  assert.equal((html.match(/data-tab="/g) || []).length, 12); assert.doesNotMatch(html, /<b>이웃|\{\{/); assert.match(html, /&#60;b&#62;이웃/);
  assert.match(await (await get('/other/my')).text(), /data-fixed-village="other"/);
  assert.equal((await get('/nope')).status, 404); assert.equal((await get('/nope/my')).status, 404);
  assert.equal((await get('/other', { ...env, CONTROL_API: { fetch: async () => { throw Error('down'); } } })).status, 404);
  assert.equal((await get('/other', { ASSETS: env.ASSETS })).status, 404);
});
