import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL(`../${p}`,import.meta.url),'utf8');

test('EKODIBIZ public site keeps partner login inside business-area detail',async()=>{
  const [html,site]=await Promise.all([read('ekodibiz/index.html'),read('ekodibiz/site.js')]);
  assert.ok(html.includes('WHAT WE DO'));
  assert.ok(html.includes('data-i18n="partnerLogin"'));
  assert.ok(!html.match(/<header[\s\S]*관계자 로그인[\s\S]*<\/header>/));
  assert.ok(site.includes("if(type==='trade')return scopedLogin('trade','https://ekodi.kr/ekodibiz/trade')"));
  assert.ok(!html.includes('id="goalForm"'));
  assert.ok(!html.includes('무엇을 이루고 싶으세요?'));
});

test('trade partner and trade admin routes are apex workspace routes',async()=>{
  const [router,wrangler,portal,admin,manifestText]=await Promise.all([
    read('platform-router-entry-worker.js'),read('wrangler.site.toml'),read('workspace-trade-portal.js'),read('workspace-trade-admin-page.js'),read('deploy/manifests/shared-site.worker.json')
  ]);
  assert.ok(router.includes("from './workspace-trade-portal.js'"));
  assert.ok(router.includes('isTradePartnerPath(url.pathname)'));
  assert.ok(router.includes("isTradePartnerPath(url.pathname))return injectEkodiTenantReadability(tradePartnerPage())"));
  assert.ok(portal.includes('export function isTradePartnerPath'));
  assert.ok(portal.includes('/ekodibiz\\/trade'));
  assert.ok(admin.includes('/trade\\/admin'));
  // Worker-first route globs must still cover the same two Trade JS assets and critical CSS.
  const firstRules=JSON.parse(wrangler.match(/run_worker_first\s*=\s*(\[[^\]]*\])/)[1]);
  const matches=(rule,path)=>rule===path||(rule.includes('*')&&path.startsWith(rule.split('*')[0])&&path.endsWith(rule.split('*').at(-1)));
  for(const asset of ['/workspace-trade-admin.js','/workspace-trade-portal.css','/workspace-trade-portal.js']){
    assert.ok(firstRules.some(rule=>!rule.startsWith('!')&&matches(rule,asset)),asset);
    assert.ok(!firstRules.some(rule=>rule.startsWith('!')&&matches(rule.slice(1),asset)),asset+' must not be excluded');
  }
  assert.match(wrangler,/pattern = "ekodi\.kr\/ekodibiz\/trade\*"[\s\S]*zone_name = "ekodi\.kr"/);
  const probe=JSON.parse(manifestText).worker.requests.find(x=>x.url==='https://ekodi.kr/ekodibiz/trade');
  assert.equal(probe?.candidateVerify,false);
  assert.match(probe?.candidateVerifyReason||'',/run_worker_first bootstrap/);
  assert.ok(probe?.expect?.includes('PRIVATE TRADE WORKSPACE'));
  assert.ok(!probe?.expect?.includes('함께 진행하고'));
  assert.ok(!probe?.expect?.includes('거래의 역사를 남깁니다'));
  assert.ok(probe?.headerExpect?.includes('x-ekodi-route: trade-partner-workspace'));
});

test('trade auth uses EKODIBIZ tenant and canonical apex portal',async()=>{
  const [auth,access]=await Promise.all([read('auth-site/auth.js'),read('supabase/functions/access-api/index.ts')]);
  assert.ok(auth.includes("trade:{name:'EKODI Global Trading',tenant:'ekoditrade'"));  assert.ok(auth.includes("returnTo:'https://ekodi.kr/ekodibiz/trade'"));
  assert.ok(auth.includes('requestable:false'));
  assert.ok(access.includes('trade:["https://ekodi.kr","https://trade.biz.ekodi.kr","https://trade.ekodi.kr"]'));
});

test('trade authority supports overall and scoped company administration',async()=>{
  const sql=await read('supabase/migrations/20260903004000_trade_counterparty_admin_scopes.sql');
  for(const table of ['trade_counterparties','trade_admin_grants','trade_admin_company_scopes','trade_access_audit_log'])assert.ok(sql.includes(`public.${table}`));
  assert.ok(sql.includes("scope_mode in ('all','selected')"));
  assert.ok(sql.includes("role in ('trade_admin','trade_manager','trade_viewer')"));
  assert.ok(sql.includes('trade_workspace_admin'));
  assert.ok(sql.includes('selected_companies_required'));
  assert.ok(sql.includes('site_access_registry'));
  assert.ok(sql.includes("p_status='disabled' then 'revoked'"));
});

test('partner portal binds EKODI identity and keeps official history append-only',async()=>{
  const sql=await read('supabase/migrations/20260903005000_trade_partner_portal.sql');
  for(const table of ['trade_company_members','trade_engagements','trade_records','trade_record_acknowledgements'])assert.ok(sql.includes(`public.${table}`));
  assert.ok(sql.includes('trade_claim_company_memberships'));
  assert.ok(sql.includes('ekodi_id'));
  assert.ok(sql.includes('supersedes_id uuid references public.trade_records'));
  assert.ok(sql.includes("status in ('draft','confirmed','superseded')"));
  assert.ok(sql.includes('official_record_forbidden'));
  assert.ok(sql.includes('trade_confirm_record'));
  assert.ok(sql.includes('trade_acknowledge_record'));
  assert.ok(!sql.includes('trade_update_record'));
  assert.ok(sql.includes('revoke all on table public.trade_records from anon, authenticated'));
});
test('workspace API exposes authenticated trade partner operations',async()=>{
  const api=await read('supabase/functions/workspace-api/index.ts');
  for(const token of ['/trade/partner/claim','/trade/partner/companies','trade_list_company_members','trade_upsert_engagement','trade_create_record','trade_confirm_record','trade_acknowledge_record'])assert.ok(api.includes(token),token);
});

test('canonical EKODIBIZ URL slug maps to immutable internal tenant slug',async()=>{
  const [portal,admin,auth]=await Promise.all([read('workspace-trade-portal.js'),read('workspace-trade-admin-page.js'),read('auth-site/auth.js')]);
  assert.ok(portal.includes("const WORKSPACE='ekoditrade'"));
  assert.ok(admin.includes("workspaceUrlSlug==='ekodibiz'?'ekoditrade':workspaceUrlSlug"));
  assert.ok(auth.includes("tenant:'ekoditrade'"));
});

test('EKODIBIZ canonical workspace root is backed by the EKODIBIZ service',async()=>{
  const [router,wrangler,html,manifestText,deployWorkflow]=await Promise.all([read('platform-router-entry-worker.js'),read('wrangler.site.toml'),read('ekodibiz/index.html'),read('deploy/manifests/shared-site.worker.json'),read('.github/workflows/deploy-ekodibiz.yml')]);
  assert.ok(router.includes('EKODIBIZ_PUBLIC_ROUTE'));
  assert.ok(router.includes("EKODIBIZ_API_PREFIX='/ekodibiz/api/'"));
  assert.ok(router.includes('routeEkodiBizApi(request,env)'));
  assert.ok(router.includes("env?.EKODIBIZ?.fetch"));
  assert.ok(router.includes("x-ekodi-workspace-gateway','ekodibiz-service-binding"));
  assert.ok(router.includes("const EKODIBIZ_ASSETS=new Set(['style.css','site.js'])"));
  assert.ok(router.includes("on('script[src]'"));
  assert.match(wrangler,/binding = "EKODIBIZ"[\s\S]*service = "ekodibiz-revenue-os"/);
  assert.ok(html.includes('<link rel="canonical" href="https://ekodi.kr/ekodibiz">'));
  const manifest=JSON.parse(manifestText);
  const rootProbe=manifest.worker.requests.find(x=>x.url==='https://ekodi.kr/ekodibiz');
  assert.ok(rootProbe);
  assert.ok(rootProbe.expect.includes('EKODIBIZ'));
  assert.ok(rootProbe.expect.includes('WHAT WE DO'));
  assert.ok(!rootProbe.expect.includes('운영공간'));
  assert.equal(rootProbe.expect.length,2);
  assert.ok(rootProbe.forbid.includes('운영공간'));
  assert.ok(rootProbe.forbid.includes('data-ekodi-operating-space-label'));
  assert.ok(rootProbe.headerExpect.includes('x-ekodi-workspace-gateway: ekodibiz-service-binding'));
  assert.ok(rootProbe.headerExpect.includes('x-ekodi-tenant-readability: v1'));
  assert.ok(rootProbe.headerExpect.includes('x-ekodi-operating-space-label: v1'));
  assert.ok(deployWorkflow.includes("grep -Fq 'WHAT WE DO'"));
  assert.ok(!deployWorkflow.includes("grep -Fq '프로그램 개발'"));
});

test('trade manager and supplier product workspaces are separated by responsibility',async()=>{
  const [admin,portal]=await Promise.all([read('workspace-trade-admin-page.js'),read('workspace-trade-portal.js')]);
  assert.ok(admin.includes("['products','제품']"));
  assert.ok(admin.includes("['pipeline','도입진행']"));
  assert.ok(admin.includes('제품 도입 8단계'));
  assert.ok(admin.includes('공급사 확인'));
  assert.ok(admin.includes('샘플'));
  assert.ok(admin.includes('인증'));
  assert.ok(admin.includes('계약'));
  assert.ok(admin.includes('수입'));
  assert.ok(admin.includes('판매준비'));
  assert.ok(admin.includes('영업·판매'));
  assert.ok(admin.includes('A/S'));
  assert.ok(admin.includes('에코디비즈 총괄 중간관리자'));
  assert.ok(admin.includes('제품 공급자'));
  assert.ok(portal.includes('PRIVATE TRADE WORKSPACE'));
  assert.ok(portal.includes('사전에 등록된 상대회사 관계자만 이용할 수 있습니다'));
});

test('trade products expose separate buyer admin, supplier collaboration and consumer purchase surfaces',async()=>{
  const [admin,portal,publicPage,router]=await Promise.all([
    read('workspace-trade-admin-page.js'),read('workspace-trade-portal.js'),read('trade-product-public-page.js'),read('platform-router-entry-worker.js')
  ]);
  assert.ok(admin.includes('제품 하위관리'));
  assert.ok(admin.includes('에코디 구매·운영'));
  assert.ok(admin.includes('공급자 협업'));
  assert.ok(admin.includes('소비자 구매'));
  assert.ok(admin.includes('/trade/products/'));
  assert.ok(portal.includes('/products\\/([^/]+)\\/supplier'));
  assert.ok(portal.includes('requestedProductCode'));
  assert.ok(publicPage.includes('CONSUMER PRODUCT'));
  assert.ok(publicPage.includes('에코디몰에서 구매하기'));
  assert.ok(!publicPage.includes('/ekodimall?trade_product='));
  assert.ok(publicPage.includes("sale_status==='available'&&p.mall_public_url"));
  assert.ok(publicPage.includes('판매 준비 중'));
  assert.ok(router.includes('tradeProductPublicRoute'));
  assert.ok(router.includes('tradeProductPublicPage'));
});
test('trade public catalog separates consumer-safe data and guards checkout readiness',async()=>{
  const [sql,admin,publicPage]=await Promise.all([
    read('supabase/migrations/20260928071500_trade_product_public_catalog.sql'),
    read('workspace-trade-admin-page.js'),
    read('trade-product-public-page.js')
  ]);
  assert.ok(sql.includes('public.trade_product_public_profiles'));
  assert.ok(sql.includes('enable row level security'));
  assert.ok(sql.includes("to anon"));
  assert.ok(sql.includes("publication_status='published'"));
  assert.ok(sql.includes('trade_product_public_profiles_available_requires_checkout'));
  assert.ok(sql.includes("sale_status <> 'available'"));
  assert.ok(sql.includes('list_price_krw is not null and mall_public_url is not null'));
  assert.ok(admin.includes('tradePublicProfileForm'));
  assert.ok(admin.includes('소비자 공개 · 판매 설정'));
  assert.ok(admin.includes('에코디몰 구매 URL'));
  assert.ok(admin.includes("saleStatus==='available'&&(!price||!mallUrl)"));
  assert.ok(publicPage.includes('trade_product_public_profiles'));
  assert.ok(publicPage.includes("sale_status==='available'&&p.mall_public_url"));
  assert.ok(publicPage.includes('에코디몰에서 구매하기'));
  assert.ok(publicPage.includes('판매 준비 중'));
  assert.ok(!publicPage.includes('/ekodimall?trade_product='));
});

test('trade admin uses shared two-level UI and canonical apex auth',async()=>{
  const [workspaceAdmin,tradeAdmin]=await Promise.all([read('workspace-admin-page.js'),read('workspace-trade-admin-page.js')]);
  assert.ok(workspaceAdmin.includes("tradeAdminMatch=clean.match(/^\\/[^/]+\\/trade\\/admin"));
  assert.ok(workspaceAdmin.includes("['publishing','marketing','channels']"));
  assert.ok(workspaceAdmin.includes('/workspace-trade-admin.js?v=20260909-admin-ui-v8'));
  assert.ok(tradeAdmin.includes("a.dataset.adminGroup=key"));
  assert.ok(tradeAdmin.includes("a.href=sectionHref(key)"));
  assert.ok(tradeAdmin.includes("[['overview','홈'],['companies','공급사'],['buyers','바이어'],['products','제품'],['quotations','견적·원가'],['contracts','계약'],['reports','보고서'],['pipeline','도입진행'],['publishing','채널 · 게시'],['access','권한']]"));
  assert.ok(tradeAdmin.includes('renderSecondaryNav();'));
  assert.ok(tradeAdmin.includes('id="tradeAdminSearch"'));
  assert.ok(tradeAdmin.includes('id="roles"'));
  assert.ok(tradeAdmin.includes("new URL('/auth/',location.origin)"));
  assert.ok(!tradeAdmin.includes('https://auth.ekodi.kr/'));
  assert.ok(tradeAdmin.includes("'cache-control':'no-store'"));
  assert.ok(tradeAdmin.includes('거래회사 데이터 비공개'));
  assert.ok(tradeAdmin.includes('관계자 화면 보기'));
});
test('private trade portal uses apex identity and clears proof before asynchronous session exchange',async()=>{
  const source=await read('workspace-trade-portal.js');
  assert.ok(source.includes("new URL('https://ekodi.kr/auth/')"));
  assert.ok(source.includes("url.searchParams.set('site','trade')"));
  assert.ok(source.includes("url.searchParams.set('return_to',original.href)"));
  assert.ok(source.includes("const original=new URL(location.href);original.hash=''"), 'return path and query are preserved without transferring fragments');
  const readProof=source.indexOf("const pendingProof=handoffParams.get('ekodi_token')");
  const clean=source.indexOf("if(pendingProof)history.replaceState(");
  const sdk=source.indexOf("await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js");
  assert.ok(readProof>-1&&clean>readProof&&sdk>clean,'one-use proof must be removed before external SDK loading');
  assert.ok(source.includes("token_hash:pendingProof,type:pendingProofType"));
  assert.ok(source.includes("const startupWatchdog=setTimeout("));
  assert.ok(source.includes("state('연결 확인 지연')"));
  assert.ok(source.includes("clearTimeout(startupWatchdog)"));
  assert.ok(source.includes("TRADE_PORTAL_NAME_PRELUDE='(()=>{const __name="));
  assert.ok(source.includes("'cache-control':'no-store'"),'fixed browser runtime must not remain in a five-minute edge cache');
});

test('거래업무: 계정은 한 번만, 탭은 모두 보이고 누른 내용만 표시, 반복 문구 없음',async()=>{
  const source=await read('workspace-trade-portal.js');
  const html=source.slice(source.indexOf('<body>'),source.indexOf('</body>'));
  assert.match(html,/<header class="top" data-ekodi-page-account>/);
  assert.equal((html.match(/role="tab"/g)||[]).length,3);
  assert.match(html,/id="panel-records"/);
  assert.doesNotMatch(html,/class="(?:hero|eyebrow|state|summary)"/);
  assert.match(source,/\.tabs\{display:flex;flex-wrap:wrap/);
  assert.match(source,/classList\.toggle\('hidden',!on\)/);
  assert.match(source,/확인 실패 ·/,'실패 안내는 남긴다');
});
