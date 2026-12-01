// Native Chromium acceptance of the deployed volunteer page; no production mutations.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
const ORIGIN='https://ekodi.kr', ADMIN=ORIGIN+'/volunteer/admin';
const TOKEN='EKODI_LOCAL_ONLY_SYNTHETIC_VOLUNTEER_QA';
const OUTPUT='artifacts/volunteer-native';
const report={kind:'native-synthetic-ui',realGoogleLogin:false,productionWrites:0,profiles:[],passed:false};
await fs.mkdir(OUTPUT,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 for(const profile of [{name:'desktop',width:1440,height:900},{name:'mobile',width:390,height:844}]){
  for(const actor of ['guest','denied','operator']){
   const context=await browser.newContext({viewport:{width:profile.width,height:profile.height},isMobile:profile.name==='mobile',hasTouch:profile.name==='mobile',deviceScaleFactor:1,serviceWorkers:'block',locale:'ko-KR',acceptDownloads:true});
   const calls=[],entries=[],errors=[];
   let plannedIncome=0,plannedExpense=0;
   const snapshot=()=>{const income=13000+entries.filter(e=>!e.cancelled&&e.type==='income').reduce((n,e)=>n+e.amount,0),expense=entries.filter(e=>!e.cancelled&&e.type==='expense').reduce((n,e)=>n+e.amount,0);return {ok:true,configured:true,confirmed:13000,pending:26000,income,expense,balance:income-expense,plannedIncome,plannedExpense,entries};};
   if(actor!=='guest')await context.addInitScript(t=>{sessionStorage.setItem('ekodi-auth-token',t);window.EKODIMissionAuth={getToken:()=>t};},TOKEN);
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),method=req.method().toUpperCase(),bearer=req.headers().authorization||'';
    const reply=(body,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
    if(url.origin===ORIGIN&&url.pathname.startsWith('/volunteer/api/admin/')){
     if(actor!=='operator'||bearer!=='Bearer '+TOKEN)return reply({ok:false,error:'forbidden'},403);
     const body=req.postDataJSON();calls.push({path:url.pathname,action:body.action});
     assert.equal(body.campaign,'2026-coal-delivery');
     if(url.pathname.endsWith('/registrations'))return reply({ok:true,participants:[]});
     if(url.pathname.endsWith('/pledges'))return reply({ok:true,pledges:[{id:'qa-1',status:'confirmed',amount_krw:13000,confirmed_at:'2026-11-30T01:00:00Z'},{id:'qa-2',status:'pending',amount_krw:26000}]});
     if(!url.pathname.endsWith('/finance'))return reply({ok:false},404);
     const p=body.payload||{};
     if(body.action==='add'){assert.ok(p.requestId);if(!entries.some(e=>e.requestId===p.requestId))entries.push({...p,id:'fixture-'+entries.length,revision:1,cancelled:false});}
     else if(body.action==='edit'){const e=entries.find(e=>e.id===p.id);assert.equal(e.revision,p.revision);Object.assign(e,p,{revision:e.revision+1});}
     else if(body.action==='cancel'){const e=entries.find(e=>e.id===p.id);assert.equal(e.revision,p.revision);e.cancelled=true;e.revision++;}
     else if(body.action==='plan'){plannedIncome=p.income;plannedExpense=p.expense;}
     else assert.equal(body.action,'list');
     return reply(snapshot());
    }
    // Never transmit synthetic credentials or mutations to any real server.
    if(bearer.includes(TOKEN)||!['GET','HEAD','OPTIONS'].includes(method))return route.abort('blockedbyclient');
    return route.continue();
   });
   const page=await context.newPage();page.setDefaultTimeout(15000);
   page.on('pageerror',e=>errors.push(String(e.message).slice(0,180)));
   const response=await page.goto(ADMIN,{waitUntil:'domcontentloaded',timeout:30000});
   assert.equal(response?.status(),200);
   if(actor==='guest'){
    await page.locator('[data-admin-login]').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-admin-table]').isVisible(),false);
   }else if(actor==='denied'){
    await page.waitForFunction(()=>document.querySelector('[data-admin-status]').textContent.includes('권한'));
    assert.equal(await page.locator('[data-admin-table]').isVisible(),false);
   }else{
    await page.locator('[data-admin-tab="budget"]').click();
    await page.locator('[data-finance-controls]').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-applicant-section]').isVisible(),false);
    assert.equal(await page.locator('[data-pledge-section]').isVisible(),false);
    assert.equal(await page.locator('[data-finance-income]').textContent(),'13,000원');
    const form=page.locator('[data-finance-form]');
    await form.locator('[name="date"]').fill('2026-12-05');
    await form.locator('[name="category"]').selectOption('transport');
    await form.locator('[name="amount"]').fill('3000');
    await form.locator('[name="description"]').fill('QA transport fixture');
    await form.locator('[name="evidence"]').fill('QA-only');
    await form.locator('button[type="submit"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-finance-balance]').textContent==='10,000원');
    await page.locator('[data-finance-rows]').getByRole('button',{name:'수정',exact:true}).click();
    await form.locator('[name="amount"]').fill('4000');
    await form.locator('button[type="submit"]').click();
    await page.waitForFunction(()=>document.querySelector('[data-finance-balance]').textContent==='9,000원');
    page.once('dialog',d=>d.accept());
    await page.locator('[data-finance-rows]').getByRole('button',{name:'취소',exact:true}).click();
    await page.waitForFunction(()=>document.querySelector('[data-finance-balance]').textContent==='13,000원');
    const plan=page.locator('[data-finance-plan]');
    await plan.locator('[name="income"]').fill('50000');await plan.locator('[name="expense"]').fill('40000');
    const savedPlan=page.waitForResponse(r=>r.url().endsWith('/volunteer/api/admin/finance')&&r.request().postDataJSON()?.action==='plan'&&r.ok());
    await plan.locator('button[type="submit"]').click();await savedPlan;
    await page.waitForFunction(()=>!document.querySelector('[data-finance-plan] button[type=submit]').disabled);
    assert.equal(plannedIncome,50000);assert.equal(plannedExpense,40000);
    const download=page.waitForEvent('download');await page.locator('[data-finance-export]').click();const file=await download;
    assert.match(file.suggestedFilename(),/settlement\.csv$/);
    await page.locator('[data-admin-tab="pledges"]').click();
    assert.equal(await page.locator('[data-admin-pane="budget"]').isVisible(),false);
    assert.equal(await page.locator('[data-pledge-section]').isVisible(),true);
    await page.locator('[data-admin-tab="budget"]').click();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'horizontal overflow');
    await page.screenshot({path:OUTPUT+'/'+profile.name+'-operator-fixture.png',fullPage:true});
    assert.deepEqual(calls.filter(c=>c.path.endsWith('/finance')).map(c=>c.action),['list','add','edit','cancel','plan']);
    // Same protected records and accounting values in English, using a fresh rendering.
    await page.goto(ADMIN+'?lang=en',{waitUntil:'domcontentloaded'});
    await page.locator('[data-admin-table]').waitFor({state:'visible'});
    await page.locator('[data-admin-tab="budget"]').click();
    await page.locator('[data-finance-controls]').waitFor({state:'visible'});
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('[data-admin-tab="budget"]').textContent(),'Budget');
    assert.equal(await page.locator('[data-finance-income]').textContent(),'13,000 KRW');
    assert.equal(await page.locator('[data-finance-balance]').textContent(),'13,000 KRW');
    assert.equal(await page.locator('[data-finance-export]').textContent(),'Export settlement CSV');
    assert.equal(await page.locator('[name="category"] option[value="transport"]').textContent(),'Transport');
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'English operator horizontal overflow');
    await page.screenshot({path:OUTPUT+'/'+profile.name+'-operator-en-fixture.png',fullPage:true});
   }
   assert.equal(errors.length,0,actor+' '+profile.name+' uncaught JS: '+errors.join(';'));
   report.profiles.push({profile:profile.name,actor,passed:true,financeCalls:calls.filter(c=>c.path.endsWith('/finance')).length});
   await context.close();
  }
  // Public signup uses a separate empty browser context: no login, cookies or test token.
  const guest=await browser.newContext({viewport:{width:profile.width,height:profile.height},isMobile:profile.name==='mobile',hasTouch:profile.name==='mobile',locale:'ko-KR',serviceWorkers:'block'});
  const submissions=[];
  const campaignPath='/volunteer/api/campaigns/2026-coal-delivery/';
  await guest.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url()),method=req.method().toUpperCase();
   const reply=body=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
   if(url.origin===ORIGIN&&url.pathname===campaignPath+'status')return reply({ok:true,registration_open:true,applied_count:0,capacity:50,waitlist_count:0});
   if(url.origin===ORIGIN&&url.pathname===campaignPath+'apply'){
    assert.equal(method,'POST');assert.equal(req.headers().authorization,undefined);
    const data=req.postDataJSON();submissions.push(data);
    assert.equal(data.privacyConsent,true);
    return reply({ok:true,receiptId:data.mode==='volunteer'?'11111111-0000-4000-8000-000000000001':'22222222-0000-4000-8000-000000000002',participationStatus:data.mode==='volunteer'?'applied':'',pledgeStatus:data.mode==='pledge'?'pending':''});
   }
   if(!['GET','HEAD','OPTIONS'].includes(method)||req.headers().authorization)return route.abort('blockedbyclient');
   return route.continue();
  });
  const publicPage=await guest.newPage();publicPage.setDefaultTimeout(15000);
  await publicPage.goto(ORIGIN+'/volunteer?lang=en',{waitUntil:'domcontentloaded',timeout:30000});
  await publicPage.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await publicPage.locator('.volunteer-primary').textContent(),'Volunteer application');
  assert.ok((await publicPage.locator('.volunteer-primary').getAttribute('href')).includes('lang=en'));
  await publicPage.locator('.volunteer-primary').click();
  await publicPage.locator('[data-volunteer-form]').waitFor({state:'visible'});
  await publicPage.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await publicPage.locator('html').getAttribute('lang'),'en');
  assert.equal(await publicPage.locator('[data-v-i18n="guestNote"]').textContent(),'No login required. Only essential information is collected.');
  const publicResponse=await publicPage.goto(ORIGIN+'/volunteer/activities/2026-coal-delivery?lang=en',{waitUntil:'domcontentloaded',timeout:30000});
  assert.equal(publicResponse?.status(),200);
  await publicPage.locator('[data-volunteer-visual]').waitFor({state:'visible'});
  await publicPage.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await publicPage.locator('[data-activity-scene]').count(),5);
  assert.equal(await publicPage.locator('[data-v-i18n="scene_meet"]').textContent(),'Meet');
  assert.equal(await publicPage.locator('.volunteer-extended-story').getAttribute('open'),null);
  assert.ok(await publicPage.evaluate(()=>document.documentElement.scrollWidth-innerWidth<=2),'illustrated guide horizontal overflow');
  await publicPage.screenshot({path:OUTPUT+'/'+profile.name+'-illustrated-en.png',fullPage:true});
  await publicPage.locator('[data-v-apply-mode="volunteer"]').click();
  const application=publicPage.locator('[data-volunteer-form]'), submit=application.locator('button[type="submit"]');
  await application.locator('[name="name"]').fill('QA guest fixture');
  await application.locator('[name="phone"]').fill('0000000001');
  await application.locator('[name="privacyConsent"]').check();
  await submit.click();
  await publicPage.waitForFunction(()=>document.querySelector('[data-volunteer-form] [data-status]').textContent.includes('11111111'));
  assert.equal(await submit.isDisabled(),true);
  await publicPage.locator('[data-v-apply-mode="pledge"]').click();
  await application.locator('[name="bricks"]').fill('10');
  await submit.click();
  await publicPage.waitForFunction(()=>document.querySelector('[data-volunteer-form] [data-status]').textContent.includes('22222222'));
  assert.equal(await submit.isDisabled(),true);
  await publicPage.locator('[data-v-apply-mode="volunteer"]').click();
  assert.equal(await submit.isDisabled(),true);
  assert.match(await application.locator('[data-status]').textContent(),/11111111/);
  assert.match(await application.locator('[data-status]').textContent(),/Your volunteer application has been received/);
  assert.deepEqual(submissions.map(x=>[x.mode,x.partySize,x.bricks]),[['volunteer',1,0],['pledge',0,10]]);
  assert.equal(new URL(publicPage.url()).pathname,'/volunteer/activities/2026-coal-delivery');
  report.profiles.push({profile:profile.name,actor:'anonymous-applicant',passed:true,syntheticApplications:2});
  await guest.close();
 }
 report.passed=true;
}finally{await browser.close();await fs.writeFile(OUTPUT+'/report.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
