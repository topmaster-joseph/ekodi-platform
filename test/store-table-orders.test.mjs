import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isStoreTableOrdersPath, routeStoreTableOrders, STORE_TABLE_ORDERS_JS } from '../store-table-orders-route.js';
import { storeTableOrderGuestJs } from '../store-table-order-guest.js';
import { storeOrderClientJs, STORE_TABLE_COUNT } from '../store-qr-order.js';
import { bbqcgOrderClientScript } from '../bbqcg-order-portal.js';
const read = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sql = read('supabase/migrations/20261228180000_store_table_orders.sql');
const body = (name) => sql.slice(sql.indexOf('function public.' + name + '('), sql.indexOf('revoke all on function public.' + name + '('));

test('store board: page, assets and router wiring', async () => {
  for (const p of ['/bbqcg/orders', '/pizzamaru/orders/', '/bbqcg/orders/app.js', '/bbqcg/orders/app.css']) assert.equal(isStoreTableOrdersPath(p), true, p);
  for (const p of ['/bbqcg/order', '/bbqcg/admin/orders', '/jadam/orders', '/bbqcg']) assert.equal(isStoreTableOrdersPath(p), false, p);
  const page = routeStoreTableOrders(new Request('https://ekodi.kr/bbqcg/orders'));
  assert.equal(page.status, 200); assert.equal(page.headers.get('cache-control'), 'no-store'); assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(routeStoreTableOrders(new Request('https://ekodi.kr/bbqcg/orders', { method: 'POST' })).status, 405);
  assert.match(read('platform-router-entry-worker.js'), /isStoreTableOrdersPath\(url\.pathname\)\)return routeStoreTableOrders/);
});

test('board and guest scripts are valid and never print untrusted text as HTML', async () => {
  new Function(STORE_TABLE_ORDERS_JS.replace(/^import .*$/m, '')); new Function(storeOrderClientJs); new Function(await bbqcgOrderClientScript().text());
  assert.doesNotMatch(STORE_TABLE_ORDERS_JS, /innerHTML/);
  assert.equal((storeTableOrderGuestJs.match(/innerHTML/g) || []).length, 2, 'only the page\'s own lead text is saved and restored');
  assert.match(storeTableOrderGuestJs, /store_table_order_open/);
  assert.match(storeTableOrderGuestJs, /매장 직원 확인 전/);
  assert.doesNotMatch(storeTableOrderGuestJs, /결제 ?완료/);
});

test('schema: closed tables, server prices, live desk only, managers only', () => {
  assert.equal((sql.match(/enable row level security/g) || []).length, 2);
  assert.doesNotMatch(sql, /grant\s+(select|insert|update|all)|@gmail\.com|customer_(name|phone)/i);
  assert.match(body('store_table_order_send'), /if not public\.store_table_order_open\(p_slug\)/);
  assert.match(body('store_table_order_send'), /join public\.store_menu_items/);
  assert.doesNotMatch(body('store_table_order_send'), /x->>'price'/);
  assert.match(body('store_table_order_send'), /too_many_orders/);
  for (const fn of ['store_table_order_board', 'store_table_order_update']) { assert.match(body(fn), /can_manage_store_user_site/); assert.match(sql, new RegExp('grant execute on function public\\.' + fn + '\\([^)]*\\) to authenticated;')); }
  assert.match(sql, new RegExp('select id, ' + STORE_TABLE_COUNT + ' from public\\.stores'));
});
