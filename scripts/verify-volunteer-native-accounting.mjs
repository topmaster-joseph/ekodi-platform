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
   }
   assert.equal(errors.length,0,actor+' '+profile.name+' uncaught JS: '+errors.join(';'));
   report.profiles.push({profile:profile.name,actor,passed:true,financeCalls:calls.filter(c=>c.path.endsWith('/finance')).length});
   await context.close();
  }
 }
 report.passed=true;
}finally{await browser.close();await fs.writeFile(OUTPUT+'/report.json',JSON.stringify(report,null,2));}
console.log(JSON.stringify(report));
