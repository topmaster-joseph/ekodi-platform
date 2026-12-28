import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleStoreOrders, isStoreOrdersApiPath } from '../store-orders-api.js';
import { isStoreOrdersPath, routeStoreOrders, STORE_ORDERS_JS } from '../store-orders-route.js';
import { storeOrderClientJs } from '../store-qr-order.js';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const KEY = 'a'.repeat(64);
function d1() {
  const db = new DatabaseSync(':memory:'); db.exec(read('migrations/202612281300_store_order_push.sql'));
  return { prepare: (sql) => { const st = db.prepare(sql); let args = []; const api = { bind: (...a) => { args = a; return api; }, run: async () => st.run(...args), first: async () => st.get(...args) ?? null, all: async () => ({ results: st.all(...args) }) }; return api; } };
}
const order = { no: 4, status: 'pending', table: '7', table_first: '3', total: 48000, items: [{ name: '황금올리브치킨', quantity: 2, line_total: 46000 }] };
const jwt = (sub) => 'h.' + Buffer.from(JSON.stringify({ sub })).toString('base64url') + '.s';
const sub = (n) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: 'B'.repeat(87), auth: 'A'.repeat(22) } });
const post = (path, body, headers = {}) => new Request('https://ekodi.kr/api/store-orders/' + path, { method: 'POST', headers: { origin: 'https://ekodi.kr', 'x-ekodi-intake-request': '1', 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });
const reply = (data, status = 200) => async () => new Response(JSON.stringify(data), { status });

test('guest order: server passes no price authority, notifies once, and a resend stays silent', async () => {
  const env = { DB: d1() }, sent = [], calls = [], send = async (d, m) => { sent.push([d.endpoint, m]); return { ok: true, status: 201 }; };
  const staff = reply({ stores: [{ slug: 'bbqcg' }], orders: [] });
  assert.equal((await handleStoreOrders(post('push', { subscription: sub(1) }, { authorization: 'Bearer ' + jwt('u1') }), env, { fetch: staff })).status, 200);
  const body = { slug: 'bbqcg', key: KEY, table: '7', items: [{ id: 'x', q: 2 }], total: 48000 };
  const created = await handleStoreOrders(post('submit', body), env, { send, fetch: async (u, o) => { calls.push([u, JSON.parse(o.body), o.headers]); return new Response(JSON.stringify({ ...order, created: true })); } });
  assert.equal(created.status, 201);
  assert.equal((await created.json()).order.no, 4);
  assert.match(calls[0][0], /rpc\/store_table_order_submit$/); assert.equal(calls[0][1].p_total, 48000); assert.equal(calls[0][2].authorization, undefined);
  assert.equal(sent.length, 1); assert.match(sent[0][1].title, /테이블 7 새 주문/); assert.match(sent[0][1].body, /48,000원/); assert.equal(sent[0][1].targetPath, '/bbqcg/orders'); assert.equal(sent[0][1].urgency, 'high');
  await handleStoreOrders(post('submit', body), env, { send, fetch: reply({ ...order, created: false }) });
  assert.equal(sent.length, 1);
  await handleStoreOrders(post('guest', { key: KEY, action: 'move', table: '7' }), env, { send, fetch: reply({ ...order, changed: true, moved_from: '3', slug: 'bbqcg' }) });
  assert.match(sent[1][1].title, /자리 이동 3 → 7/);
  await handleStoreOrders(post('guest', { key: KEY, action: 'status' }), env, { send, fetch: reply({ ...order, changed: false, slug: 'bbqcg' }) });
  await handleStoreOrders(post('submit', { ...body, slug: 'pizzamaru' }), env, { send, fetch: reply({ ...order, created: true }) });
  assert.equal(sent.length, 2, 'another store does not ring this device');
});

test('push failure never fails the order; a gone device is forgotten', async () => {
  const env = { DB: d1() };
  await handleStoreOrders(post('push', { subscription: sub(2) }, { authorization: 'Bearer ' + jwt('u1') }), env, { fetch: reply({ stores: [{ slug: 'bbqcg' }] }) });
  const go = (send) => handleStoreOrders(post('submit', { slug: 'bbqcg', key: KEY, table: '1', items: [], total: 1 }), env, { send, fetch: reply({ ...order, created: true }) });
  assert.equal((await go(async () => { throw Error('down'); })).status, 201);
  assert.equal((await go(async () => ({ ok: false, status: 410 }))).status, 201);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM store_order_push_devices').first()).n, 0);
});

test('refusals: closed store, foreign origin, no staff rights, unknown store, database outage', async () => {
  const env = { DB: d1() }, b = { slug: 'bbqcg', key: KEY, table: '1', items: [], total: 1 };
  const closed = await handleStoreOrders(post('submit', b), env, { fetch: reply({ message: 'not_accepting' }, 400) });
  assert.equal(closed.status, 409); assert.match((await closed.json()).error, /받지 않습니다/);
  assert.equal((await handleStoreOrders(post('submit', b, { origin: 'https://evil.example' }), env, { fetch: reply({}) })).status, 403);
  assert.equal((await handleStoreOrders(post('submit', { ...b, slug: 'jadam' }), env, { fetch: reply({}) })).status, 404);
  assert.equal((await handleStoreOrders(post('submit', b), env, { fetch: async () => { throw Error('net'); } })).status, 503);
  assert.equal((await handleStoreOrders(post('push', { subscription: sub(3) }), env, { fetch: reply({}) })).status, 401);
  assert.equal((await handleStoreOrders(post('push', { subscription: sub(3) }, { authorization: 'Bearer ' + jwt('u2') }), env, { fetch: reply({ message: 'store_staff_required' }, 403) })).status, 403);
  assert.equal((await env.DB.prepare('SELECT COUNT(*) n FROM store_order_push_devices').first()).n, 0);
  assert.equal((await (await handleStoreOrders(new Request('https://ekodi.kr/api/store-orders/open?slug=bbqcg'), env, { fetch: reply({ open: false, tables: 12 }) })).json()).open, false);
});

test('inbox page, routing and release lanes', () => {
  for (const p of ['/bbqcg/orders', '/bbqcg/orders/', '/bbqcg/orders/app.js', '/bbqcg/orders/app.css', '/pizzamaru/orders']) assert.equal(isStoreOrdersPath(p), true, p);
  for (const p of ['/bbqcg/order', '/bbqcg', '/bbqcg/orders/x']) assert.equal(isStoreOrdersPath(p), false, p);
  assert.equal(isStoreOrdersApiPath('/api/store-ordersx'), false);
  const page = routeStoreOrders(new Request('https://ekodi.kr/bbqcg/orders'));
  assert.equal(page.status, 200); assert.match(page.headers.get('content-security-policy'), /script-src 'self'/); assert.match(page.headers.get('x-robots-tag'), /noindex/);
  assert.match(STORE_ORDERS_JS, /연결이 끊겼습니다/); assert.doesNotMatch(STORE_ORDERS_JS, /innerHTML/);
  assert.match(storeOrderClientJs, /sendBtn\.hidden=!open/); assert.doesNotMatch(storeOrderClientJs, /innerHTML|paymentKey/);
  assert.match(read('customer-entry-worker.js'), /isStoreOrdersApiPath\(path\)/);
  assert.match(read('platform-router-entry-worker.js'), /routeStoreOrders\(request\)/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'), /'store-orders-api\.js'/);
  assert.match(read('.github/workflows/deploy-site-core.yml'), /'store-orders-route\.js'/);
});

test('ledger: ordering starts off, keys are stored hashed, tables are closed to the Data API', () => {
  const sql = read('supabase/migrations/20261228130000_store_table_orders.sql');
  assert.match(sql, /accepting boolean not null default false/);
  assert.match(sql, /sha256\(convert_to\(p_key,'UTF8'\)\)/);
  assert.match(sql, /price_changed/);
  assert.doesNotMatch(sql, /customer_name|customer_phone/);
  for (const t of ['store_order_settings', 'store_table_orders', 'store_table_order_events']) assert.match(sql, new RegExp(`revoke all on public\\.${t} from public, anon, authenticated, service_role`));
  assert.doesNotMatch(sql, /\b(drop|delete|truncate)\b/i);
});
