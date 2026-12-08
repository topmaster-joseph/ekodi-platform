// EKODI-PRINT-PAY-001 — 에코디인쇄 카드결제: 서버 금액 계산 · 본인 주문 · 토스 승인 검증 · 관리자 진행 기록
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkoutAmount, printSale } from '../print-pay-core.js';
import { createOrder, confirm, status, progress, handlePrintPay, renderCheckout } from '../print-pay-worker.js';

const prices = JSON.parse(readFileSync(new URL('../print-studio/unit-prices.json', import.meta.url), 'utf8'));
const hub = readFileSync(new URL('../print-studio/hub.js', import.meta.url), 'utf8');
const UID = '11111111-1111-4111-8111-111111111111', OTHER = '22222222-2222-4222-8222-222222222222';
const R1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1', R2 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const card = (id = R1, extra = {}) => ({ id, owner_id: UID, product_key: 'cards', service_mode: 'ready_to_print', format_label: '명함 90×50 mm', quantity: 500, headline: '정찬균', fulfillment_mode: 'courier', design_snapshot: { sides: '단면' }, ...extra });

test('pricing 2026-12-09b: vendor cost × 1.2 with 3,000원 minimum margin (VAT excluded)', () => {
  assert.equal(prices.pricing.vendor_markup, 1.2);
  assert.equal(prices.pricing.min_margin_krw, 3000);
  assert.equal(printSale(prices, card()), 5900);                                   // 2,900 + 3,000
  assert.equal(printSale(prices, { ...card(), quantity: 1000 }), 8800);             // 5,800 + 3,000
  assert.equal(printSale(prices, { product_key: 'flyers', format_label: 'A4 210×297 mm', quantity: 4000, design_snapshot: {} }), 24000); // 20,000 × 1.2
  assert.equal(printSale(prices, { product_key: 'banners', format_label: '5000×900 mm', quantity: 1, design_snapshot: {} }), 16090);   // 오프린트미 13,090 + 3,000
  assert.ok(printSale(prices, { product_key: 'posters', format_label: 'A3 297×420 mm', quantity: 100, design_snapshot: {} }) > 0, 'non-vendor items keep market price');
});

test('browser estimate (hub.js) and server printSale give the same amount', () => {
  const PRICES = prices, areaM2 = l => { const m = String(l || '').match(/(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm/i); return m ? (Number(m[1]) * Number(m[2])) / 1e6 : 0; };
  const src = hub.slice(hub.indexOf('function vendorCostOf('), hub.indexOf('/* 제작비·배송비'));
  const { estimate } = new Function('PRICES', 'areaM2', src + 'return {estimate};')(PRICES, areaM2);
  const cases = [['cards', '명함 90×50 mm', [100, 200, 500, 1000, 5000]], ['flyers', 'A4 210×297 mm', [500, 2000, 4000]], ['flyers', 'A4 세로 4분할 재단 · 원지 210×297 mm', [4000]],
    ['banners', '3000×900 mm', [1, 2]], ['posters', 'A2 420×594 mm', [10, 100]], ['stickers', '업체 협의', [100, 1000]], ['booklets', 'A5 148×210 mm', [100]]];
  for (const [k, label, qs] of cases) for (const qty of qs) for (const sides of ['단면', '양면']) {
    const row = { product_key: k, format_label: label, quantity: qty, design_snapshot: { sides } };
    assert.equal(estimate({ product_key: k, format_label: label }, qty, { sides }), printSale(prices, row), `${k} ${label} ${qty} ${sides}`);
  }
});

test('checkout amount: print + design fee, VAT, courier shipping 3,000원 once up to 30,000원', () => {
  assert.deepEqual(checkoutAmount(prices, [card()]), { items: [{ id: R1, print: 5900, design: 0, subtotal: 5900 }], subtotal: 5900, vat: 590, goods: 6490, shipping: 3000, amount: 9490, version: prices.version });
  const two = checkoutAmount(prices, [card(), card(R2, { service_mode: 'design_and_print' })]);
  assert.equal(two.subtotal, 5900 + 5900 + 30000); assert.equal(two.shipping, 0); assert.equal(two.amount, 45980);
  assert.equal(checkoutAmount(prices, [card(R1, { fulfillment_mode: 'pickup' })]).shipping, 0);
  assert.equal(checkoutAmount(prices, [{ ...card(), product_key: 'cards', format_label: '규격 없음', quantity: 0 }]), null);
});

function fakeDb(seed = {}) {
  const orders = new Map(Object.entries(seed.orders || {})), items = [...(seed.items || [])], log = [];
  const run = (sql, args) => {
    log.push(sql.trim().split(/\s+/).slice(0, 3).join(' '));
    if (/^INSERT INTO print_pay_orders/.test(sql)) { const [id, owner_id, amount, order_name, breakdown, price_version, status, expires_at] = args; orders.set(id, { id, owner_id, amount, order_name, breakdown, price_version, status, expires_at }); }
    else if (/^INSERT INTO print_pay_items/.test(sql)) items.push({ order_id: args[0], request_id: args[1], amount: args[2] });
    else if (/^UPDATE print_pay_orders SET status='paid'/.test(sql)) { const o = orders.get(args[5]); if (o && o.status === 'payment_pending') Object.assign(o, { status: 'paid', payment_key: args[0], payment_method: args[1], approved_at: args[2], receipt_url: args[3] }); }
    else if (/^UPDATE print_pay_orders SET (vendor_ref|shipped_ref|completed_at)=/.test(sql)) { const col = /SET (\w+)=/.exec(sql)[1]; orders.get(args[2])[col] = args[0]; }
    return { success: true };
  };
  const all = (sql, args) => {
    const paid = items.filter(i => args.includes(i.request_id) && orders.get(i.order_id)?.status === 'paid');
    return { results: paid.map(i => ({ request_id: i.request_id, order_id: i.order_id, ...orders.get(i.order_id) })) };
  };
  return { orders, items, log,
    prepare(sql) { let args = []; const st = { bind: (...a) => { args = a; return st; }, run: async () => run(sql, args), first: async () => (/FROM print_pay_orders WHERE id=\?/.test(sql) ? orders.get(args[0]) || null : null), all: async () => all(sql, args), _run: () => run(sql, args) }; return st; },
    async batch(list) { for (const s of list) s._run(); return []; } };
}
const live = db => ({ PAYMENTS_ENABLED: 'true', TOSS_CLIENT_KEY: 'live_gck_abc123', TOSS_SECRET_KEY: 'live_gsk_def456', TOSS_WIDGET_VARIANT: 'qtin', DB: db });
const TOKEN = 'eyJhbGciOiJIUzI1NiJ9.payload.signature';
function supabase({ user = UID, rows = [card()], ops = [] } = {}) {
  return async (url, init) => {
    assert.equal(init.headers.authorization, `Bearer ${TOKEN}`);
    const u = String(url);
    const ok = body => new Response(JSON.stringify(body), { status: 200 });
    if (u.endsWith('/auth/v1/user')) return user ? ok({ id: user, email: 'a@ekodi.kr' }) : new Response('{}', { status: 401 });
    if (u.includes('/rest/v1/print_service_operators')) return ok(ops);
    if (u.includes('/rest/v1/print_requests')) return ok(rows);
    return new Response('[]', { status: 404 });
  };
}
const post = (path, body, token = TOKEN) => new Request('https://ekodi.kr' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

test('createOrder: login required, live keys required, own orders only, amount computed by the server', async () => {
  const db = fakeDb();
  assert.equal((await createOrder(live(db), post('/print/pay/api/orders', { ids: [R1] }, ''), { fetcher: supabase() })).status, 401);
  assert.equal((await createOrder({ ...live(db), TOSS_SECRET_KEY: '' }, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).status, 503);
  assert.equal((await createOrder({ ...live(db), TOSS_CLIENT_KEY: 'test_gck_x', TOSS_SECRET_KEY: 'test_gsk_y' }, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).status, 503, 'test keys: managers only');
  assert.equal((await createOrder(live(db), post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase({ rows: [card(R1, { owner_id: OTHER })] }) })).status, 403);
  const res = await createOrder(live(db), post('/print/pay/api/orders', { ids: [R1], amount: 10 }), { fetcher: supabase() });
  assert.equal(res.status, 201);
  const data = await res.json();
  assert.equal(data.amount, 9490, 'browser-sent amount is ignored');
  assert.match(data.orderId, /^PRINT-\d{8}-[a-f0-9]{20}$/);
  assert.equal(data.clientKey, 'live_gck_abc123'); assert.ok(!JSON.stringify(data).includes('live_gsk'), 'secret key never leaves the server');
  assert.equal(data.successUrl, 'https://ekodi.kr/print/pay/success');
  assert.equal(db.orders.get(data.orderId).amount, 9490);
  assert.deepEqual(db.items.map(i => i.request_id), [R1]);
});

test('confirm: amount and Toss result must match the ledger; double payment refused', async () => {
  const db = fakeDb(), env = live(db);
  const data = await (await createOrder(env, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).json();
  let calls = 0;
  const toss = async (_env, profile, path, opts) => { calls++; assert.equal(profile, 'ekodi'); assert.equal(path, '/v1/payments/confirm'); assert.equal(opts.body.amount, 9490); return { orderId: data.orderId, totalAmount: 9490, status: 'DONE', method: '카드', approvedAt: '2026-12-09T03:00:00+09:00', receipt: { url: 'https://dashboard.tosspayments.com/receipt/x' } }; };
  assert.equal((await confirm(env, { paymentKey: 'pk_test_123456', orderId: data.orderId, amount: 100 }, { toss })).ok, false, 'tampered amount');
  assert.equal(calls, 0);
  const ok = await confirm(env, { paymentKey: 'pk_test_123456', orderId: data.orderId, amount: 9490 }, { toss });
  assert.equal(ok.ok, true); assert.equal(db.orders.get(data.orderId).status, 'paid');
  assert.equal((await confirm(env, { paymentKey: 'pk_other_99999', orderId: data.orderId, amount: 9490 }, { toss })).ok, false);
  assert.equal((await createOrder(env, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).status, 409, 'already paid request cannot be paid again');
  const mismatch = fakeDb(), env2 = live(mismatch);
  const d2 = await (await createOrder(env2, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).json();
  const bad = await confirm(env2, { paymentKey: 'pk_test_123456', orderId: d2.orderId, amount: 9490 }, { toss: async () => ({ orderId: d2.orderId, totalAmount: 1000, status: 'DONE' }) });
  assert.equal(bad.ok, false); assert.equal(mismatch.orders.get(d2.orderId).status, 'payment_pending');
});

test('status + manager progress: paid state visible to owner, progress writable only by print managers', async () => {
  const db = fakeDb(), env = live(db);
  const data = await (await createOrder(env, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).json();
  await confirm(env, { paymentKey: 'pk_test_123456', orderId: data.orderId, amount: 9490 }, { toss: async () => ({ orderId: data.orderId, totalAmount: 9490, status: 'DONE', method: '카드' }) });
  const get = new Request(`https://ekodi.kr/print/pay/api/status?ids=${R1}`, { headers: { authorization: `Bearer ${TOKEN}` } });
  const st = await (await status(env, get, new URL(get.url), { fetcher: supabase() })).json();
  assert.equal(st.items[R1].amount, 9490); assert.equal(st.manager, false); assert.equal(st.payReady, true);
  assert.equal((await progress(env, post('/print/pay/api/admin/progress', { orderId: data.orderId, step: 'vendor', ref: 'W123' }), { fetcher: supabase() })).status, 403);
  const mgr = supabase({ ops: [{ role: 'manager', active: true }] });
  assert.equal((await progress(env, post('/print/pay/api/admin/progress', { orderId: data.orderId, step: 'shipped', ref: 'T1' }), { fetcher: mgr })).status, 409, 'vendor order first');
  assert.equal((await progress(env, post('/print/pay/api/admin/progress', { orderId: data.orderId, step: 'vendor', ref: '와우프레스 W123' }), { fetcher: mgr })).status, 200);
  assert.equal(db.orders.get(data.orderId).vendor_ref, '와우프레스 W123');
});

test('checkout page: Toss SDK with nonce CSP, no secret, routed under /print/pay', async () => {
  const res = renderCheckout();
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /script-src 'self' 'nonce-[A-Za-z0-9]+' https:\/\/js\.tosspayments\.com/);
  assert.match(csp, /frame-ancestors 'none'/);
  const page = await res.text();
  assert.match(page, /js\.tosspayments\.com\/v2\/standard/);
  assert.match(page, /\/print\/pay\/api\/orders/);
  assert.doesNotMatch(page, /gsk_|TOSS_SECRET/);
  assert.equal((await handlePrintPay(new Request('https://ekodi.kr/print/pay/nope'), live(fakeDb()))).status, 404);
  const worker = readFileSync(new URL('../qtin-order-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /path === PRINT_PAY_BASE \|\| path\.startsWith\(`\$\{PRINT_PAY_BASE\}\/`\)\) return handlePrintPay/);
  const toml = readFileSync(new URL('../wrangler.qtin-order.toml', import.meta.url), 'utf8');
  assert.match(toml, /pattern = "ekodi\.kr\/print\/pay\*"/);
  assert.match(hub, /const payHref=ids=>'\/print\/pay\/\?ids='/);
  assert.match(hub, /fetch\('\/print\/pay\/api\/status\?ids='/);
});
