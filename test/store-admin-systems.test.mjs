import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  isStoreAdminPathShape,
  resolveStoreAdminRoute,
  storeAdminPage,
  storeAdminCss,
  storeAdminScript,
  storeAdminCanAccess,
  storeAdminSectionsForRole,
} from '../store-admin-engine.js';

const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
const engine=readFileSync(new URL('../store-admin-engine.js',import.meta.url),'utf8');
const canonicalMenu=readFileSync(new URL('../supabase/migrations/20260906001000_store_operating_spaces.sql',import.meta.url),'utf8');
const snapshotMigration=readFileSync(new URL('../supabase/migrations/20260906004000_store_admin_snapshot.sql',import.meta.url),'utf8');
const routingMigration=readFileSync(new URL('../supabase/migrations/20260906006000_store_admin_routing.sql',import.meta.url),'utf8');
const connectors=readFileSync(new URL('../marketing-order-connectors.js',import.meta.url),'utf8');
const spaceApp=readFileSync(new URL('../space/app.js',import.meta.url),'utf8');
const manifest=JSON.parse(readFileSync(new URL('../deploy/manifests/shared-site.worker.json',import.meta.url),'utf8'));

const stores=[
  {slug:'jadam',brand:'자담치킨 목포대점',id:'4b1e5933-b9ae-4cb9-9d31-dcbb0a5b25aa'},
  {slug:'pizzamaru',brand:'피자마루 목포대점',id:'6b1b6ae0-8641-4ee1-8e6a-7cb6019fab27'},
  {slug:'yogurt',brand:'요거트퍼플 목포대점',id:'43ef7c9c-5932-46b9-b31e-4ab4ee6a60ce'},
];
test('existing first stores are compatibility profiles on one Store Admin Engine',async()=>{
  for(const store of stores){
    assert.equal(isStoreAdminPathShape(`/${store.slug}/admin`),true);
    assert.equal(isStoreAdminPathShape(`/${store.slug}/admin/menu`),true);
    assert.equal(isStoreAdminPathShape(`/${store.slug}/admin/pos`),true);
    assert.equal(isStoreAdminPathShape(`/${store.slug}/admin/chrome`),true);
    const profile=await resolveStoreAdminRoute(`/${store.slug}/admin`,()=>{throw new Error('bootstrap profile must not fetch')});
    assert.equal(profile.slug,store.slug);assert.equal(profile.name,store.brand);assert.equal(profile.id,store.id);
    const response=storeAdminPage(profile);const html=await response.text();
    assert.equal(response.headers.get('x-ekodi-route'),`${store.slug}-store-admin`);
    assert.equal(response.headers.get('x-ekodi-store-scope'),store.id);
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.match(html,new RegExp(store.brand));assert.match(html,/\/store-admin\.js\?v=20261028-today-board-v1/);assert.match(html,/data-ekodi-admin-sidebar/);assert.match(html,/data-ekodi-authority-scope="tenant"/);assert.match(html,/data-ekodi-admin-layout="two-level"/);assert.match(html,/id="sectionNav"[^>]*data-ekodi-admin-subnav[^>]*hidden/);assert.doesNotMatch(html,/로그인 후 세부 메뉴가 표시됩니다/);assert.match(html,/class="portfolio-entry" href="\/cmpmyi\/admin"/);assert.match(html,/통합 매장관리/);assert.match(html,/data-ekodi-admin-nav-mode="primary"/);assert.match(html,/data-ekodi-admin-page-heading/);
  }
  assert.match(router,/storeAdminPage\(\{\.\.\.storeRoute,pathname:url\.pathname\}\)/);
  const css=await storeAdminCss().text();assert.match(css,/word-break:keep-all/);assert.match(css,/\.section-nav\{display:none!important\}/);assert.match(css,/\.portfolio-entry\{/);assert.match(css,/grid-template-columns:260px minmax\(0,1fr\)/);assert.match(css,/overflow-y:auto!important/);assert.match(css,/box-shadow:inset 4px 0 var\(--store-accent\)/);assert.match(css,/data-ekodi-store-brand="pizzamaru"/);assert.match(css,/data-ekodi-store-brand="yogurt"/);assert.match(css,/\.scope strong\{[\s\S]*color:#172018!important/);assert.match(css,/\.heading h1\{[\s\S]*font-size:30px!important[\s\S]*line-height:1\.25!important[\s\S]*min-height:35px!important/);assert.match(css,/\.heading:before\{[\s\S]*background:var\(--store-accent\)/);assert.match(css,/--store-accent:#a61d32/);assert.match(css,/--store-accent:#6e4aa3/);
  const script=await storeAdminScript().text();
  assert.match(script,/business_os_store_admin_snapshot/);assert.match(script,/store_operating_space_snapshot/);
  assert.match(script,/운영공간 로그인/);assert.match(script,/>로그인<\/a>/);
  assert.doesNotMatch(script,/card\('현재 상태','로그인 전'/);assert.doesNotMatch(script,/card\('관리 영역'/);
  assert.match(script,/noRoleSpecificAdminPages/);assert.match(script,/tenant\.marketing\.manage/);
  assert.match(script,/const DELEGATED_GROUPS=/);assert.match(script,/const LOCAL_GROUPS=/);assert.match(script,/const VIEWER_GROUPS=/);assert.match(script,/groupsForRole/);assert.match(script,/roleNavigationProfiles/);assert.match(script,/오늘 주문/);assert.match(script,/메뉴 · 품절/);
  assert.doesNotMatch(script,/\['store_owner','tenant_admin','platform_admin'\]/);
  assert.match(script,/state\.menu\?\.menu/);assert.match(script,/const FIRST_STORE_SLUGS=new Set\(\['jadam','pizzamaru','yogurt'\]\)/);assert.match(script,/const FIRST_STORE_DELEGATED_GROUPS=\[/);assert.match(script,/const DELEGATED_GROUPS=FIRST_STORE_SLUGS\.has\(SLUG\)/);assert.match(script,/const LOCAL_GROUPS=\[/);assert.match(script,/groupsForRole/);assert.match(script,/오늘 운영/);assert.match(script,/판매관리/);assert.match(script,/고객 · 마케팅/);assert.match(script,/매장운영/);assert.match(script,/정산관리/);assert.match(script,/연결 · 권한/);assert.match(script,/배달플랫폼/);assert.match(script,/메뉴 · 가격/);assert.match(script,/주문 · 채널/);assert.match(script,/Marketing AI/);assert.match(script,/채널관리/);assert.match(script,/권한 · 구성원/);assert.match(script,/오늘 주문/);assert.match(script,/메뉴 · 품절/);assert.match(script,/홍보 · 채널/);assert.doesNotMatch(script,/mountCommandHome|EKODITenantCommandHome/);assert.match(script,/admin-nav-group-label/);assert.ok(script.includes("a.href=key==='overview'?ADMIN_BASE+'/overview':ADMIN_BASE+'/'+key"));assert.match(script,/root\.hidden=true/);assert.doesNotMatch(script,/a\.dataset\.group=group\.id/);assert.doesNotMatch(script,/state\.menu\?\.items/);
  assert.match(script,/chrome:POLICY\.capabilities\.site/);
  assert.match(script,/https:\/\/ekodi\.kr\/workspace-api/);
  assert.match(script,/\/v1\/store-sms\/orders/);
  assert.match(script,/data-sms-action/);
  assert.match(script,/고객 확인 대기/);
  assert.match(script,/매장 확인 필요/);
  assert.match(script,/문자주문 상태 반영/);
  assert.doesNotMatch(script,/STORE_SMS_INGRESS_TOKEN|CHANNEL_SMS_TOKEN/);
  assert.doesNotMatch(script,/\/api\/store\/menu/);
  assert.match(script,/POS_AGENT_URL/);assert.match(script,/127\.0\.0\.1:17831/);assert.match(script,/\/v1\/focus/);assert.match(script,/data-pos-target/);assert.match(script,/웹 운영 화면을 기본/);assert.match(script,/Agent 실행 · 중지 안내/);
});

test('server-rendered Store Admin headings and brand chrome follow the shared three-brand standard',async()=>{
  const cases=[
    {profile:{slug:'jadam',name:'자담치킨 목포대점',id:'4b1e5933-b9ae-4cb9-9d31-dcbb0a5b25aa',mark:'JD',brand:'JADAM CHICKEN'},label:'자담치킨'},
    {profile:{slug:'pizzamaru',name:'피자마루 목포대점',id:'6b1b6ae0-8641-4ee1-8e6a-7cb6019fab27',mark:'PM',brand:'PIZZAMARU'},label:'피자마루'},
    {profile:{slug:'yogurt',name:'요거트퍼플 목포대점',id:'43ef7c9c-5932-46b9-b31e-4ab4ee6a60ce',mark:'YP',brand:'YOGURT PURPLE'},label:'요거트퍼플'},
  ];
  for(const {profile,label} of cases){
    const menu=await storeAdminPage({...profile,pathname:`/${profile.slug}/admin/menu`}).text();
    assert.ok(menu.includes('<h1 id="pageTitle">메뉴 · 가격</h1>'));
    assert.ok(menu.includes(`<p id="pageCopy">${profile.name}의 메뉴·옵션·판매가와 배달플랫폼별 차이를 비교합니다.</p>`));
    assert.ok(menu.includes(`<title>메뉴 · 가격 · ${profile.name}</title>`));
    assert.ok(menu.includes(`data-ekodi-store-brand="${profile.slug}"`));
    assert.ok(menu.includes(`<small>${label} 전용 관리자</small>`));
    assert.ok(menu.includes(`<strong>${label} 관리</strong><small>매장 전용</small>`));
    const delivery=await storeAdminPage({...profile,pathname:`/${profile.slug}/admin/delivery`}).text();
    assert.ok(delivery.includes('<h1 id="pageTitle">배달플랫폼</h1>'));
    const pos=await storeAdminPage({...profile,pathname:`/${profile.slug}/admin/pos`}).text();
    assert.ok(pos.includes('<h1 id="pageTitle">POS 통합화면</h1>'));
    const members=await storeAdminPage({...profile,pathname:`/${profile.slug}/admin/members`}).text();
    assert.ok(members.includes('<h1 id="pageTitle">권한 · 구성원</h1>'));
  }
});

test('one Store Admin page projects sections from tenant role capabilities',()=>{
  const all=storeAdminSectionsForRole('store_owner');
  assert.equal(all.length,20);assert.ok(all.includes('staff'));assert.ok(all.includes('mobile'));assert.ok(all.includes('site'));assert.ok(all.includes('members'));assert.ok(all.includes('chrome'));assert.ok(all.includes('pos'));assert.ok(all.includes('delivery'));assert.ok(all.includes('publishing'));assert.ok(all.includes('finance'));
  assert.deepEqual(storeAdminSectionsForRole('marketing_manager'),['overview','customers','reviews','sales','marketing','publishing']);
  assert.deepEqual(storeAdminSectionsForRole('accounting_manager'),['overview','sales','finance']);
  assert.equal(storeAdminCanAccess('hq_manager','connections'),true);assert.equal(storeAdminCanAccess('hq_manager','site'),false);
  assert.equal(storeAdminCanAccess('client_viewer','sales'),true);assert.equal(storeAdminCanAccess('client_viewer','customers'),false);
  assert.equal(storeAdminCanAccess('member','overview'),false);
});

test('a future registered store is resolved from the canonical database route profile',async()=>{
  let requestBody=null;
  const profile=await resolveStoreAdminRoute('/future-cafe/admin',async(_url,options)=>{
    requestBody=JSON.parse(options.body);
    return new Response(JSON.stringify({slug:'future-cafe',name:'미래카페 2호점'}),{status:200,headers:{'content-type':'application/json'}});
  });
  assert.deepEqual(requestBody,{p_operating_slug:'future-cafe'});
  assert.deepEqual(profile,{slug:'future-cafe',name:'미래카페 2호점',mark:'ST',brand:'STORE OPERATIONS'});
  const html=await storeAdminPage(profile).text();assert.match(html,/미래카페 2호점/);assert.match(html,/\/future-cafe\/admin/);
});
test('router classifies store admin before generic workspace admin and keeps legacy asset aliases',()=>{
  const dynamic=router.indexOf('if(isStoreAdminPathShape(url.pathname))');
  const generic=router.indexOf('if(isWorkspaceAdminPath(url.pathname))');
  assert.ok(dynamic>=0);assert.ok(generic>dynamic);
  assert.match(router,/resolveStoreAdminRoute\(url\.pathname\)/);
  assert.match(router,/\/store-admin\.js/);assert.match(router,/\/jadam-admin\.js/);
  assert.doesNotMatch(router,/jadam-admin-page\.js|pizzamaru-admin-page\.js|yogurt-admin-page\.js/);
});

test('route profile exposes only public routing identity and makes DB registration the creation trigger',()=>{
  assert.match(routingMigration,/store_admin_route_profile/);
  assert.match(routingMigration,/s\.operating_space_slug/);assert.match(routingMigration,/s\.name/);
  assert.match(routingMigration,/grant execute on function public\.store_admin_route_profile\(text\) to anon, authenticated/);
  assert.doesNotMatch(routingMigration,/public_phone|public_address|store_members|tenant_members/);
  assert.match(engine,/p_operating_slug:slug/);assert.match(engine,/ROUTE_CACHE/);
});

test('canonical store data stays RLS scoped, verified, and aggregate only',()=>{
  assert.match(canonicalMenu,/create table if not exists public\.store_menu_items/);
  assert.match(canonicalMenu,/public\.has_store_private_access\(store_id\)/);
  assert.match(canonicalMenu,/'synthetic_menu_data', false/);
  assert.match(canonicalMenu,/'price_change_requires_human_approval', true/);
  assert.match(snapshotMigration,/business_os_store_admin_snapshot/);
  assert.match(snapshotMigration,/o\.store_id = v_store_id/);
  assert.doesNotMatch(snapshotMigration,/customer_phone|customer_name/);
});
test('connector runtime and store entry remain manager scoped',()=>{
  assert.match(connectors,/STORE_MANAGER_ROLES/);
  assert.match(connectors,/externalWriteBack:false/);
  assert.match(spaceApp,/\['store_owner','tenant_admin','platform_admin'\]/);
  assert.ok(spaceApp.includes('/${encodeURIComponent(slug)}/admin'));
});

test('production smoke preserves all three first-store URLs on the common engine',()=>{
  const urls=new Map(manifest.worker.requests.map(row=>[row.url,row]));
  for(const store of stores){
    const row=urls.get(`https://ekodi.kr/${store.slug}/admin`);
    assert.ok(row,`missing smoke ${store.slug}`);assert.deepEqual(row.statuses,[200]);
    assert.ok(row.expect.includes(store.brand));
    assert.ok(row.expect.includes('data-ekodi-store-site-admin=\"true\"'));
    assert.ok(row.expect.includes('data-ekodi-authority-scope=\"tenant\"'));
    assert.ok(!row.expect.some(marker=>marker.startsWith('store-admin.js?v=')));
    assert.ok(row.headerExpect.includes(`x-ekodi-route: ${store.slug}-store-admin`));
  }
});
