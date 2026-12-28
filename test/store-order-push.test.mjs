import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleStoreOrders, isStoreOrdersApiPath } from '../store-orders-api.js';
import { STORE_TABLE_ORDERS_JS } from '../store-table-orders-route.js';
import { storeTableOrderGuestJs } from '../store-table-order-guest.js';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const KEY = '2b8c9f65-755b-4f6a-8ad2-2cc1fd974b5a';
function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(read('migrations/202612281300_store_order_push.sql'));
  return { prepare: (sql) => { const st = db.prepare(sql); let args = []; const api = { bind: (...a) => { args = a; return api; }, run: async () => st.run(...args), first: async () => st.get(...args) ?? null, all: async () => ({ results: st.all(...args) }) }; return api; } };
}
const order = (o = {}) => ({ seq: 4, status: 'new', table: 3, total: 48000, items: [{ name: '황금올리브치킨', n: 2 }], ...o });
const jwt = (sub) => 'h.' + Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.s';
const sub = (n) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } });
const post = (path, body, headers = {}) => new Request('https://ekodi.kr/api/store-orders/' + path, { method: 'POST', headers: { origin: 'https://ekodi.kr', 'x-ekodi-intake-request': '1', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const reply = (data, status = 200) => async () => new Response(JSON.stringify(data), { status });
const register = (env, slugs = ['bbqcg'], n = 1) => handleStoreOrders(post('push', { subscription: sub(n) }, { authorization: 'Bearer ' + jwt('u' + n) }), env, { fetch: reply(slugs.map((slug) => ({ slug }))) });
const count = async (env) => (await env.DB.prepare('SELECT COUNT(*) n FROM store_order_push_devices').first()).n;

test('new order, seat move and cancel each ring once, from the real order', async () => {
  const env = { DB: d1() }, sent = []; assert.equal((await register(env)).status, 200);
  const ring = async (o, slug = 'bbqcg') => handleStoreOrders(post('notify', { slug, key: KEY, title: '위조' }), env, { fetch: reply(o ? [o] : []), send: async (d, m) => { sent.push(m); return { ok: true, status: 201 }; } });
  await ring(order()); await ring(order());
  assert.equal(sent.length, 1); assert.equal(sent[0].title, '[BBQ 무안청계점] 테이블 3 새 주문'); assert.match(sent[0].body, /황금올리브치킨×2 · 48,000원/); assert.equal(sent[0].targetPath, '/bbqcg/orders'); assert.equal(sent[0].urgency, 'high');
  await ring(order({ table: 7, from: 3, status: 'accepted' })); assert.match(sent[1].title, /자리 이동 3 → 7/);
  await ring(order({ table: 7, status: 'done' })); assert.equal(sent.length, 2);
  await ring(order({ table: 3, status: 'accepted' })); assert.match(sent[2].title, /자리 이동 7 → 3/);
  await ring(order({ table: 3, status: 'cancelled' })); assert.match(sent[3].title, /주문 취소/);
  assert.equal((await ring(null)).status, 404, 'an unknown key rings nobody'); assert.equal(sent.length, 4);
});

test('a device rings only for stores its account manages; failures never surface', async () => {
  const env = { DB: d1() }, sent = []; await register(env, ['pizzamaru']);
  const go = (slug, send) => handleStoreOrders(post('notify', { slug, key: crypto.randomUUID() }), env, { fetch: reply([order()]), send });
  await go('bbqcg', async (d, m) => { sent.push(m); return { ok: true }; }); assert.equal(sent.length, 0);
  assert.equal((await go('pizzamaru', async () => { throw Error('down'); })).status, 200); assert.equal(await count(env), 1);
  assert.equal((await go('pizzamaru', async () => ({ ok: false, status: 410 }))).status, 200); assert.equal(await count(env), 0);
});

test('refusals: no login, not a manager, foreign origin, bad key, database outage', async () => {
  const env = { DB: d1() }, auth = { authorization: 'Bearer ' + jwt('u9') };
  assert.equal((await handleStoreOrders(post('push', { subscription: sub(3) }), env, {})).status, 401);
  assert.equal((await handleStoreOrders(post('push', { subscription: sub(3) }, auth), env, { fetch: reply({ message: 'store_owner_or_admin_required' }, 403) })).status, 403);
  assert.equal((await handleStoreOrders(post('push', { subscription: { endpoint: 'https://evil.example/x' } }, auth), env, { fetch: reply([{ slug: 'bbqcg' }]) })).status, 400);
  assert.equal(await count(env), 0);
  assert.equal((await handleStoreOrders(post('notify', { slug: 'bbqcg', key: KEY }, { origin: 'https://evil.example' }), env, {})).status, 403);
  assert.equal((await handleStoreOrders(post('notify', { slug: 'jadam', key: KEY }), env, {})).status, 400);
  assert.equal((await handleStoreOrders(post('notify', { slug: 'bbqcg', key: KEY }), env, { fetch: async () => { throw Error('net'); } })).status, 503);
});

test('off switch removes only my own device', async () => {
  const env = { DB: d1() }; await register(env, ['bbqcg'], 1); await register(env, ['bbqcg'], 2);
  const off = (user, n) => handleStoreOrders(post('push/off', { endpoint: sub(n).endpoint }, { authorization: 'Bearer ' + jwt(user) }), env, { fetch: reply([{ slug: 'bbqcg' }]) });
  await off('u1', 2); assert.equal(await count(env), 2); await off('u1', 1); assert.equal(await count(env), 1);
});

test('wiring: control API route, release lane, page and guest hooks', () => {
  assert.equal(isStoreOrdersApiPath('/api/store-orders/notify'), true); assert.equal(isStoreOrdersApiPath('/api/store-ordersx'), false);
  assert.match(read('customer-entry-worker.js'), /isStoreOrdersApiPath\(path\)/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'), /'store-orders-api\.js'/);
  assert.match(read('.github/workflows/deploy-control-api.yml'), /'store-orders-api\.js'/);
  assert.match(STORE_TABLE_ORDERS_JS, /id=>document|pushOn\(true\)/);
  assert.equal((storeTableOrderGuestJs.match(/\bring\(/g) || []).length, 3, 'send, move, cancel');
});

test('guest order page changes ship with the Space Worker that serves them', () => {
  const lane = read('.github/workflows/deploy-space.yml'), converge = read('scripts/converge-orchestrated-pr-merge.mjs');
  const space = converge.slice(converge.indexOf('const spaceTouched='), converge.indexOf('const spaceTouched=') + 900);
  for (const f of ['store-qr-order.js', 'store-table-order-guest.js', 'bbqcg-order-portal.js']) {
    assert.equal(lane.split("- '" + f + "'").length - 1, 2, f + ' in push and pull_request paths');
    assert.ok(space.includes("'" + f + "'"), f + ' in the converge lane');
  }
});
