// EKODI-owned isolated Chromium. Real page assets, inert intercepted sessions/RPCs.
// This does not authenticate a real account or write any production subscriber data.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {HOMEPAGE_OWNER_EDITOR_VERSION} from '../homepage-design-client.js';
import {resolveHomepageDesign,DESIGN_ENTITLEMENTS} from '../homepage-design-catalog.js';
import {ekodiBizHomepageServiceHtml} from '../ekodibiz-homepage-service-page.js';
import {classifyMutationSecurityBlock} from './education-native-security-observations.mjs';
import {OWNER_FIXTURE_SLUG as SLUG,OWNER_FIXTURE_EMAIL as EMAIL,OWNER_FIXTURE_TOKEN as TOKEN,fixtureRouteKind,createOwnerFixture,ownerFixtureRpc,rateLimitSeverity} from './lib/homepage-owner-ui-fixtures.mjs';
const ORIGIN='https://ekodi.kr',PAGE=ORIGIN+'/homepage?owner_ui_version='+encodeURIComponent(HOMEPAGE_OWNER_EDITOR_VERSION)+'#mine';
const visibleRoles=['gallery','contact','events','news'];
function visualState(plan,design){const d=resolveHomepageDesign({plan,audience:'business'},SLUG,design);return {field:d.field.id,index:d.module.index,font:d.font,theme:d.theme,density:d.density,aspect:d.aspect,alignment:d.alignment,radius:d.radius,order:d.order,modules:d.modules};}


async function waitForOwnerAssets(){
 const deadline=Date.now()+600000;let last='not_requested';
 while(Date.now()<deadline){
  try{const r=await fetch(PAGE.split('#')[0],{redirect:'error',headers:{'cache-control':'no-cache'},signal:AbortSignal.timeout(10000)});const html=await r.text();
   if(r.status===429||/Error\s*(?:code\s*)?[: ]?\s*1027/i.test(html))throw Object.assign(Error('Quota observed; canary stopped.'),{code:'CF_QUOTA_CIRCUIT_OPEN'});
   if([401,403].includes(r.status))throw Object.assign(Error('Canary asset access denied.'),{code:'OWNER_ASSET_ACCESS_DENIED'});
   if(r.status===200&&html.includes('data-homepage-owner-editor-version="'+HOMEPAGE_OWNER_EDITOR_VERSION+'"'))return;
   last='http_'+r.status+'_or_version_pending';
  }catch(e){if(['CF_QUOTA_CIRCUIT_OPEN','OWNER_ASSET_ACCESS_DENIED'].includes(e.code))throw e;last='network_or_timeout';}
  if(Date.now()+30000>=deadline)break;await new Promise(r=>setTimeout(r,30000));
 }
 throw Error('Expected owner editor asset version not ready: '+last);
}

export async function verifyOwnerDesignUi({source=process.env.EKODI_HOMEPAGE_OWNER_SOURCE||'production',artifactRoot='artifacts/homepage-owner-design-ui'}={}){
 assert.ok(['repo','production'].includes(source));
 if(source==='production')await waitForOwnerAssets();
 const {chromium}=await import('playwright');const browser=await chromium.launch({headless:true});const results=[];
 await fs.mkdir(artifactRoot,{recursive:true});
 try{
  for(const plan of ['S1','S2','S3','S4']){
   const state=createOwnerFixture(plan),errors=[],unexpected=[],blocked=[],rateLimited=[];let quota=false;
   const context=await browser.newContext({viewport:{width:390,height:844},locale:'ko-KR'});
   let page;
   try{
    await context.addInitScript(({token,email})=>localStorage.setItem('sb-renzehysxirjilvdxacv-auth-token',JSON.stringify({access_token:token,expires_at:Math.floor(Date.now()/1000)+3600,refresh_token:'inert-fixture-refresh',user:{id:'00000000-0000-4000-8000-000000000001',email}})),{token:TOKEN,email:EMAIL});
    page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));context.on('page',p=>{if(p!==page)void p.close();});
    page.on('response',r=>{if(r.status()!==429)return;const req=r.request(),u=new URL(r.url());
     const severity=rateLimitSeverity({url:r.url(),resourceType:req.resourceType(),isNavigation:req.isNavigationRequest()});
     rateLimited.push({severity,resourceType:req.resourceType(),origin:u.origin,path:u.pathname});
     if(severity==='essential')quota=true;});
    await context.route('**/*',async route=>{
     const request=route.request(),url=request.url(),method=request.method(),kind=fixtureRouteKind(url,method,request.isNavigationRequest());
     if(quota)return route.abort('blockedbyclient');
     const headers={'content-type':'application/json','cache-control':'no-store','access-control-allow-origin':ORIGIN,'access-control-allow-headers':'apikey,authorization,content-type','access-control-allow-methods':'POST,GET,OPTIONS'};
     if(method==='OPTIONS'&&url.startsWith('https://renzehysxirjilvdxacv.supabase.co/'))return route.fulfill({status:204,headers,body:''});
     if(kind==='rpc')return route.fulfill({status:200,headers,body:JSON.stringify(ownerFixtureRpc(new URL(url).pathname.split('/').at(-1),request.postDataJSON()||{},state))});
     if(kind==='auth-fixture')return route.fulfill({status:200,headers,body:JSON.stringify({id:'00000000-0000-4000-8000-000000000001',email:EMAIL,role:'authenticated'})});
     if(kind==='profile-fixture')return route.fulfill({status:200,headers,body:JSON.stringify({profile:{display_name:'검증 전용'}})});
     if(kind==='access-fixture')return route.fulfill({status:200,headers,body:'{}'});
     if(kind==='session-fixture')return route.fulfill({status:200,headers,body:JSON.stringify({authenticated:true,email:EMAIL,role:'member',user:{id:'00000000-0000-4000-8000-000000000001',email:EMAIL}})});
     if(source==='repo'&&new URL(url).origin===ORIGIN&&new URL(url).pathname==='/favicon.ico')return route.fulfill({status:204,body:''});
     // Offline (repo) proof has no image server; the page's own decorative images are not network evidence.
     if(source==='repo'&&new URL(url).origin===ORIGIN&&request.resourceType()==='image'&&method==='GET')return route.fulfill({status:204,body:''});
     // The shared login header and the stylesheet it loads are part of the page: offline proof runs the repository copies only.
     const shellType=source==='repo'&&method==='GET'&&new URL(url).origin===ORIGIN?{'/shell/unified-user-auth.js':'text/javascript','/shell/user-ui-shell.css':'text/css'}[new URL(url).pathname]:'';
     if(shellType)return route.fulfill({contentType:shellType,body:await fs.readFile(new URL('..'+new URL(url).pathname,import.meta.url),'utf8')});
     if(source==='repo'&&new URL(url).origin===ORIGIN&&new URL(url).pathname==='/homepage')return route.fulfill({contentType:'text/html',body:ekodiBizHomepageServiceHtml()});
     if(kind==='edge-challenge'){if(Object.values(request.headers()).some(value=>value.includes(TOKEN)))unexpected.push({kind:'fixture-token-forward-attempt'});blocked.push({kind,method,path:'/cdn-cgi/challenge-platform/'});return route.abort('blockedbyclient');}
     if(kind.startsWith('block-')){blocked.push({kind,method,path:new URL(url).pathname});if(!classifyMutationSecurityBlock(method,url))unexpected.push({kind,method,path:new URL(url).pathname});return route.abort('blockedbyclient');}
     if(Object.values(request.headers()).some(value=>value.includes(TOKEN))){unexpected.push({kind:'fixture-token-forward-attempt'});return route.abort('blockedbyclient');}
     if(source==='repo'){unexpected.push({kind:'offline-network-attempt',path:new URL(url).pathname});return route.abort('blockedbyclient');}
     return route.continue();
    });
    async function load(reload=false){const response=reload?await page.reload({waitUntil:'domcontentloaded',timeout:30000}):await page.goto(PAGE,{waitUntil:'domcontentloaded',timeout:30000});assert.equal(response.status(),200);await page.locator('[data-design-form]').waitFor({state:'visible',timeout:20000});assert.equal(await page.locator('[data-homepage-owner-editor-version]').getAttribute('data-homepage-owner-editor-version'),HOMEPAGE_OWNER_EDITOR_VERSION);assert.ok(!quota);}
    await load();const initial=visualState(plan,{}),rights=DESIGN_ENTITLEMENTS[plan];
    const editor=()=>page.locator('.design-editor');
    assert.equal(await editor().locator('select[name=index] option').count(),rights.designs);
    assert.equal(await editor().locator('select[name=font]').count(),rights.theme?1:0);
    assert.equal(await editor().locator('select[name=density]').count(),rights.compose?1:0);
    assert.equal(await editor().locator('select[name=aspect]').count(),rights.tune?1:0);
    if(rights.theme)assert.equal(await editor().locator('[name=font]').inputValue(),initial.font,'opening editor must preserve renderer default font');
    if(rights.compose)assert.deepEqual(await editor().locator('[data-design-order] [data-role]').evaluateAll(nodes=>nodes.map(n=>n.dataset.role)),initial.order.filter(x=>visibleRoles.includes(x)),'opening editor must preserve renderer default order');
    await editor().getByRole('button',{name:'디자인 저장',exact:true}).click();await editor().locator('.status').filter({hasText:'디자인을 저장했습니다.'}).waitFor();
    assert.deepEqual(visualState(plan,state.design),initial,'a no-op save must preserve active rendering');
    const beforeChange=structuredClone(state.design);
    await editor().locator('[name=field]').selectOption('food');await editor().locator('[name=index]').selectOption(String(rights.designs));
    if(rights.theme){await editor().locator('[name=theme]').selectOption('3');await editor().locator('[name=font]').selectOption('rounded');}
    if(rights.compose){await editor().locator('[name=density]').selectOption('airy');await editor().locator('[data-design-order] li').last().getByRole('button',{name:/위로/}).click();}
    if(rights.tune){await editor().locator('[name=aspect]').selectOption('16/9');await editor().locator('[name=alignment]').selectOption('center');await editor().locator('[name=radius]').selectOption('round');}
    const preview=await editor().locator('[data-design-preview]').getAttribute('href');assert.ok(preview.includes('design=food-'+String(rights.designs).padStart(3,'0')));assert.ok(preview.includes('plan='+plan));
    await editor().getByRole('button',{name:'디자인 저장',exact:true}).click();await editor().locator('.status').filter({hasText:'디자인을 저장했습니다.'}).waitFor();
    assert.equal(state.revision,2);assert.equal(state.design.field,'food');assert.equal(state.design.index,rights.designs);
    assert.equal(Object.hasOwn(state.design,'plan'),false);assert.equal(Object.hasOwn(state.design,'aspect'),rights.tune);
    const saved=structuredClone(state.design);await load(true);assert.equal(await editor().locator('[name=field]').inputValue(),'food');assert.equal(Number(await editor().locator('[name=index]').inputValue()),rights.designs);
    for(const width of [360,390,768,1366]){await page.setViewportSize({width,height:900});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'horizontal overflow at '+width);}
    await page.screenshot({path:path.join(artifactRoot,plan+'-owner-ui.png'),fullPage:true});
    await editor().getByRole('button',{name:'이전 디자인으로 복구',exact:true}).click();await editor().locator('.status').filter({hasText:'이전 디자인으로 복구했습니다.'}).waitFor();assert.deepEqual(state.design,beforeChange);assert.equal(state.revision,3);
    state.forceConflict=true;await editor().getByRole('button',{name:'디자인 저장',exact:true}).click();await editor().locator('.status').filter({hasText:'다른 화면에서 변경되었습니다.'}).waitFor();assert.equal(state.revision,3);assert.deepEqual(state.design,beforeChange);
    assert.equal(quota,false);assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
    results.push({plan,noOpPreserved:true,savedReloaded:true,restored:true,conflictHandled:true,viewports:[360,390,768,1366],fixtureSaveAttempts:state.writes.length,liveCustomerWrites:0,savedField:saved.field,blockedRequests:blocked.length,rateLimitedIgnored:rateLimited.filter(x=>x.severity==='ignorable').length});
   }catch(error){
    // Job logs are the only evidence reachable everywhere, so name the cause there, not just in the artifact.
    const editorStatus=page?await page.locator('.design-editor .status, [data-mgr] > .status').allTextContents().catch(()=>[]):[];
    console.log('EKODI_HOMEPAGE_OWNER_UI_FAILURE='+JSON.stringify({plan,assetSource:source,message:String(error?.message||error).slice(0,300),quotaCircuit:quota,rateLimited,unexpectedRequests:unexpected,pageErrors:errors,editorStatus:editorStatus.map(t=>t.trim()).filter(Boolean)}));
    await fs.writeFile(path.join(artifactRoot,plan+'-failed.json'),JSON.stringify({plan,assetSource:source,rateLimited,pageErrors:errors,unexpectedRequests:unexpected,fixtureRevision:state.revision,fixtureSaveAttempts:state.writes.length,liveCustomerWrites:0},null,2));if(page)await page.screenshot({path:path.join(artifactRoot,plan+'-failed.png'),fullPage:true}).catch(()=>{});throw error;}finally{await context.close();}
  }
 }finally{await browser.close();}
 const report={ok:true,mode:'ekodi-owned-isolated-chromium',assetSource:source,realAccountAuthentication:false,fixtureRpcOnly:true,liveCustomerWrites:0,editorVersion:HOMEPAGE_OWNER_EDITOR_VERSION,results};
 await fs.writeFile(path.join(artifactRoot,'result.json'),JSON.stringify(report,null,2));console.log('EKODI_HOMEPAGE_OWNER_UI='+JSON.stringify(report));return report;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verifyOwnerDesignUi();
