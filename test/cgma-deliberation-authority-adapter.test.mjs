import test from 'node:test';
import assert from 'node:assert/strict';
import {createDeliberationAuthorityAdapter} from '../cgma-deliberation-authority-adapter.js';
import {deliberationPermissions} from '../cgma-deliberation-core.js';
const tenantId='c1b26bcc-05f8-4392-b665-ec5c44008e91',personId='11111111-1111-4111-8111-111111111111',authUserId='22222222-2222-4222-8222-222222222222';
const id={authenticated:true,canonical:true,active:true,tenantId,personId,authUserId,accountAllowed:true};
const o={tenantId,personId,authUserId,officeKey:'chair',verified:true,permissionActive:true,active:true,chairAccountVerified:true};
const r={verified:true,tenantId,personId,authUserId,approvedActive:true,complete:true,activeRosterEntries:2,linkedRosterEntries:1,unlinkedRosterEntries:1,personIds:[personId,personId],asOf:'2026-12-16T00:00:00.000Z'};
const make=(identity=id,office=o,roster=r)=>createDeliberationAuthorityAdapter({identity:async()=>identity,office:async()=>office,roster:async()=>roster,now:()=>Date.parse(r.asOf)});
test('only verified active tenant account and independently bound chair can use plan',async()=>{
 assert.deepEqual(deliberationPermissions(await make().resolveContext('fixture')),{feedback:true,budget:true,plan:true});
 for(const v of [{...o,authUserId:personId},{...o,permissionActive:false},{...o,active:false},{...o,verified:false}])assert.equal(deliberationPermissions(await make(id,v).resolveContext('fixture')).plan,false);
 assert.equal(deliberationPermissions(await make({...id,accountAllowed:false,platformAdmin:true}).resolveContext('fixture')).plan,false);
 assert.equal(deliberationPermissions(await make({...id,tenantId:'foreign'}).resolveContext('fixture')).feedback,false);
});
test('ordinary member needs approved active roster match; officer is independent',async()=>{
 assert.deepEqual(deliberationPermissions(await make(id,null).resolveContext('fixture')),{feedback:true,budget:false,plan:false});
 assert.equal(deliberationPermissions(await make(id,null,{...r,approvedActive:false}).resolveContext('fixture')).feedback,false);
 assert.equal(deliberationPermissions(await make(id,{...o,officeKey:'secretary'}).resolveContext('fixture')).plan,false);
 await assert.rejects(make(id,o,{...r,authUserId:personId}).resolveContext('fixture'));
});
test('chair-only full-roster denominator rejects partial, stale or foreign result',async()=>{
 assert.deepEqual((await make().resolveRoster('fixture')).personIds,[personId]);
 assert.equal((await make().resolveRoster('fixture')).coverage.unlinkedRosterEntries,1);
 for(const v of [{...r,complete:false},{...r,asOf:'2020-01-01T00:00:00.000Z'},{...r,tenantId:'foreign'}])await assert.rejects(make(id,o,v).resolveRoster('fixture'));
 await assert.rejects(make(id,null).resolveRoster('fixture'));
});

test('same person cannot switch login accounts during a chair roster read',async()=>{
 for(const switchAt of [2,3]){
  let calls=0;
  const account=()=>calls>=switchAt?personId:authUserId;
  const adapter=createDeliberationAuthorityAdapter({
   identity:async()=>{calls++;return {...id,authUserId:account()}},
   office:async()=>({...o,authUserId:account()}),roster:async()=>({...r,authUserId:account()}),
   now:()=>Date.parse(r.asOf)
  });
  await assert.rejects(adapter.resolveRoster('fixture'),/identity_changed|chair_revoked/);
 }
});
