import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMenuImageResolver, renderStorePhotoMenu, storePhotoMenuCss, menuKey } from '../store-photo-menu.js';
import { groupStoreMenu } from '../store-menu-groups.js';
import { BBQ_OFFICIAL_IMAGES, BBQ_HERO_IMAGE } from '../bbq-catalog-images.js';
import { PIZZAMARU_CATALOG_SNAPSHOT } from '../pizzamaru-catalog-snapshot.js';
import { renderBbqCheonggyePage, bbqCheonggyeCss } from '../bbq-cheonggye-site.js';
import { pizzamaruStoreMenu, restaurantStorefrontCss } from '../restaurant-storefront.js';

const bbq = createMenuImageResolver(BBQ_OFFICIAL_IMAGES, { prefixes: ['BBQ'] });
const pm = createMenuImageResolver(PIZZAMARU_CATALOG_SNAPSHOT, { prefixes: ['R', '점보', '몬스터', '골드', '바이트', '원형 1인', '원형', '1인'] });

test('BBQ official images are https brand-CDN URLs, encoded, never stock photos', () => {
  assert.ok(BBQ_OFFICIAL_IMAGES.length >= 60);
  for (const row of BBQ_OFFICIAL_IMAGES) {
    assert.match(row.image_url, /^https:\/\/img\.bbq\.co\.kr:449\/uploads\/bbq_d\/thumbnail\/[^\s]+$/);
    assert.doesNotMatch(row.image_url, /[가-힣 ]/);
  }
  assert.match(BBQ_HERO_IMAGE, /^https:\/\/img\.bbq\.co\.kr:449\//);
});

test('BBQ store menu names resolve to the matching HQ photo, unrelated items get none', () => {
  assert.ok(bbq({ name: '황금올리브치킨' }));
  assert.equal(bbq({ name: '황양반(황금올리브+양념 반반)' }), bbq({ name: '황양반' }));
  assert.ok(bbq({ name: 'BBQ 모둠볼(10개)' }));
  assert.ok(bbq({ name: '롱김말이(3개)' }));
  assert.ok(bbq({ name: 'BBQ 소떡(땡쇼크맛)' }));
  assert.equal(bbq({ name: '뿜치킹 감자튀김' }), '', 'no prefix guessing onto a different product');
  assert.equal(bbq({ name: '생맥주 500cc' }), '');
  assert.equal(bbq({ name: '치킨무' }), '');
  assert.equal(bbq({ name: 'x', image_url: 'https://cdn.example/x.png' }), 'https://cdn.example/x.png');
  assert.equal(bbq({ name: '황금올리브치킨', image_url: 'http://insecure/x.png' }), bbq({ name: '황금올리브치킨' }));
});

test('Pizzamaru size/edition prefixes map onto the HQ product photo', () => {
  const base = pm({ name: '페퍼로니 피자' });
  assert.match(base, /^https:\/\/www\.pizzamaru\.co\.kr\//);
  assert.equal(pm({ name: 'R 페퍼로니 피자' }), base);
  assert.ok(pm({ name: '몬스터 투움바 피자' }));
  assert.ok(pm({ name: '1인 불닭치킨 피자' }));
  assert.ok(pm({ name: '투탑박스② 페퍼로니 R + 불고기 R' }));
  assert.equal(pm({ name: '콜라 500ml' }), '');
  assert.equal(menuKey('황금올리브치킨™'), '황금올리브치킨');
});

test('photo menu renders image · name · price rows, escapes input, hides hidden rows', () => {
  const groups = groupStoreMenu([
    { name: '황금올리브치킨', category: '치킨', base_price: 23000, availability: 'available' },
    { name: '숨긴메뉴', category: '치킨', base_price: 1, availability: 'hidden' },
    { name: '<img src=x onerror=1>', category: '음료', base_price: 1000, availability: 'available' }
  ]);
  const html = renderStorePhotoMenu(groups, { idPrefix: 't', imageFor: bbq, brand: 'BBQ', monogram: 'BBQ' });
  assert.match(html, /class="pm-row"><span class="pm-thumb"><img src="https:\/\/img\.bbq\.co\.kr:449/);
  assert.match(html, /<b>황금올리브치킨<\/b>/);
  assert.match(html, /<strong class="pm-price">23,000원<\/strong>/);
  assert.match(html, /pm-thumb-mono/);
  assert.match(html, /&lt;img src=x onerror=1&gt;/);
  assert.doesNotMatch(html, /숨긴메뉴/);
  assert.match(html, /href="#t-0"/);
  assert.equal(renderStorePhotoMenu([]), '');
});

test('both store pages use the photo list and ship its CSS same-origin', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ store: {}, menu: [{ name: '황금올리브치킨', category: '치킨 · 후라이드', base_price: 23000, availability: 'available' }] }));
  const html = await (await renderBbqCheonggyePage(new Request('https://ekodi.kr/bbqcg'), { SUPABASE_URL: 'https://e.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' }, {}, fetchImpl)).text();
  assert.match(html, /id="store-menu"/);
  assert.match(html, /data-photo-menu="BBQ"/);
  assert.match(html, /href="#store-menu">메뉴·가격 보기/);
  assert.ok((await bbqCheonggyeCss().text()).includes('.pm-row'));
  const pizza = pizzamaruStoreMenu([{ name: 'R 페퍼로니 피자', category: '레귤러 클래식(R·6조각)', base_price: 7900, availability: 'available' }]);
  assert.match(pizza, /data-photo-menu="피자마루"/);
  assert.match(pizza, /src="https:\/\/www\.pizzamaru\.co\.kr\/d_fileinfo\/img\//);
  assert.match(pizza, /7,900원/);
  const css = await restaurantStorefrontCss().text();
  assert.ok(css.includes('.pm-row') && css.includes('html[data-store-page="pizzamaru"] .rs-pm-store'));
});

test('owner hide switch: RPC is owner/admin-scoped, audited, and never publishes drafts', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261211200000_store_menu_homepage_visibility.sql', import.meta.url), 'utf8');
  assert.match(sql, /can_manage_store_user_site\(v_store_id\)/);
  assert.match(sql, /p_visible and v_item\.source_basis='pending'/);
  assert.match(sql, /store_menu_visibility_events/);
  assert.match(sql, /revoke all on function public\.store_menu_set_homepage_visibility\(text,uuid\[\],boolean\) from public, anon/);
  assert.doesNotMatch(sql, /drop\s+(table|function)|delete\s+from|truncate|base_price\s*=/i);
  const admin = readFileSync(new URL('../store-admin-engine.js', import.meta.url), 'utf8');
  assert.match(admin, /rpc\('store_menu_set_homepage_visibility'/);
  assert.match(admin, /홈페이지 메뉴 표시 관리/);
  assert.match(admin, /bindHomepageMenuVisibility\(\);/);
});
