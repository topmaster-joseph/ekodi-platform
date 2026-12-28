import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  renderStoreQrOrderPage, verifiedStoreOrderMenu, storeQrOrderCss, storeQrOrderScript, storeQrOrderQrScript,
  storeQrOrderBanner, tableLabel, STORE_QR_ORDER_REAL_PAYMENT_ENABLED, isStoreQrOrderSlug
} from '../store-qr-order.js';
import { pizzamaruStoreMenu } from '../restaurant-storefront.js';
import { verifiedBbqcgMenu } from '../bbqcg-order-portal.js';

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const row = (n, extra = {}) => ({ id: id(n), name: `메뉴${n}`, category: '피자 사이드', base_price: 3500, source_basis: 'operator_verified', verified_at: '2026-11-30T08:00:00Z', ...extra });
const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' };
const fetchWith = (menu) => async () => new Response(JSON.stringify({ store: { phone: '061-453-8295' }, menu }), { headers: { 'content-type': 'application/json' } });

test('payment stays disabled and only pizzamaru is enabled', () => {
  assert.equal(STORE_QR_ORDER_REAL_PAYMENT_ENABLED, false);
  assert.equal(isStoreQrOrderSlug('pizzamaru'), true);
  assert.equal(isStoreQrOrderSlug('bbqcg'), false);
  assert.equal(isStoreQrOrderSlug('__proto__'), false);
});

test('verifiedStoreOrderMenu rejects unverified, hidden, sold-out, bad ids and bad prices', () => {
  const menu = verifiedStoreOrderMenu({ menu: [
    row(1), row(1), row(2, { source_basis: 'pending' }), row(3, { verified_at: null }), row(4, { availability: 'sold_out' }),
    row(5, { availability: 'hidden' }), row(6, { base_price: 0 }), row(7, { base_price: '3500' }), row(8, { id: 'x' }), row(9)
  ] });
  assert.deepEqual(menu.map((m) => m.name), ['메뉴1', '메뉴9']);
});

test('order page lists every verified item, has no payment form and escapes content', async () => {
  const menu = [...Array.from({ length: 180 }, (_, i) => row(i + 1)), row(999, { name: '<img src=x onerror=alert(1)>' })];
  const res = await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order?table=7'), env, 'pizzamaru', fetchWith(menu));
  const html = await res.text();
  assert.equal(res.headers.get('x-ekodi-order-mode'), 'menu-sheet-no-payment');
  assert.match(res.headers.get('x-robots-tag'), /noindex/);
  assert.equal((html.match(/class="qo-item"/g) || []).length, 181);
  assert.match(html, /테이블 7/);
  assert.match(html, /href="tel:0614538295"/);
  assert.doesNotMatch(html, /<img src=x/);
  assert.doesNotMatch(html, /<form|method="post"|style="/i);
  assert.doesNotMatch(html, /<script>(?!<\/script>)/);
});

test('order page rejects writes and unknown stores', async () => {
  assert.equal((await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order', { method: 'POST' }), env, 'pizzamaru', fetchWith([]))).status, 405);
  assert.equal((await renderStoreQrOrderPage(new Request('https://ekodi.kr/x/order'), env, 'x', fetchWith([]))).status, 404);
});

test('table label is sanitized', () => {
  assert.equal(tableLabel('https://ekodi.kr/pizzamaru/order?table=<b>12</b>'), 'b12b');
  assert.equal(tableLabel('https://ekodi.kr/pizzamaru/order'), '');
});

test('assets are served with safe headers; the client only talks to the table-order functions', async () => {
  for (const res of [storeQrOrderCss(), storeQrOrderScript(), storeQrOrderQrScript()]) assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  const js = await storeQrOrderScript().text();
  // STORE-TABLE-ORDERS-001 (owner, 2026-12-28): sending an order to the open store board is allowed, payment is not.
  // STORE-ORDER-PUSH-001: the only other call asks the server to ring the store's phones.
  assert.equal((js.match(/fetch\(/g) || []).length, 2);
  assert.match(js, /fetch\('\/api\/store-orders\/notify'/);
  for (const [, name] of js.matchAll(/rpc\('([a-z_]+)'/g)) assert.match(name, /^store_table_order_(open|send|mine)$/);
  assert.doesNotMatch(js, /XMLHttpRequest|sendBeacon|checkout|paymentKey|tosspayments/i);
});

test('pizzamaru storefront store menu links to QR ordering', () => {
  const html = pizzamaruStoreMenu([{ name: '마떡', category: '피자 사이드', base_price: 6500, availability: 'available' }]);
  assert.match(html, /data-store-order-qr="\/pizzamaru\/order"/);
  assert.match(html, /href="\/pizzamaru\/order"/);
  assert.equal(storeQrOrderBanner('bbqcg'), '');
});

test('space worker routes /pizzamaru/order and order assets', () => {
  const src = readFileSync(new URL('../space-worker.js', import.meta.url), 'utf8');
  assert.match(src, /\/_ekodi\/space\/store-order\.css/);
  assert.match(src, /\/_ekodi\/space\/store-order-qr\.js/);
  assert.match(src, /renderStoreQrOrderPage\(request,env,qrSlug\)/);
});

test('BBQ QR order no longer truncates the verified catalog at 60 items', () => {
  const menu = Array.from({ length: 70 }, (_, i) => ({ ...row(i + 1), availability: 'available' }));
  assert.equal(verifiedBbqcgMenu({ menu }).length, 70);
});

test('order page renders category tabs and a deposit section without inventing an account', async () => {
  const { storeDepositAccount } = await import('../store-qr-order.js');
  const menu = [row(1, { category: '음료' }), row(2, { category: '피자 사이드' })];
  const html = await (await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order'), env, 'pizzamaru', fetchWith(menu))).text();
  assert.match(html, /role="tablist"/);
  assert.equal((html.match(/role="tabpanel"/g) || []).length, 2);
  assert.match(html, /class="qo-deposit"/);
  assert.match(html, /신한은행/);
  assert.match(html, /110-248-100718/);
  assert.match(html, /박은희/);
  assert.deepEqual({ ...storeDepositAccount('pizzamaru', {}) }, { bank: '신한은행', number: '110-248-100718', holder: '박은희' });
  assert.deepEqual({ ...storeDepositAccount('pizzamaru', { STORE_DEPOSIT_PIZZAMARU: '농협|abc|홍길동' }) }, { bank: '신한은행', number: '110-248-100718', holder: '박은희' });
  assert.equal(storeDepositAccount('jadam', {}), null);
  const ok = storeDepositAccount('pizzamaru', { STORE_DEPOSIT_PIZZAMARU: '농협|301-1234-5678-91|홍길동' });
  assert.deepEqual({ ...ok }, { bank: '농협', number: '301-1234-5678-91', holder: '홍길동' });
  const withAccount = await (await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order'), { ...env, STORE_DEPOSIT_PIZZAMARU: '농협|301-1234-5678-91|홍길동' }, 'pizzamaru', fetchWith(menu))).text();
  assert.match(withAccount, /301-1234-5678-91/);
  assert.match(withAccount, /id="qo-copy-account"/);
});

test('release manifest storefront CSS marker matches the version the page emits (prevents gate rollback)', () => {
  const manifest = readFileSync(new URL('../deploy/manifests/space.worker.json', import.meta.url), 'utf8');
  const source = readFileSync(new URL('../restaurant-storefront.js', import.meta.url), 'utf8');
  const version = source.match(/slug==='yogurt'\?'([^']+)':'([^']+)'/);
  assert.ok(version, 'storefront css version expression not found');
  assert.ok(manifest.includes(`/_ekodi/space/storefront.css?v=${version[2]}`), `manifest must expect pizzamaru css v=${version[2]}`);
  assert.ok(manifest.includes('"url": "https://ekodi.kr/pizzamaru/order"'));
});

test('BBQ QR order page shows the owner-confirmed deposit account at the bottom', async () => {
  const { renderBbqcgOrderPortal, bbqcgOrderClientScript } = await import('../bbqcg-order-portal.js');
  const html = await (await renderBbqcgOrderPortal(new Request('https://ekodi.kr/bbqcg/order'), env, fetchWith([]))).text();
  assert.match(html, /class="order-deposit"/);
  assert.match(html, /신한은행/);
  assert.match(html, /110-248-100718/);
  assert.match(html, /박은희/);
  assert.ok(html.indexOf('order-deposit') > html.indexOf('qo-summary'));
  assert.match(await bbqcgOrderClientScript().text(), /bbqcgCopyAccount/);
});

test('every /_ekodi/space/ asset referenced by store order pages is allowlisted by the platform router', () => {
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  const allow = router.match(/const WORKSPACE_ASSETS=new Set\(\[([^\]]*)\]\)/)[1];
  const sources = ['../store-qr-order.js', '../restaurant-storefront.js'].map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  // restaurant-storefront.css is only the search string that the page rewrites to storefront.css.
  const used = new Set([...sources.matchAll(/\/_ekodi\/space\/([a-z0-9.-]+\.(?:css|js))/g)].map((m) => m[1]).filter((name) => name !== 'restaurant-storefront.css'));
  assert.ok(used.size >= 3);
  for (const asset of used) assert.ok(allow.includes(`'${asset}'`), `router must allow /_ekodi/space/${asset}`);
});

test('space worker serves every router-allowlisted workspace asset at the root path the router forwards to', () => {
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  const space = readFileSync(new URL('../space-worker.js', import.meta.url), 'utf8');
  assert.match(router, /env\.SPACE\.fetch\(workspaceUpstreamRequest\(request,`\/\$\{asset\}`\)\)/, 'router forwards /_ekodi/space/<asset> to SPACE as /<asset>');
  for (const asset of ['store-order.css', 'store-order.js', 'store-order-qr.js', 'storefront.css']) {
    assert.ok(space.includes(`url.pathname==='/${asset}'`), `space-worker must handle /${asset}`);
  }
});

test('order page opts out of forced dark mode with its own readable dark theme', async () => {
  const html = await (await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order'), env, 'pizzamaru', fetchWith([row(1)]))).text();
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  assert.match(html, /<html lang="ko" data-store-order="pizzamaru">/);
  const css = await storeQrOrderCss().text();
  assert.match(css, /@media\(prefers-color-scheme:dark\)\{html\[data-store-order\]/);
  for (const sel of ['.qo-item h3', '.qo-deposit dd', '.qo-summary', '.qo-qty output']) assert.ok(css.includes(`html[data-store-order] ${sel}`), `dark colour for ${sel}`);
  assert.match(css, /\.qo-item h3\{[^}]*color:#1c2421/);
});

test('responsive layout: wrapped tabs, order summary after the menu, mobile bar, desktop side column', async () => {
  const html = await (await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order'), env, 'pizzamaru', fetchWith([row(1), row(2, { category: '음료' })]))).text();
  const layout = html.indexOf('class="qo-layout"'), tabs = html.indexOf('role="tablist"'), summary = html.indexOf('id="qo-summary"'), deposit = html.indexOf('class="qo-deposit"');
  assert.ok(layout < tabs && tabs < summary && summary < deposit, 'tabs → menu → order summary → deposit');
  assert.match(html, /class="qo-bar" href="#qo-summary"/);
  const css = await storeQrOrderCss().text();
  assert.match(css, /\.qo-nav\{display:flex;flex-wrap:wrap/);
  assert.doesNotMatch(css, /\.qo-nav\{[^}]*overflow-x:auto/);
  assert.match(css, /@media\(min-width:900px\)\{\.qo-layout\{display:grid;grid-template-columns:minmax\(0,1fr\) 340px/);
  assert.match(css, /@media\(min-width:900px\)\{[^@]*\.qo-bar\{display:none\}/);
});

test('release manifest markers for order pages and assets exist in what the code serves (prevents gate rollback)', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../deploy/manifests/space.worker.json', import.meta.url), 'utf8'));
  const checks = [];
  (function walk(o) { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (typeof o.url === 'string' && Array.isArray(o.expect)) checks.push(o); Object.values(o).forEach(walk); } })(manifest);
  const served = {
    '/_ekodi/space/store-order.css': await storeQrOrderCss().text(),
    '/_ekodi/space/store-order.js': await storeQrOrderScript().text(),
    '/pizzamaru/order': await (await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order'), env, 'pizzamaru', fetchWith([row(1)]))).text()
  };
  let seen = 0;
  for (const check of checks) {
    const path = new URL(check.url).pathname;
    if (!(path in served)) continue;
    seen += 1;
    for (const marker of check.expect) assert.ok(served[path].includes(marker), `${path} must contain manifest marker ${marker}`);
  }
  assert.equal(seen, 3);
});

test('order page ends with the store\'s own footer instead of the generic platform one', async () => {
  const html = await (await renderStoreQrOrderPage(new Request('https://ekodi.kr/pizzamaru/order'), env, 'pizzamaru', fetchWith([row(1)]))).text();
  const footer = html.match(/<footer class="qo-foot" data-ekodi-service-footer="true">[\s\S]*?<\/footer>/)?.[0] || '';
  assert.match(footer, /피자마루 목포대점/);
  assert.match(footer, /href="tel:0614538295"/);
  assert.match(footer, /승달산길 37-1/);
  assert.match(footer, /ekodi\.kr\/privacy/);
  assert.match(footer, /ekodi\.kr\/terms/);
  assert.ok(html.indexOf('</main>') < html.indexOf('<footer') && html.indexOf('</footer>') < html.indexOf('class="qo-bar"'));
  assert.match(await storeQrOrderCss().text(), /\.qo-foot\{/);
});

test('order sheet lets a guest change tables and never claims an unverified payment', async () => {
  const { renderStoreOrderSummary, storeOrderClientJs, STORE_TABLE_COUNT } = await import('../store-qr-order.js');
  assert.equal(STORE_TABLE_COUNT, 12);
  const html = renderStoreOrderSummary({ storeName: '매장', table: '3' });
  assert.equal((html.match(/<option /g) || []).length, 13);
  assert.match(html, /<option value="3" selected>테이블 3/);
  assert.match(html, /<strong>결제확인<\/strong><span>매장 직원 확인 전<\/span>/);
  assert.match(renderStoreOrderSummary({ storeName: '매장', table: 'A3' }), /<option value="A3" selected>/);
  assert.match(storeOrderClientJs, /\[결제확인\] 매장 직원 확인 전/);
  assert.match(storeOrderClientJs, /자리 이동/);
  assert.match(storeOrderClientJs, /searchParams\.set\('table',table\)[\s\S]{0,120}history\.replaceState/, 'a hand-picked table survives a reload');
  assert.doesNotMatch(storeOrderClientJs, /결제 ?완료|sendBeacon/);
});
