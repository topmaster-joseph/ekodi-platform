import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleVillageApi, purgeExpiredVillageProposals } from '../village-space-api.js';
import { cleanResident, LOGIN_FAILURES_PER_NAME, LOGIN_FAILURES_PER_IP } from '../village-resident.js';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
function setup() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE customer_tenants (id INTEGER PRIMARY KEY, slug TEXT UNIQUE, name TEXT, domain TEXT UNIQUE, status TEXT, created_at TEXT); CREATE TABLE customer_access_grants (tenant_id INTEGER, email TEXT, role TEXT, enabled INTEGER, expires_at TEXT);");
  for (const f of ['202612230900_village_space', '202612270200_village_residents', '202612270210_village_dorim3_minutes']) db.exec(read(`migrations/${f}.sql`));
  const stmt = (sql, b = []) => ({ bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...b) ?? null, all: async () => ({ results: db.prepare(sql).all(...b) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...b).changes) } }) });
  const env = { MAIL_CREDENTIAL_KEY: 'test-only', DB: { prepare: (s) => stmt(s), batch: async (l) => { const o = []; for (const s of l) o.push(await s.run()); return o; } } };
  const call = async (method, path, body, { admin = false, pass = '', ip = '203.0.113.1', origin = 'https://ekodi.kr' } = {}) => {
    const r = await handleVillageApi(new Request('https://ekodi.kr/api/village' + path, { method, headers: { 'x-ekodi-village-request': '1', origin, 'cf-connecting-ip': ip, ...(pass ? { 'x-ekodi-village-resident': pass } : {}) }, body: body ? JSON.stringify(body) : undefined }), env, {
      principal: async () => null, resolveAuthority: async () => (admin ? { ok: true, scope: 'tenant', email: 'admin@x.kr' } : { ok: false, status: 401 }) });
    return { status: r.status, data: await r.json() };
  };
  return { db, env, call };
}
const HONG = { name: '홍길동', phone: '010-1234-5678' };

test('listed resident signs in with name and phone; formatting does not matter; phone is never stored', async () => {
  const { call, db } = setup();
  assert.equal((await call('POST', '/dorim3/residents', { people: [HONG] }, { admin: true })).data.added, 1);
  const r = await call('POST', '/dorim3/resident-login', { name: ' 홍 길동 ', phone: '+82 10 1234 5678' });
  assert.equal(r.status, 200); assert.match(r.data.token, /^[0-9a-f]{64}$/);
  const me = await call('GET', '/dorim3/me', null, { pass: r.data.token });
  assert.deepEqual([me.data.me.role, me.data.me.pass, me.data.me.name, me.data.me.canEdit, me.data.me.canManage], ['resident', true, '홍길동', false, false]);
  const dump = ['village_residents', 'village_resident_sessions', 'village_resident_attempts', 'village_events'].map((t) => JSON.stringify(db.prepare(`SELECT * FROM ${t}`).all())).join();
  assert.doesNotMatch(dump, /1234-?5678/); assert.doesNotMatch(dump, new RegExp(r.data.token));
  await call('POST', '/dorim3/resident-logout', {}, { pass: r.data.token });
  assert.equal((await call('GET', '/dorim3/me', null, { pass: r.data.token })).status, 401);
});

test('a resident pass never opens management, another village, or survives removal and expiry', async () => {
  const { call, db } = setup();
  await call('POST', '/dorim3/residents', { people: [HONG] }, { admin: true });
  db.exec("INSERT INTO village_spaces (slug,tenant_slug,name,created_at,updated_at) VALUES ('other','village-other','다른마을','x','x')");
  const login = async () => (await call('POST', '/dorim3/resident-login', HONG)).data.token;
  const pass = await login();
  for (const [m, p, b] of [['GET', '/dorim3/manage'], ['POST', '/dorim3/contents', { title: 'x' }], ['PUT', '/dorim3/settings', {}], ['POST', '/dorim3/residents', { people: [HONG] }], ['PUT', '/dorim3/finance/2026', {}], ['POST', '/dorim3/ai-draft', {}]]) assert.equal((await call(m, p, b, { pass })).status, 403, p);
  assert.equal((await call('GET', '/other/me', null, { pass })).status, 401);
  assert.equal((await call('POST', '/other/resident-login', HONG)).status, 401);
  db.exec("UPDATE village_resident_sessions SET expires_at='2020-01-01T00:00:00Z'");
  assert.equal((await call('GET', '/dorim3/me', null, { pass })).status, 401);
  const again = await login(), id = db.prepare('SELECT id FROM village_residents').get().id;
  assert.equal((await call('POST', `/dorim3/residents/${id}/remove`, {}, { admin: true })).status, 200);
  assert.equal((await call('GET', '/dorim3/me', null, { pass: again })).status, 401);
  assert.equal((await call('POST', '/dorim3/resident-login', HONG)).status, 401);
});

test('wrong name and wrong phone answer alike; repeated failures lock the name and the address', async () => {
  const { call } = setup();
  await call('POST', '/dorim3/residents', { people: [HONG] }, { admin: true });
  const a = await call('POST', '/dorim3/resident-login', { ...HONG, phone: '010-0000-0000' }), b = await call('POST', '/dorim3/resident-login', { ...HONG, name: '없는이' });
  assert.deepEqual([a.status, a.data], [b.status, b.data]);
  for (let i = 1; i < LOGIN_FAILURES_PER_NAME; i++) await call('POST', '/dorim3/resident-login', { ...HONG, phone: `010-0000-00${10 + i}` }, { ip: `198.51.100.${i}` });
  assert.equal((await call('POST', '/dorim3/resident-login', HONG, { ip: '192.0.2.9' })).status, 429);
  const s = setup(); await s.call('POST', '/dorim3/residents', { people: [HONG] }, { admin: true });
  for (let i = 0; i < LOGIN_FAILURES_PER_IP; i++) await s.call('POST', '/dorim3/resident-login', { name: '가나' + '다'.repeat(i % 20 + 1), phone: '010-9999-9999' });
  assert.equal((await s.call('POST', '/dorim3/resident-login', HONG)).status, 429);
  assert.equal((await s.call('POST', '/dorim3/resident-login', HONG, { ip: '192.0.2.9' })).status, 200);
});

test('application needs consent and approval, and does not reveal whether someone is listed', async () => {
  const { call, db } = setup();
  assert.equal((await call('POST', '/dorim3/resident-apply', HONG)).status, 400);
  const first = await call('POST', '/dorim3/resident-apply', { ...HONG, agreed: true });
  assert.equal(first.status, 201);
  assert.equal((await call('POST', '/dorim3/resident-login', HONG)).data.code, 'RESIDENT_PENDING');
  const list = (await call('GET', '/dorim3/manage', null, { admin: true })).data.residents;
  assert.deepEqual([list.length, list[0].last4, list[0].state], [1, '5678', 'pending']); assert.equal(list[0].phone_hash, undefined);
  assert.equal((await call('POST', `/dorim3/residents/${list[0].id}/approve`, {}, { admin: true })).status, 200);
  assert.equal((await call('POST', '/dorim3/resident-login', HONG)).status, 200);
  assert.deepEqual((await call('POST', '/dorim3/resident-apply', { ...HONG, agreed: true })).data, first.data);
  assert.equal(db.prepare('SELECT state FROM village_residents').get().state, 'active');
});

test('fails closed without the server key, refuses cross-site requests and bad input, and purges', async () => {
  const { call, env, db } = setup();
  assert.equal((await call('POST', '/dorim3/resident-login', HONG, { origin: 'https://evil.example' })).status, 403);
  for (const bad of [{ name: '홍', phone: '010-1234-5678' }, { name: '홍길동', phone: '061-450-4251' }, { name: '홍1', phone: '010-1234-5678' }]) assert.throws(() => cleanResident(bad));
  await call('POST', '/dorim3/resident-apply', { ...HONG, agreed: true });
  db.exec("UPDATE village_residents SET created_at='2020-01-01T00:00:00Z'"); await purgeExpiredVillageProposals(env);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM village_residents').get().n, 0);
  delete env.MAIL_CREDENTIAL_KEY;
  assert.equal((await call('POST', '/dorim3/resident-login', HONG)).status, 503);
});

test('minutes and officers are published once, by date, and hold no private numbers', async () => {
  const { call, db } = setup(); const sql = read('migrations/202612270210_village_dorim3_minutes.sql');
  db.exec(sql);
  const c = (await call('GET', '/dorim3/public')).data.contents; assert.equal(c.length, 2);
  const m = c.find((x) => x.category === 'records'), p = c.find((x) => x.category === 'people');
  assert.equal(m.eventOn, '2026-12-26'); assert.match(m.body, /166평/); assert.match(p.body, /개발위원장: 박석한/); assert.match(p.body, /이장: 확인 후 등록/);
  assert.doesNotMatch(sql, /\b01\d-?\d{3,4}-?\d{4}\b|계좌/);
});

test('village headers show one resident login, and name plus logout once signed in', () => {
  for (const p of ['dorim3/index.html', 'space/index.html', 'dorim3/my/index.html']) { const head = read('community/villages/' + p).match(/<header[\s\S]*?<\/header>/)[0]; assert.equal((head.match(/로그인/g) || []).length, 1, p); assert.match(head, /class="village-my-entry" data-ekodi-page-login/); }
  assert.match(read('shell/unified-user-auth.js'), /\[data-ekodi-page-login\]/);
  const live = read('community/villages/live.js'); assert.match(live, /village-pass-logout/); assert.match(live, /resident-logout/);
});
