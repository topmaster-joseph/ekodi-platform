import test from 'node:test';
import assert from 'node:assert/strict';
import {createCgmaDeliberationStorageAuthority,DELIBERATION_AUTHORITY_PATH} from '../cgma-deliberation-storage-authority.mjs';
const tenantId='c1b26bcc-05f8-4392-b665-ec5c44008e91';
const personId='11111111-1111-4111-8111-111111111111',authUserId='22222222-2222-4222-8222-222222222222',reviewer='33333333-3333-4333-8333-333333333333',store='44444444-4444-4444-8444-444444444444';
const user={authenticated:true,canonical:true,active:true,personId,authUserId};
const office={verified:true,tenantId,personId,authUserId,officeKey:'chair',permissionActive:true,active:true,chairAccountVerified:true};
const values=[['연번','가입일','업종','상호','성명','비고','상태','연락처','확인메모'],['1','','','fixture-store','fixture-name','','active','01000000000',''],['2','','','other','other','','active','01000000001','']];
const link={tenant:'cheonggye',state:'approved',person_id:personId,auth_user_id:authUserId,store_id:store,reviewer_id:reviewer,proof:'proof:1',roster_no:'1'};
const build=(s=user,l=link,rows=values,state='unlinked',decisions=[])=>createCgmaDeliberationStorageAuthority({session:async()=>s,joinStatus:async()=>({state}),joinDecisions:async()=>decisions,loadRows:async()=>rows,findLink:async()=>l,listLinks:async()=>l?[l]:[],proof:async r=>'proof:'+r.no,storeAllowed:async(id,row)=>id===store&&row.store==='fixture-store',targetActive:async()=>true});
const request=path=>new Request('https://storage.internal'+DELIBERATION_AUTHORITY_PATH+path);
test('verified account and exact active roster row grant only own member access',async()=>{
 let fn=build();assert.equal((await(await fn(request('/identity'))).json()).accountAllowed,true);
 assert.equal((await(await fn(request('/own-roster'))).json()).approvedActive,true);
 assert.equal((await fn(request('/roster'))).status,403);
 for(const l of [{...link,auth_user_id:reviewer},{...link,state:'revoked'},{...link,reviewer_id:authUserId}]){
  fn=build(user,l);assert.equal((await(await fn(request('/identity'))).json()).accountAllowed,false);
 }
 fn=build(user,link,[values[0],{...values[1],6:'inactive'}]);assert.equal((await(await fn(request('/own-roster'))).json()).approvedActive,false);
});
test('chair sees source coverage without pretending unlinked rows are people',async()=>{
 const fn=build({...user,office});
 const r=await fn(request('/roster'));assert.equal(r.status,200);
 const body=await r.json();assert.equal(body.activeRosterEntries,2);assert.equal(body.linkedRosterEntries,1);assert.equal(body.unlinkedRosterEntries,1);assert.deepEqual(body.personIds,[personId]);
 assert.equal(JSON.stringify(body).includes('fixture-name'),false);
});
test('officer and platform-admin cannot see complete roster; no session is denied',async()=>{
 assert.equal((await build({...user,office:{...office,officeKey:'secretary'}})(request('/roster'))).status,403);
 assert.equal((await build({...user,platformAdmin:true})(request('/roster'))).status,403);
 assert.equal((await build(null)(request('/identity'))).status,401);
});
test('new verified signup receipt is persistent without a roster re-claim; revocation blocks fallback',async()=>{
 const joined=build(user,null,[],'approved');
 assert.equal((await(await joined(request('/identity'))).json()).accountAllowed,true);
 assert.equal((await(await joined(request('/own-roster'))).json()).approvedActive,true);
 for(const state of ['blocked','unverified']){
  const fn=build(user,link,values,state);
  assert.equal((await(await fn(request('/identity'))).json()).accountAllowed,false);
  assert.equal((await(await fn(request('/own-roster'))).json()).approvedActive,false);
 }
});
test('chair counts newly approved accounts and never revives an explicitly blocked account',async()=>{
 const joined=build({...user,office},null,values,'approved',[{personId,state:'approved'}]);
 assert.deepEqual((await(await joined(request('/roster'))).json()).personIds,[personId]);
 const revoked=build({...user,office},link,values,'blocked',[{personId,state:'blocked'}]);
 assert.deepEqual((await(await revoked(request('/roster'))).json()).personIds,[]);
});
