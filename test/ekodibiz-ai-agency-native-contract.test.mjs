import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {agencyNativePlan,assertSafeAgencyShareUrl,isBlockedVisitBeacon,ORIGIN,AGENCY_PREFIX,ROUTES,WIDTHS}
  from '../scripts/verify-ekodibiz-ai-agency-native.mjs';

test('agency native plan covers every canonical route and responsive width without credentials',()=>{
  const plan=agencyNativePlan();
  assert.equal(plan.origin,'https://ekodi.kr');
  assert.deepEqual(plan.routes,['apply','university','individual','manage']);
  assert.deepEqual(plan.viewportWidths,[320,390,768,1366,1440]);
  assert.equal(plan.cases,20);
  assert.equal(plan.readOnly,true);
  assert.equal(plan.externalAuth,false);
  assert.equal(plan.paymentActions,false);
  assert.equal(plan.adminMutations,false);
  assert.ok(!('adminKey' in plan));
});

test('canonical share validation rejects receipts, fragments, credentials, redirects and other origins',()=>{
  for(const route of ROUTES){
    assert.equal(assertSafeAgencyShareUrl(ORIGIN+AGENCY_PREFIX+'/'+route,route),true);
    for(const bad of [
      ORIGIN+AGENCY_PREFIX+'/'+route+'?receiptToken=SYNTHETIC',
      ORIGIN+AGENCY_PREFIX+'/'+route+'#adminKey',
      'https://evil.invalid'+AGENCY_PREFIX+'/'+route,
      'http://ekodi.kr'+AGENCY_PREFIX+'/'+route,
      ORIGIN+AGENCY_PREFIX+'/admin',
      ORIGIN+AGENCY_PREFIX+'/'+route+'/',
    ])assert.throws(()=>assertSafeAgencyShareUrl(bad,route));
  }
  assert.throws(()=>assertSafeAgencyShareUrl(ORIGIN+AGENCY_PREFIX+'/apply','unknown'));
});

test('only the exact anonymous visit beacon is exempt from the no-write rule',()=>{
  const body=JSON.stringify({sid:'x',site_id:'biz',site_path:'ekodibiz',surface:'public'});
  const url=ORIGIN+'/api/telemetry/visit';
  assert.equal(isBlockedVisitBeacon('POST',url,body),true);
  for(const [method,target,data] of [['PUT',url,body],['POST',url+'?a=1',body],['POST',ORIGIN+'/api/telemetry/visits',body],
    ['POST',ORIGIN+'/ekodibiz/api/ai-agency/applications',body],['POST','https://evil.invalid/api/telemetry/visit',body],
    ['POST',url,JSON.stringify({sid:'x',email:'a@b.c'})],['POST',url,''],['POST',url,'not json']])
    assert.equal(isBlockedVisitBeacon(method,target,data),false,method+' '+target);
});

test('native agency browser proof is isolated and read-only, no form or payment actions',async()=>{
  const script=await readFile(new URL('../scripts/verify-ekodibiz-ai-agency-native.mjs',import.meta.url),'utf8');
  for(const marker of ['SAFE_METHODS','GET','HEAD','OPTIONS','serviceWorkers:', 'acceptDownloads:false',
    'data-agency-tab','data-admin-tab','__ekodiAgencyShared','horizontalOverflowPx',
    'keyboardNavigationVerified','agencyNativePlan','assertSafeAgencyShareUrl']){
    assert.ok(script.includes(marker),'Missing browser safety or behavior proof: '+marker);
  }
  assert.doesNotMatch(script,/\.fill\(|\.submit\(|\.check\(|\.pressSequentially\(|evaluate\(.*fetch\(/,
    'This fixture must never submit personal data or purchase actions');
  assert.deepEqual(WIDTHS,[320,390,768,1366,1440]);
});

test('existing EKODIBIZ guarded release owns a separate native proof job after production',async()=>{
  const workflow=await readFile(new URL('../.github/workflows/deploy-ekodibiz.yml',import.meta.url),'utf8');
  for(const path of ['scripts/verify-ekodibiz-ai-agency-native.mjs',
    'test/ekodibiz-ai-agency-native-contract.test.mjs']){
    assert.equal(workflow.split("- '"+path+"'").length,3,
      'Native harness paths must trigger BOTH pull request and main validation: '+path);
  }
  assert.match(workflow,/verify-agency-native:\n    needs: deploy-production/);
  assert.match(workflow,/needs\.deploy-production\.result == 'success'/);
  assert.match(workflow,/runs-on: ubuntu-24\.04/);
  assert.match(workflow,/playwright@1\.55\.1/);
  assert.match(workflow,/npx playwright install --with-deps chromium/);
  assert.match(workflow,/node scripts\/verify-ekodibiz-ai-agency-native\.mjs --run/);
  assert.match(workflow,/upload-artifact@v4/);
  assert.doesNotMatch(workflow,/AGENCY_LIVE_ENABLED\s*=\s*true/);
});

test('native canary follows the account-login operator page, not the retired shared key',async()=>{
  const [canary,html]=await Promise.all(['../scripts/verify-ekodibiz-ai-agency-native.mjs','../ekodibiz/ai-agency-admin.html']
    .map(p=>readFile(new URL(p,import.meta.url),'utf8')));
  for(const id of ['accountLogin','load'])assert.ok(canary.includes("'#"+id+"'")&&html.includes('id="'+id+'"'),id);
  assert.doesNotMatch(canary,/#adminKey'\)/);
  assert.doesNotMatch(html,/id="adminKey"/);
});
