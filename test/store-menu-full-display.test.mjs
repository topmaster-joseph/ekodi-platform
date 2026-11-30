import test from 'node:test';
import assert from 'node:assert/strict';
import { groupStoreMenu, renderStoreMenuGroups, storeMenuGroupsCss } from '../store-menu-groups.js';
import { renderBbqCheonggyePage, bbqCheonggyeCss } from '../bbq-cheonggye-site.js';
import { pizzamaruStoreMenu, restaurantStorefrontCss } from '../restaurant-storefront.js';

const bbqRows = [
  ...Array.from({ length: 20 }, (_, i) => ({ name: `사이드${i}`, category: '사이드', base_price: 3000 + i, availability: 'available' })),
  { name: '황금올리브치킨', category: '치킨 · 후라이드', base_price: 23000, availability: 'available' },
  { name: '땡쇼크', category: '치킨 · 양념/반반/시즈닝', base_price: 25000, availability: 'available' },
  { name: '숨김', category: '사이드', base_price: 1, availability: 'hidden' },
  { name: '품절', category: '사이드', base_price: 1, availability: 'sold_out' },
  { name: '<script>x</script>', category: '음료', base_price: 1500, availability: 'available' }
];

test('groupStoreMenu keeps every visible item, orders categories, drops hidden/sold-out', () => {
  const groups = groupStoreMenu(bbqRows, { order: ['치킨 · 후라이드', '치킨 · 양념', '사이드', '음료'] });
  assert.deepEqual(groups.map((g) => g.label), ['치킨 · 후라이드', '치킨 · 양념/반반/시즈닝', '사이드', '음료']);
  assert.equal(groups.reduce((n, g) => n + g.items.length, 0), 23);
  assert.ok(!groups.flatMap((g) => g.items).some((i) => i.name === '숨김' || i.name === '품절'));
});

test('renderStoreMenuGroups escapes names and formats prices', () => {
  const html = renderStoreMenuGroups(groupStoreMenu(bbqRows));
  assert.doesNotMatch(html, /<script>x/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /23,000원/);
});

test('BBQ page shows the full menu (no 12-item cap) with chicken first', async () => {
  const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' };
  const fetchImpl = async () => new Response(JSON.stringify({ store: {}, menu: bbqRows }), { headers: { 'content-type': 'application/json' } });
  const res = await renderBbqCheonggyePage(new Request('https://ekodi.kr/bbqcg'), env, {}, fetchImpl);
  const html = await res.text();
  assert.match(html, /우리 매장 판매 메뉴 <small>23개<\/small>/);
  assert.match(html, /사이드19/);
  assert.ok(html.indexOf('황금올리브치킨') < html.indexOf('사이드0'));
  assert.doesNotMatch(html, /<style>/);
});

test('menu styles are delivered through same-origin stylesheets (CSP style-src self)', async () => {
  assert.ok((await bbqCheonggyeCss().text()).includes('.sm-group'));
  assert.ok((await restaurantStorefrontCss().text()).includes('.sm-group'));
  assert.ok(storeMenuGroupsCss.length > 100);
});

test('pizzamaru store menu merges legacy 클래식 into 클래식(L) and orders regular first', () => {
  const html = pizzamaruStoreMenu([
    { name: '이탈리안 치즈 피자', category: '클래식', base_price: 9900, availability: 'available' },
    { name: '페퍼로니 피자', category: '클래식(L)', base_price: 10900, availability: 'available' },
    { name: 'R 이탈리안 치즈 피자', category: '레귤러 클래식(R·6조각)', base_price: 7000, availability: 'available' }
  ]);
  assert.match(html, /목포대점 판매 메뉴 <small>3개<\/small>/);
  assert.match(html, /클래식\(L\) <small>2개<\/small>/);
  assert.ok(html.indexOf('레귤러 클래식') < html.indexOf('클래식(L)'));
  assert.equal(pizzamaruStoreMenu([]), '');
});
