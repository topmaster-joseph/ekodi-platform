import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
  normalizeRegionalCommerceProgramContract,
  regionalCommerceProgramAdapterRequirements,
} from '../regional-commerce-program-contract.js';

test('Cheonggye Pass may use an external provider without provider ownership of the region',async()=>{
  const config=JSON.parse(await fs.readFile(new URL('../config/regional-commerce-programs.json',import.meta.url),'utf8'));
  const raw=config.programs.find(item=>item.id==='cheonggye-pass');
  const contract=normalizeRegionalCommerceProgramContract(raw);
  assert.equal(contract.regionId,'local:cheonggye');
  assert.equal(contract.publicName,'청계패스');
  assert.equal(contract.mode,'hybrid');
  assert.equal(contract.providerId,null);
  assert.equal(contract.providerReplaceable,true);
  assert.equal(contract.directDatabaseAccess,false);
  assert.equal(contract.credentials,'server-side-vault-only');
  assert.equal(contract.publicPath,'/cgpass');
  assert.equal(contract.adminPath,'/cgpass/admin');
  assert.equal(raw.regionalEntryPath,'/cheonggye/pass');
  assert.equal(raw.regionalAdminEntryPath,'/cheonggye/admin/pass');
  assert.equal(raw.initialOperatorId,'cgma');
  assert.equal(raw.rules.providerMayOwnRegionalIdentity,false);
  assert.equal(raw.rules.financialExecutionEnabledBeforeProviderApproval,false);
});

test('external adapter requirements avoid private database coupling',()=>{
  const contract=normalizeRegionalCommerceProgramContract({
    id:'sample-pass',
    regionId:'local:sample',
    publicName:'Sample Pass',
    mode:'external',
    providerId:'vendor-a',
    capabilities:['health','merchant-status','webhook-events'],
  });
  const requirements=regionalCommerceProgramAdapterRequirements(contract);
  assert.ok(requirements.required.includes('merchant-sync'));
  assert.ok(requirements.security.includes('no-direct-ekodi-database-access'));
  assert.ok(requirements.security.includes('idempotency-for-mutations'));
});


test('Cheonggye Pass routes are claimed before generic regional fallback',async()=>{
  const router=await fs.readFile(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(router,/regionalCommerceProgramFromPath\(url\.pathname\)/);
  assert.match(router,/regionalCommerceProgramFromLocalRoute\(localRegionRoute\)/);
  assert.match(router,/regionalCommerceProgramAdminPage/);
  assert.match(router,/regionalCommerceProgramPublicPage/);
  const manifest=JSON.parse(await fs.readFile(new URL('../deploy\/manifests\/shared-site.worker.json',import.meta.url),'utf8'));
  const urls=new Set(manifest.worker.requests.map(item=>item.url));
  assert.ok(urls.has('https://ekodi.kr/cgpass'));
  assert.ok(urls.has('https://ekodi.kr/cheonggyepass'));
  assert.ok(urls.has('https://ekodi.kr/cgpass/admin'));
  assert.ok(urls.has('https://ekodi.kr/cheonggyepass/admin'));
  assert.ok(urls.has('https://ekodi.kr/cheonggye/pass'));
  assert.ok(urls.has('https://ekodi.kr/cheonggye/admin/pass'));
  const passProbe=manifest.worker.requests.find(item=>item.url==='https://ekodi.kr/cgpass');
  assert.ok(passProbe);
  assert.deepEqual(passProbe.statuses,[200]);
  assert.ok(passProbe.forbid.includes('서비스 비공개'));
  assert.ok(passProbe.headerExpect.includes('x-ekodi-route: cgpass-public'));
  assert.equal(passProbe.expect.includes('외부 연동 준비'),false);
  assert.equal(passProbe.expect.includes('가맹점'),false);
});
