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
const card = (id = R1, extra = {}) => ({ id, owner_id: UID, product_key: 'cards', service_mode: 'ready_to_print', format_label: '명함 90×50 mm', quantity: 500, headline: '정찬균', fulfillment_mode: 'courier', finish: '재단만 (90×50)', design_snapshot: { sides: '단면', paper: '스노우 250g 무코팅', color: '컬러' }, ...extra });

const QUOTE = { cards: { '500|단면': 6010, '500|양면': 6730 }, banners: { '1|단면': 16560 } };
const quote = async (k, label, qty, sides) => { const v = QUOTE[k]?.[`${qty}|${sides}`]; return k === 'booklets' ? null : v ? { sale: v } : null; };

test('vendor names and costs are internal: not in the public price table, page or repo migration data', () => {
  const pub = readFileSync(new URL('../print-studio/unit-prices.json', import.meta.url), 'utf8');
  assert.ok(!('vendor' in prices));
  assert.doesNotMatch(pub, /https?:\/\/|원가|vendor|min_margin/i);
  assert.deepEqual(Object.keys(prices.items), ['booklets']);
  for (const f of ['../print-studio/hub.js', '../print-studio/from-price.js', '../print-pay-worker.js', '../print-pay-core.js'])
    assert.doesNotMatch(readFileSync(new URL(f, import.meta.url), 'utf8'), /https:\/\/(?!renzehysxirjilvdxacv\.supabase\.co|js\.tosspayments\.com|ekodi\.kr)[a-z0-9.-]+\.(co\.kr|me|com|kr|it)/i, f);
  const mig = readFileSync(new URL('../supabase/migrations/20261209153000_print_private_vendor_pricing.sql', import.meta.url), 'utf8');
  assert.match(mig, /alter table public\.print_vendor_costs enable row level security/);
  assert.match(mig, /revoke all on table public\.print_vendor_costs from anon, authenticated/);
  assert.match(mig, /using \(public\.print_is_manager\(\)\) with check \(public\.print_is_manager\(\)\)/);
  assert.match(mig, /if public\.print_is_manager\(\) then\s+return jsonb_build_object\('sale', sale, 'cost'/);
  assert.match(mig, /return jsonb_build_object\('sale', sale\);/);
  assert.match(mig, /total := cost \/ \(1 - r\.card_fee_rate\);/);
  assert.match(mig, /greatest\(total \* r\.markup, total \+ r\.min_margin_krw\)/);
  assert.doesNotMatch(mig, /insert into public\.print_vendor_costs/i, 'vendor data is entered in the operating DB only');
});

test('EKODI browser may POST only the read-only price RPCs (no order or payment writes)', async () => {
  const w = await import('../scripts/ekodi-background-browser-worker.mjs');
  const SB = 'https://renzehysxirjilvdxacv.supabase.co';
  assert.equal(w.isAllowedPublicReadPost(SB + '/rest/v1/rpc/print_price_from'), true);
  assert.equal(w.isAllowedPublicReadPost(SB + '/rest/v1/rpc/print_price_quote'), true);
  assert.equal(w.isAllowedPublicReadPost(SB + '/rest/v1/print_requests'), false);
  assert.equal(w.isAllowedPublicReadPost('https://ekodi.kr/print/pay/api/orders'), false);
  const mig = readFileSync(new URL('../supabase/migrations/20261209153000_print_private_vendor_pricing.sql', import.meta.url), 'utf8');
  assert.match(mig, /function public\.print_price_quote[\s\S]*?returns jsonb language plpgsql stable security definer/);
  assert.match(mig, /function public\.print_price_from\(\) returns jsonb\nlanguage sql stable security definer/);
});

test('order form offers only the basic (lowest-price) spec per product, same as the server', async () => {
  const { BASIC } = await import('../print-pay-core.js');
  const src = hub.slice(hub.indexOf('const BASIC='), hub.indexOf('/* 2026-12-09 소유자 지시: 외주처·원가는 내부 정보.'));
  const HB = new Function(src + 'return BASIC;')();
  assert.deepEqual(HB, JSON.parse(JSON.stringify(BASIC)));
  assert.match(hub, /const paper=el\('label',\{\},'용지·재질',el\('input',\{value:B\.paper,readonly:true/);
  assert.match(hub, /const color=sel\('색상',\['컬러'\]\);/);
  assert.match(hub, /const finish=sel\('후가공',\[B\.finish\]\);/);
});

test('browser and server both price vendor items only through print_price_quote', () => {
  assert.match(hub, /\/rest\/v1\/rpc\/print_price_quote/);
  assert.match(readFileSync(new URL('../print-pay-worker.js', import.meta.url), 'utf8'), /\/rest\/v1\/rpc\/print_price_quote/);
  assert.match(readFileSync(new URL('../print-studio/from-price.js', import.meta.url), 'utf8'), /\/rest\/v1\/rpc\/print_price_from/);
  assert.match(hub, /if\(!c\|\|!c\.done\)return undefined;/);
});

test('checkout amount: server quote + design fee, VAT, courier shipping 3,000원 once up to 30,000원', async () => {
  assert.deepEqual(await checkoutAmount(prices, [card()], quote), { items: [{ id: R1, print: 6010, design: 0, subtotal: 6010 }], subtotal: 6010, vat: 600, goods: 6610, shipping: 3000, amount: 9610, version: prices.version });
  const two = await checkoutAmount(prices, [card(), card(R2, { service_mode: 'design_and_print' })], quote);
  assert.equal(two.subtotal, 6010 + 6010 + 30000); assert.equal(two.shipping, 0); assert.equal(two.amount, 46220);
  assert.equal((await checkoutAmount(prices, [card(R1, { fulfillment_mode: 'pickup' })], quote)).shipping, 0);
  assert.equal(await checkoutAmount(prices, [{ ...card(), quantity: 0 }], quote), null);
  assert.equal(await checkoutAmount(prices, [card()], async () => undefined), null, 'quote outage → no card payment');
  assert.equal(await checkoutAmount(prices, [card(R1, { design_snapshot: { sides: '단면', paper: '반누보 250g', color: '컬러' } })], quote), null, 'non-basic paper → 담당자 견적');
  assert.equal(await checkoutAmount(prices, [card(R1, { finish: '코팅' })], quote), null, 'non-basic finish → 담당자 견적');
  assert.equal(await checkoutAmount(prices, [card(R1, { product_key: 'banners', format_label: '5000×900 mm', quantity: 1, finish: '열재단', design_snapshot: { sides: '양면', paper: '현수막천' } })], quote), null, 'banner is 단면 only');
  assert.equal(await printSale(prices, { product_key: 'booklets', format_label: 'A4 3단 접지 리플릿 · 297×210 mm', quantity: 500, design_snapshot: { sides: '양면' } }, quote) > 0, true, 'non-vendor item uses public table');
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
    const u = String(url);
    if (!u.includes('/rpc/')) assert.equal(init.headers.authorization, `Bearer ${TOKEN}`);
    const ok = body => new Response(JSON.stringify(body), { status: 200 });
    if (u.endsWith('/auth/v1/user')) return user ? ok({ id: user, email: 'a@ekodi.kr' }) : new Response('{}', { status: 401 });
    if (u.includes('/rest/v1/print_service_operators')) return ok(ops);
    if (u.includes('/rest/v1/print_requests')) return ok(rows);
    if (u.includes('/rest/v1/rpc/print_price_quote')) { const b = JSON.parse(init.body); return ok(QUOTE[b.p_product]?.[`${b.p_qty}|${b.p_sides}`] ? { sale: QUOTE[b.p_product][`${b.p_qty}|${b.p_sides}`] } : null); }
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
  assert.equal(data.amount, 9610, 'browser-sent amount is ignored');
  assert.match(data.orderId, /^PRINT-\d{8}-[a-f0-9]{20}$/);
  assert.equal(data.clientKey, 'live_gck_abc123'); assert.ok(!JSON.stringify(data).includes('live_gsk'), 'secret key never leaves the server');
  assert.equal(data.successUrl, 'https://ekodi.kr/print/pay/success');
  assert.equal(db.orders.get(data.orderId).amount, 9610);
  assert.deepEqual(db.items.map(i => i.request_id), [R1]);
});

test('confirm: amount and Toss result must match the ledger; double payment refused', async () => {
  const db = fakeDb(), env = live(db);
  const data = await (await createOrder(env, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).json();
  let calls = 0;
  const toss = async (_env, profile, path, opts) => { calls++; assert.equal(profile, 'ekodi'); assert.equal(path, '/v1/payments/confirm'); assert.equal(opts.body.amount, 9610); return { orderId: data.orderId, totalAmount: 9610, status: 'DONE', method: '카드', approvedAt: '2026-12-09T03:00:00+09:00', receipt: { url: 'https://dashboard.tosspayments.com/receipt/x' } }; };
  assert.equal((await confirm(env, { paymentKey: 'pk_test_123456', orderId: data.orderId, amount: 100 }, { toss })).ok, false, 'tampered amount');
  assert.equal(calls, 0);
  const ok = await confirm(env, { paymentKey: 'pk_test_123456', orderId: data.orderId, amount: 9610 }, { toss });
  assert.equal(ok.ok, true); assert.equal(db.orders.get(data.orderId).status, 'paid');
  assert.equal((await confirm(env, { paymentKey: 'pk_other_99999', orderId: data.orderId, amount: 9610 }, { toss })).ok, false);
  assert.equal((await createOrder(env, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).status, 409, 'already paid request cannot be paid again');
  const mismatch = fakeDb(), env2 = live(mismatch);
  const d2 = await (await createOrder(env2, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).json();
  const bad = await confirm(env2, { paymentKey: 'pk_test_123456', orderId: d2.orderId, amount: 9610 }, { toss: async () => ({ orderId: d2.orderId, totalAmount: 1000, status: 'DONE' }) });
  assert.equal(bad.ok, false); assert.equal(mismatch.orders.get(d2.orderId).status, 'payment_pending');
});

test('status + manager progress: paid state visible to owner, progress writable only by print managers', async () => {
  const db = fakeDb(), env = live(db);
  const data = await (await createOrder(env, post('/print/pay/api/orders', { ids: [R1] }), { fetcher: supabase() })).json();
  await confirm(env, { paymentKey: 'pk_test_123456', orderId: data.orderId, amount: 9610 }, { toss: async () => ({ orderId: data.orderId, totalAmount: 9610, status: 'DONE', method: '카드' }) });
  const get = new Request(`https://ekodi.kr/print/pay/api/status?ids=${R1}`, { headers: { authorization: `Bearer ${TOKEN}` } });
  const st = await (await status(env, get, new URL(get.url), { fetcher: supabase() })).json();
  assert.equal(st.items[R1].amount, 9610); assert.equal(st.manager, false); assert.equal(st.payReady, true);
  assert.equal((await progress(env, post('/print/pay/api/admin/progress', { orderId: data.orderId, step: 'vendor', ref: 'W123' }), { fetcher: supabase() })).status, 403);
  const mgr = supabase({ ops: [{ role: 'manager', active: true }] });
  assert.equal((await progress(env, post('/print/pay/api/admin/progress', { orderId: data.orderId, step: 'shipped', ref: 'T1' }), { fetcher: mgr })).status, 409, 'vendor order first');
  assert.equal((await progress(env, post('/print/pay/api/admin/progress', { orderId: data.orderId, step: 'vendor', ref: '외주 W123' }), { fetcher: mgr })).status, 200);
  assert.equal(db.orders.get(data.orderId).vendor_ref, '외주 W123');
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
