// EKODI first-party browser evidence for AI purchase-agency public surfaces.
// Read-only by construction: no account credentials, applications, payments,
// operator mutations, or personal data may be submitted by this canary.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

export const ORIGIN='https://ekodi.kr';
export const AGENCY_PREFIX='/ekodibiz/ai-agency';
export const ROUTES=Object.freeze(['apply','university','individual','manage']);
export const WIDTHS=Object.freeze([320,390,768,1366,1440]);
const SAFE_METHODS=new Set(['GET','HEAD','OPTIONS']);
const SYNTHETIC_QUERY='?receiptToken=SYNTHETIC-NEVER-ISSUED-NATIVE-PROBE&adminKey=SYNTHETIC';
const PUBLIC_PANELS=Object.freeze(['apply','flow','status','contract','guide']);

export function agencyNativePlan(){
  return {policy:'EKODIBIZ-AGENCY-NATIVE-READONLY-001',origin:ORIGIN,
    readOnly:true,externalAuth:false,paymentActions:false,adminMutations:false,
    routes:[...ROUTES],viewportWidths:[...WIDTHS],cases:ROUTES.length*WIDTHS.length};
}
export function assertSafeAgencyShareUrl(value,route){
  assert.ok(ROUTES.includes(route),'Agency share target must be an allowlisted route');
  const url=new URL(String(value));
  assert.equal(url.origin,ORIGIN,'Share must stay on EKODI HTTPS origin');
  assert.equal(url.href,ORIGIN+AGENCY_PREFIX+'/'+route,
    'Share URL must contain no receipt token, admin key, query, fragment, userinfo or aliases');
  return true;
}
// VISIT-BEACON-EXEMPT-001: 모든 공개 화면은 익명 방문 집계를 한 번 보낸다(platform-wide). 점검에서는 여전히 차단하되
// 위탁 화면의 쓰기로 세지 않는다. 주소·방식·본문 항목이 정확히 같을 때만 예외이고 그 밖의 쓰기는 모두 실패다.
export function isBlockedVisitBeacon(method,value,body=''){
  if(String(method).toUpperCase()!=='POST'||String(value)!==ORIGIN+'/api/telemetry/visit')return false;
  try{return Object.keys(JSON.parse(body||'')).every(key=>['sid','site_id','site_path','surface'].includes(key));}
  catch{return false;}
}
function assertThat(condition,reason){assert.ok(condition,reason);}

async function inspectScreen(browser,route,width,outDir){
  const mobile=width<500;
  const context=await browser.newContext({
    viewport:{width,height:mobile?844:900},isMobile:mobile,hasTouch:mobile,
    acceptDownloads:false,serviceWorkers:'block',permissions:[],
    locale:'ko-KR',timezoneId:'Asia/Seoul',
  });
  const record={route,width,ok:false,horizontalOverflowPx:null,
    initialPanel:null,shareUrlsChecked:0,keyboardNavigationVerified:false,
    anonymousAdminTabsLocked:null};
  const page=await context.newPage();
  const pageErrors=[];
  const deniedWrites=[];
  page.on('pageerror',error=>{
    const message=String(error?.stack||error?.message||error);
    if(/\/ai-agency(?:-admin|-links)?\.js/.test(message))pageErrors.push(message.slice(0,180));
  });
  await context.addInitScript(()=>{
    window.__ekodiAgencyShared=[];
    // Deterministic OS Web Share shim: prevent actual share-sheet or clipboard writes.
    Object.defineProperty(navigator,'share',{configurable:true,
      value:async data=>{window.__ekodiAgencyShared.push(String(data?.url||''));}});
  });
  await context.route('**/*',routeHandler=>{
    const request=routeHandler.request();
    let allowed=false;
    try{
      const url=new URL(request.url());
      allowed=url.origin===ORIGIN && SAFE_METHODS.has(request.method().toUpperCase());
    }catch{}
    if(!allowed){
      if(!SAFE_METHODS.has(request.method().toUpperCase())&&
        !isBlockedVisitBeacon(request.method(),request.url(),request.postData()||''))deniedWrites.push(request.method());
      return routeHandler.abort('blockedbyclient');
    }
    return routeHandler.continue();
  });
  try{
    // Query values are synthetic and never saved to evidence; the shared URL must drop them.
    const response=await page.goto(ORIGIN+AGENCY_PREFIX+'/'+route+SYNTHETIC_QUERY,
      {waitUntil:'domcontentloaded',timeout:40000});
    assert.equal(response?.status(),200,'Canonical agency page must load HTTP 200: '+route);
    await page.locator('[data-share-agency="current"]').waitFor({state:'visible'});
    const expectedTabs=route==='manage'?4:5;
    assert.equal(await page.locator('[role="tab"]').count(),expectedTabs,
      'Missing customer or operator tabs at '+route+' '+width+'px');
    for(const name of ROUTES){
      const link=page.locator('a[data-agency-link="'+name+'"]');
      assert.equal(await link.count(),1,'Missing canonical cross-link: '+name);
      assert.equal(await link.getAttribute('href'),AGENCY_PREFIX+'/'+name,
        'Cross-link must have a clean canonical path');
    }
    const overflow=await page.evaluate(()=>{
      const doc=document.documentElement;
      return Math.max(doc.scrollWidth,document.body.scrollWidth)-doc.clientWidth;
    });
    record.horizontalOverflowPx=overflow;
    assertThat(overflow<=2,'Horizontal page overflow at '+route+' width='+width+'px: '+overflow);
    await page.screenshot({path:path.join(outDir,route+'-'+width+'.png'),
      fullPage:false,animations:'disabled'});
    if(route==='manage'){
      record.initialPanel=await page.locator('[data-admin-tab][aria-selected="true"]')
        .getAttribute('data-admin-tab');
      assert.equal(record.initialPanel,'list');
      for(const name of ['review','settlement']){
        assert.equal(await page.locator('[data-admin-tab="'+name+'"]').isDisabled(),true,
          'Anonymous admin must not unlock '+name);
      }
      // AGENCY-ACCOUNT-LOGIN-001: signed-out visitors get the login link only; no shared-key field may return.
      await page.locator('#accountLogin').waitFor({state:'visible',timeout:10000});
      assert.equal(await page.locator('#adminKey, input[type="password"]').count(),0);
      assert.equal(await page.locator('#load').isVisible(),false);
      await page.locator('[data-admin-tab="readiness"]').click();
      assert.equal(await page.locator('[data-admin-panel="readiness"]').isVisible(),true);
      assert.equal(await page.locator('[data-admin-panel="list"]').isVisible(),false);
      await page.locator('[data-admin-tab="readiness"]').focus();
      await page.keyboard.press('Home');
      assert.equal(await page.locator('[data-admin-tab][aria-selected="true"]')
        .getAttribute('data-admin-tab'),'list');
      assert.equal(await page.locator('#findId').isVisible(),true);
      record.anonymousAdminTabsLocked=true;
    }else{
      record.initialPanel=await page.locator('[data-agency-tab][aria-selected="true"]')
        .getAttribute('data-agency-tab');
      assert.equal(record.initialPanel,route==='university'?'status':'apply');
      if(route==='university'){
        assert.equal(await page.locator('[data-agency-tab="apply"]').isVisible(),false);
        assert.equal(await page.locator('[data-agency-panel="status"]').isVisible(),true);
      }else if(route==='individual'){
        assert.equal(await page.locator('input[name="type"][value="individual"]').isChecked(),true);
        assert.equal(await page.locator('#organizationGroup').isVisible(),false);
      }
      for(const name of PUBLIC_PANELS){
        if(name==='apply'&&route==='university')continue;
        const tab=page.locator('[data-agency-tab="'+name+'"]');
        await tab.click();
        const selected=await tab.getAttribute('aria-selected');
        assert.equal(selected,'true','Tab failed to select: '+name+' '+route);
        assert.equal(await page.locator('[data-agency-panel="'+name+'"]').isVisible(),true,
          'Selected panel not visible: '+name+' '+route);
      }
      const guide=page.locator('[data-agency-tab="guide"]');
      await guide.focus();
      await page.keyboard.press('Home');
      assert.equal(await page.locator('[data-agency-tab][aria-selected="true"]')
        .getAttribute('data-agency-tab'),route==='university'?'flow':'apply');
    }
    record.keyboardNavigationVerified=true;
    for(const name of ['current','university']){
      await page.locator('[data-share-agency="'+name+'"]').click();
      await page.waitForFunction(count=>window.__ekodiAgencyShared?.length>=count,
        name==='current'?1:2,{timeout:5000});
    }
    const shared=await page.evaluate(()=>window.__ekodiAgencyShared.slice());
    assert.equal(shared.length,2,'Native Web Share shim should receive both actions');
    assertSafeAgencyShareUrl(shared[0],route);
    assertSafeAgencyShareUrl(shared[1],'university');
    record.shareUrlsChecked=2;
    assert.deepEqual(deniedWrites,[],'Browser canary must not issue any write HTTP requests');
    assert.deepEqual(pageErrors,[],'Agency page scripts must not crash');
    record.ok=true;
    return record;
  }finally{
    await context.close();
  }
}
export async function verifyAgencyNative({outDir='artifacts/ekodibiz-agency-native'}={}){
  const {chromium}=await import('playwright');
  await fs.mkdir(outDir,{recursive:true});
  const report={...agencyNativePlan(),checkedAt:new Date().toISOString(),ok:false,
    checks:[],errorCode:null};
  let browser;
  try{
    browser=await chromium.launch({headless:true,args:['--no-sandbox']});
    for(const width of WIDTHS)for(const route of ROUTES){
      report.checks.push(await inspectScreen(browser,route,width,outDir));
    }
    report.ok=true;
    return report;
  }catch(error){
    report.errorCode=String(error?.message||error).slice(0,300);
    throw error;
  }finally{
    if(browser)await browser.close();
    await fs.writeFile(path.join(outDir,'summary.json'),
      JSON.stringify(report,null,2)+'\n','utf8');
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  if(process.argv.includes('--plan'))process.stdout.write(JSON.stringify(agencyNativePlan())+'\n');
  else if(process.argv.includes('--run')){
    const dirArg=process.argv.find(x=>x.startsWith('--out='));
    verifyAgencyNative({outDir:dirArg?dirArg.slice('--out='.length):undefined})
      .then(r=>process.stdout.write(JSON.stringify({ok:r.ok,cases:r.checks.length,
        widths:r.viewportWidths,routes:r.routes})+'\n'))
      .catch(e=>{process.stderr.write('EKODIBIZ native canary FAILED: '+e.message+'\n');process.exitCode=1;});
  }else{
    process.stderr.write('Specify --plan or --run; no browser launches by default.\n');
    process.exitCode=2;
  }
}
