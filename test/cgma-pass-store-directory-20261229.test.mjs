import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { routePass, directory, newStoreRequest } from '../cgma-pass.js';
const STORE = 'ba050000-c8a3-4c79-8e91-e74ac5da44cb';
const D1 = () => { const db = new DatabaseSync(':memory:'); const st = (q, a = []) => ({ run: async () => ({ meta: db.prepare(q).run(...a) }), all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) || null, bind: (...v) => st(q, v) }); return { raw: db, prepare: q => st(q), batch: async list => { for (const x of list) await x.run(); } }; };
const world = ({ role = 'member', listOk = true } = {}) => { const sent = []; return { sent, fetch: async (url, init = {}) => {
  url = String(url);
  if (url.endsWith('/auth/v1/user')) return Response.json({ id: 'u1', email: 'a@b.kr' });
  if (url.includes('activity_contexts')) return Response.json(role ? [{ tenant: 'cheonggye', tenant_id: 't', authorization_role: role }] : []);
  if (url.includes('site_workspaces')) return Response.json([{ store_id: STORE, workspace_key: 'store:' + STORE, store_name: 'BBQ 무안청계점' }]);
  if (url.includes('api/merchants')) return listOk === true ? Response.json({ items: [{ name: '일오삼', address: '승달산길 36', industry: '음식점', phone: '010' }, { name: 'BBQ무안청계점', address: '승달산길 37-1', industry: '치킨' }, { name: '<b>x' }] }) : new Response('', { status: 500 });
  if (url.includes('core-api/public/stores')) return listOk === 'backup' ? Response.json({ stores: [{ name: '예비가게', public_address: '도림길 1' }] }) : new Response('', { status: 500 });
  if (url.endsWith('/access-api/request')) { sent.push(JSON.parse(init.body)); return Response.json({ ok: true, request: { id: 'r' } }, { status: 201 }); }
  throw new Error(url); } }; };
const env = () => ({ DB: D1(), SUPABASE_URL: 'https://sb', SUPABASE_PUBLISHABLE_KEY: 'k' });
const post = async (e, w, body) => { const real = globalThis.fetch; globalThis.fetch = w.fetch; try { const r = await routePass(new Request('https://ekodi.kr/cgma/my/pass/api', { method: 'POST', headers: { origin: 'https://ekodi.kr', 'content-type': 'application/json', authorization: 'Bearer a.b.c' }, body: JSON.stringify(body) }), e); return { status: r.status, body: await r.json() }; } finally { globalThis.fetch = real; } };
const fresh = { action: 'apply', fresh: true, agree: true, name: '새가게', biz: '123-45-67890', address: '청계면 승달산길 1', phone: '061-452-0000', boss: '홍길동', bossPhone: '010-1234-5678' };

test('내 가게가 맨 앞, 상가명단은 상호·주소·업종만, 같은 이름은 한 번', async () => {
  const { status, body } = await post(env(), world(), { action: 'directory' });
  assert.equal(status, 200);
  assert.deepEqual(body.items, [{ name: 'BBQ 무안청계점', address: '승달산길 37-1', kind: '치킨', mine: true }, { name: '일오삼', address: '승달산길 36', kind: '음식점', mine: false }]);
  assert.equal((await post(env(), world({ role: '' }), { action: 'directory' })).status, 403);
  const down = await post(env(), world({ listOk: false }), { action: 'directory' });
  assert.equal(down.body.failed, true); assert.equal(down.body.items.length, 1);
  const backup = await post(env(), world({ listOk: 'backup' }), { action: 'directory' });
  assert.equal(backup.body.failed, false); assert.equal(backup.body.items[1].name, '예비가게');
});
test('목록에서 고른 매장만 연결 신청되고 주소가 남는다', async () => {
  const e = env();
  assert.equal((await post(e, world(), { action: 'apply', name: '아무가게', source: 'list' })).status, 400);
  assert.equal((await post(e, world(), { action: 'apply', name: '일오삼' })).status, 200);
  assert.deepEqual({ ...e.DB.raw.prepare('SELECT s.name,s.state,i.source,i.address FROM cp_stores s JOIN cp_store_info i ON i.store=s.id').get() }, { name: '일오삼', state: 'pending', source: 'list', address: '승달산길 36' });
});
test('없는 가게는 상인회 신규 점포 접수와 연결 신청을 함께 하고, 사업자번호·연락처는 저장하지 않는다', async () => {
  const e = env(), w = world(), r = await post(e, w, fresh);
  assert.equal(r.status, 200);
  assert.deepEqual([w.sent[0].site, w.sent[0].tenant, w.sent[0].role, w.sent[0].business_name], ['cgma', 'cheonggye', 'store_owner', '새가게']);
  assert.match(w.sent[0].note, /매장 전화: 061-452-0000/);
  assert.equal(e.DB.raw.prepare('SELECT source FROM cp_store_info').get().source, 'new');
  assert.doesNotMatch(JSON.stringify([e.DB.raw.prepare('SELECT * FROM cp_stores').all(), e.DB.raw.prepare('SELECT * FROM cp_store_info').all()]), /67890|5678|홍길동/);
  assert.equal((await post(env(), world(), { ...fresh, name: '일 오삼' })).status, 409);
  for (const bad of [{ biz: '1' }, { phone: '1' }, { address: '' }, { boss: '' }, { bossPhone: '02' }, { agree: false }]) assert.throws(() => newStoreRequest({ ...fresh, ...bad }));
});
