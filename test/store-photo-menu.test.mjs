import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMenuImageResolver, renderStorePhotoMenu, storePhotoMenuCss, menuKey, menuIconKind } from '../store-photo-menu.js';
import { groupStoreMenu } from '../store-menu-groups.js';
import { PIZZAMARU_CATALOG_SNAPSHOT } from '../pizzamaru-catalog-snapshot.js';
import { renderBbqCheonggyePage, bbqCheonggyeCss } from '../bbq-cheonggye-site.js';
import { pizzamaruStoreMenu, restaurantStorefrontCss } from '../restaurant-storefront.js';

const bbq = createMenuImageResolver([{ name: '황금올리브치킨', image_url: 'https://cdn.example/olive.png' }, { name: '황양반', image_url: 'https://cdn.example/hy.png' }, { name: 'BBQ 모둠볼 10개', image_url: 'https://cdn.example/b10.png' }], { prefixes: ['BBQ'] });
const pm = createMenuImageResolver(PIZZAMARU_CATALOG_SNAPSHOT, { prefixes: ['R', '점보', '몬스터', '골드', '바이트', '원형 1인', '원형', '1인'] });

test('menu names resolve to the matching catalog photo, unrelated items get none', () => {
  assert.ok(bbq({ name: '황금올리브치킨' }));
  assert.equal(bbq({ name: '황양반(황금올리브+양념 반반)' }), bbq({ name: '황양반' }));
  assert.ok(bbq({ name: 'BBQ 모둠볼(10개)' }));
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

test('category buttons are all visible, one panel at a time, one-line rows', () => {
  const groups = groupStoreMenu([
    { name: '황금올리브치킨', category: '치킨', base_price: 23000, availability: 'available', description: '설명은 한 줄 목록에서 생략' },
    { name: '숨긴메뉴', category: '치킨', base_price: 1, availability: 'hidden' },
    { name: '<img src=x onerror=1>', category: '음료', base_price: 1000, availability: 'available' }
  ]);
  const html = renderStorePhotoMenu(groups, { idPrefix: 't', imageFor: bbq, brand: 'BBQ', monogram: 'BBQ' });
  assert.equal((html.match(/<input class="pm-r[ "]/g) || []).length, 3, 'one radio per category + 전체 보기');
  assert.match(html, /id="t-r0" checked/);
  assert.match(html, /<label for="t-r0">/);
  assert.match(html, /<label for="t-rall" class="pm-tab-all">전체 보기<small>2<\/small>/);
  assert.match(html, /<li class="pm-row" title="황금올리브치킨"><span class="pm-thumb"><img src="https:\/\/cdn\.example\/olive\.png"[^>]*><\/span><b class="pm-name">황금올리브치킨<\/b><strong class="pm-price">23,000원<\/strong><\/li>/);
  assert.doesNotMatch(html, /설명은 한 줄 목록에서 생략/);
  assert.match(html, /pm-thumb-mono/);
  assert.match(html, /&lt;img src=x onerror=1&gt;/);
  assert.doesNotMatch(html, /숨긴메뉴|<script/);
  assert.match(storePhotoMenuCss, /\.pm-group\{display:none/);
  assert.match(storePhotoMenuCss, /\.pm-r:nth-of-type\(1\):checked~\.pm-panels>\.pm-group:nth-of-type\(1\)\{display:block\}/);
  assert.match(storePhotoMenuCss, /\.pm-r-all:checked~\.pm-panels>\.pm-group\{display:block\}/);
  assert.match(storePhotoMenuCss, /\.pm-name\{[^}]*white-space:nowrap/);
  assert.equal(renderStorePhotoMenu([]), '');
});

test('both store pages show the full store menu in place of representative cards', async () => {
  const fetchImpl = async () => new Response(JSON.stringify({ store: {}, menu: [{ name: '황금올리브치킨', category: '치킨 · 후라이드', base_price: 23000, availability: 'available', image_url: 'https://img.bbq.co.kr:449/x.png' }] }));
  const html = await (await renderBbqCheonggyePage(new Request('https://ekodi.kr/bbqcg'), { SUPABASE_URL: 'https://e.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' }, {}, fetchImpl)).text();
  assert.match(html, /<div class="menu-content"><div class="verified-menu" id="store-menu">/);
  assert.match(html, /data-photo-menu="BBQ"/);
  assert.doesNotMatch(html, /img\.bbq\.co\.kr/, 'unreachable BBQ CDN is never rendered');
  assert.ok((await bbqCheonggyeCss().text()).includes('.pm-row'));
  const pizza = pizzamaruStoreMenu([{ name: 'R 페퍼로니 피자', category: '레귤러 클래식(R·6조각)', base_price: 7900, availability: 'available' }]);
  assert.match(pizza, /data-photo-menu="피자마루"/);
  assert.match(pizza, /src="https:\/\/www\.pizzamaru\.co\.kr\/d_fileinfo\/img\//);
  assert.match(pizza, /7,900원/);
  const css = await restaurantStorefrontCss().text();
  assert.ok(css.includes('.pm-row') && css.includes('html[data-store-page="pizzamaru"] .rs-order-only'));
  const source = readFileSync(new URL('../restaurant-storefront.js', import.meta.url), 'utf8');
  // The platform's mobile 'progressive home' folds every section after the first behind 더보기;
  // a store menu page must show its menu immediately, so the store opts out.
  assert.match(source, /data-ekodi-progressive-home="off"/);
  assert.match(source, /<span id="menu" class="rs-anchor"><\/span>\$\{storeMenuHtml\}<div class="rs-showcase rs-order-only">/);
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

test('icon tiles follow the category label first', () => {
  assert.equal(menuIconKind({ name: '황올반+BBQ양념반' }, '치킨 · 양념/반반/시즈닝'), 'chicken');
  assert.equal(menuIconKind({ name: '순살 변경' }, '치킨 부위 변경'), 'option');
  assert.equal(menuIconKind({ name: '뿜치킹 감자튀김' }, '사이드'), 'side');
  assert.equal(menuIconKind({ name: '치킨무' }, '소스·기타'), 'sauce');
  assert.equal(menuIconKind({ name: '생맥주 500cc' }, '주류'), 'beer');
  assert.equal(menuIconKind({ name: '콜라 1.25L' }, '음료'), 'drink');
  assert.equal(menuIconKind({ name: '치즈 크러스트' }, '피자 사이드'), 'side');
});

test('BBQ store menu uses HQ photos served same-origin', async () => {
  const { BBQ_STORE_MENU_PHOTOS, bbqMenuPhoto } = await import('../bbq-menu-photos.js');
  const { existsSync } = await import('node:fs');
  const ids = Object.values(BBQ_STORE_MENU_PHOTOS);
  assert.ok(ids.length >= 40);
  for (const id of new Set(ids)) assert.ok(existsSync(new URL(`../space/store-menu/bbqcg/${id}.webp`, import.meta.url)), id);
  assert.equal(bbqMenuPhoto({ name: '황금올리브치킨' }), '/bbqcg/assets/menu/3003.webp');
  assert.equal(bbqMenuPhoto({ name: '순살 변경' }), '');
  const fetchImpl = async () => new Response(JSON.stringify({ store: {}, menu: [{ name: '황금올리브치킨', category: '치킨 · 후라이드', base_price: 23000, availability: 'available' }] }));
  const html = await (await renderBbqCheonggyePage(new Request('https://ekodi.kr/bbqcg'), { SUPABASE_URL: 'https://e.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' }, {}, fetchImpl)).text();
  assert.match(html, /<img src="\/bbqcg\/assets\/menu\/3003\.webp"/);
  const worker = readFileSync(new URL('../space-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /BBQCG_MENU_PHOTO=\/\^\\\/bbqcg\\\/assets\\\/menu\\\/\\d\{2,8\}\\\.webp\$\//);
  assert.match(worker, /'x-ekodi-route':'bbqcg-menu-photo'/);
});

test('피자마루 page keeps every release-gate body marker from the space manifest', () => {
  const manifest = JSON.parse(readFileSync(new URL('../deploy/manifests/space.worker.json', import.meta.url), 'utf8'));
  const text = JSON.stringify(manifest);
  assert.match(text, /공식 소셜채널/);
  const source = readFileSync(new URL('../restaurant-storefront.js', import.meta.url), 'utf8');
  assert.match(source, /<h2>피자마루 공식 소셜채널<\/h2>/, 'release gate expects this phrase on /pizzamaru');
});

test('pizzamaru first screen mirrors BBQ: menu left, order guide (phone, QR, delivery) right', () => {
  const html = pizzamaruStoreMenu([{ name: 'R 페퍼로니 피자', category: '레귤러 클래식(R·6조각)', base_price: 7900, availability: 'available' }]);
  assert.match(html, /^<div class="rs-pm-layout"><div id="store-menu"/);
  const side = html.slice(html.indexOf('<aside class="rs-pm-side"'));
  assert.match(side, /간편 주문하기/);
  assert.match(side, /class="rs-pm-call" href="tel:0614538295"/);
  assert.match(side, /data-store-order-qr="\/pizzamaru\/order"/);
  assert.match(side, /<!--pm-delivery--><\/aside>/);
  assert.ok(html.indexOf('data-store-order-qr') > html.indexOf('</div><aside'), 'QR sits in the right-hand guide, not above the menu');
  const source = readFileSync(new URL('../restaurant-storefront.js', import.meta.url), 'utf8');
  assert.match(source, /<div id="order" class="rs-pm-delivery">\$\{delivery\[1\]\}<\/div>/);
});

test('피자마루 opens on the 인기추천 tab without double counting its rows', async () => {
  const row = (name, category, base_price, availability = 'available') => ({ name, category, base_price, availability });
  const html = pizzamaruStoreMenu([row('R 페퍼로니 피자', '레귤러 클래식(R·6조각)', 7900), row('페퍼로니 피자', '클래식(L)', 10900), row('콤비네이션 피자', '클래식(L)', 12900), row('불고기 피자', '클래식(L)', 13900, 'sold_out')]);
  assert.match(html, /id="pm-store-menu-r0" checked/);
  assert.match(html, /<label for="pm-store-menu-r0" class="pm-tab-featured">인기추천<small>2<\/small>/);
  const featured = html.match(/<section class="pm-group pm-featured"[\s\S]*?<\/section>/)[0];
  assert.ok(featured.indexOf('콤비네이션 피자') < featured.indexOf('페퍼로니 피자'), 'curated order, not price order');
  assert.match(featured, /12,900원/);
  assert.doesNotMatch(featured, /불고기/, 'sold-out rows are never recommended');
  assert.match(html, /목포대점 판매 메뉴 <small>3개<\/small>/);
  assert.match(html, /전체 보기<small>3<\/small>/);
  assert.match(storePhotoMenuCss, /\.pm-r-all:checked~\.pm-panels>\.pm-featured\{display:none\}/);
  assert.doesNotMatch(pizzamaruStoreMenu([row('콜라 500ml', '음료', 1500)]), /인기추천/, 'no empty tab');
  const css = await restaurantStorefrontCss().text();
  assert.match(css, /\/\*pm-compact-hero-v1\*\//);
});

test('추천 · 인기 tab opens first, uses only rows the store sells, and never double counts', async () => {
  const menu = [
    { name: '뿜치킹', category: '치킨 · 양념/반반/시즈닝', base_price: 24000, availability: 'available' },
    { name: '황금올리브치킨', category: '치킨 · 후라이드', base_price: 23000, availability: 'available' },
    { name: '자메이카 통다리', category: '치킨 · 구이', base_price: 24500, availability: 'hidden' }
  ];
  const render = async (rows) => (await renderBbqCheonggyePage(new Request('https://ekodi.kr/bbqcg'), { SUPABASE_URL: 'https://e.supabase.co', SUPABASE_PUBLISHABLE_KEY: 'k' }, {}, async () => new Response(JSON.stringify({ store: {}, menu: rows })))).text();
  const html = await render(menu);
  assert.match(html, /id="bbq-menu-r0" checked/);
  assert.match(html, /<label for="bbq-menu-r0" class="pm-tab-featured">추천 · 인기<small>2<\/small>/);
  const pick = html.match(/<section class="pm-group pm-featured"[\s\S]*?<\/section>/)[0];
  assert.ok(pick.indexOf('황금올리브치킨') < pick.indexOf('뿜치킹'));
  assert.doesNotMatch(html, /자메이카 통다리/);
  assert.match(html, /전체 보기<small>2<\/small>/);
  assert.match(html, /우리 매장 판매 메뉴 <small>2개<\/small>/);
  const plain = await render([{ name: '치킨무', category: '소스·기타', base_price: 1000, availability: 'available' }]);
  assert.doesNotMatch(plain, /추천 · 인기/, 'no empty tab when nothing matches');
});
