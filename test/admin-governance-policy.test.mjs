import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import constitution from '../governance/constitution/constitution.json' with {type:'json'};
import {sharedGovernancePolicy,adminGovernanceSnapshot,handleGovernancePolicy,GOVERNANCE_POLICY_PATH} from '../governance-policy-control.js';
import {adminMenuOrder,adminMenuTabs,getAdminMenuItem} from '../admin-menu-registry.js';

test('policy read model follows canonical version and shares only bounded fields',()=>{
 const shared=sharedGovernancePolicy(),admin=adminGovernanceSnapshot();
 assert.equal(shared.version,constitution.version);
 assert.equal(shared.subscription.subscriptionPortfolio.allowedKinds.length,11);
 assert.equal(shared.subscription.subscriptionPortfolio.freeAlwaysAvailable,true);
 assert.equal(shared.subscription.subscriptionPortfolio.mandatoryBundlesForbidden,true);
 for(const key of ['constitution','registry','membership'])assert.equal(Object.hasOwn(shared,key),false);
 assert.equal(admin.constitution.version,shared.version);
 assert.ok(shared.policyIndex.some(x=>x.id==='UNIVERSAL-AFFORDABLE-SERVICES-001'));
});
test('top flat administrator menu is super-admin only and unauthenticated reads are denied',async()=>{
 assert.equal(adminMenuOrder()[0],'governance-policy');
 assert.equal(getAdminMenuItem('governance-policy').superAdminOnly,true);
 assert.deepEqual(adminMenuTabs('governance-policy'),['governance-policy']);
 const response=await handleGovernancePolicy(new Request('https://ekodi.kr'+GOVERNANCE_POLICY_PATH),{DB:{}});
 assert.equal(response.status,401);
 assert.equal(await handleGovernancePolicy(new Request('https://ekodi.kr'+GOVERNANCE_POLICY_PATH,{method:'POST'}),{}),null);
});
test('governance view has seven tabs, authenticated no-store refresh and existing deployment wiring',()=>{
 const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
 const ui=read('admin-governance-policy.js');
 for(const tab of ['constitution','regulations','guidelines','principles','subscriptions','changes','collaboration'])assert.ok(ui.includes(tab+':'));
 assert.match(ui,/cache:'no-store'/);
 assert.match(ui,/60000/);
 assert.match(read('site-ai-desk.js'),/sharedGovernancePolicy\(\)/);
 for(const p of ['scripts/build.mjs','scripts/admin-performance-postbuild.mjs','site-worker.js'])assert.ok(read(p).includes('admin-governance-policy.js'));
});
