import test from 'node:test';
import assert from 'node:assert/strict';
import {createRosterSelfService} from '../cgma-member-roster-self.mjs';
const person='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const reviewer='33333333-3333-4333-8333-333333333333';
const storeId='44444444-4444-4444-8444-444444444444';
const input={store:'시험 상가',name:'시험 회원',phone:'01000001234'};
const identity=id=>({authenticated:true,canonical:true,person_id:id,auth_user_id:id});
function setup(overrides={}){
  let rows=[{...input,no:'1'}],allow=true,limited=false,fail=false,grade='regular';
  const records=new Map();
  const proof=async v=>JSON.stringify([v.store,v.name,v.phone]);
  const store={
    async find(id){return records.get(id)},
    async pending(){return [...records.values()].filter(r=>r.state==='pending')},
    async submit(id,user,hash){if(limited)return 'limited';if(records.get(id)?.state==='approved')return 'already_approved';records.set(id,{tenant:'cheonggye',person_id:id,auth_user_id:user,updated_at:1,state:'pending',proof:hash,version:'v1'});return 'pending'},
    async approve(p){const old=records.get(p.personId);if(old?.state!=='pending'||old.version!==p.version||old.proof!==p.proof||[...records.values()].some(r=>r.state==='approved'&&r.proof===p.proof))return false;records.set(p.personId,{...old,state:'approved',roster_no:p.rosterNo,store_id:p.storeId,reviewer_id:p.reviewerId});return true}
  };
  const service=createRosterSelfService({identity:async r=>r,membershipGrade:async(who,record)=>who.auth_user_id===record.auth_user_id?grade:'review_required',normalize:v=>v?.store&&v?.name&&v?.phone?v:null,proof,store,rows:async()=>{if(fail)throw Error('offline');return rows},authorizeReviewer:async(_,who)=>who.person_id===reviewer,targetActive:async()=>true,resolveStore:async row=>row.store===input.store?storeId:null,storeAllowed:async(id,match)=>allow&&id===storeId&&match.store===input.store,...overrides});
  return {service,records,setRows:v=>rows=v,setAllow:v=>allow=v,setLimited:v=>limited=v,setFail:v=>fail=v,setGrade:v=>grade=v};
}
const approval=(p=person)=>({personId:p,storeId,version:'v1',reviewMethod:'registered_contact'});
test('anonymous and unverified identity denied',async()=>{const {service:s}=setup();assert.equal((await s.read(null)).status,401);assert.equal((await s.submit({authenticated:true,canonical:false},input)).status,401)});
test('known and unknown claim have uniform pending result',async()=>{const {service:s}=setup();assert.deepEqual(await s.submit(identity(person),input),await s.submit(identity(other),{...input,name:'없는 사람'}));assert.equal((await s.read(identity(person))).data.status,'review_pending')});
test('approved self only, linked login provider reuses person',async()=>{const {service:s}=setup();await s.submit(identity(person),input);assert.equal((await s.review(identity(reviewer),approval())).status,200);assert.deepEqual((await s.read({...identity(person),auth_user_id:other})).data,{status:'confirmed',membership:'review_required',profile:{storeId,...input}});assert.deepEqual((await s.read(identity(other))).data,{status:'verification_required'})});
test('ordinary applicant and self reviewer denied',async()=>{const {service:s}=setup();await s.submit(identity(person),input);assert.equal((await s.review(identity(person),approval())).status,403);assert.equal((await s.review(identity(reviewer),approval(reviewer))).status,400)});
test('stale version, duplicate claim, incorrect shop rejected',async()=>{const {service:s,setAllow}=setup();await s.submit(identity(person),input);assert.equal((await s.review(identity(reviewer),{...approval(),version:'old'})).status,409);setAllow(false);assert.equal((await s.review(identity(reviewer),approval())).status,409);setAllow(true);assert.equal((await s.review(identity(reviewer),approval())).status,200);await s.submit(identity(other),input);assert.equal((await s.review(identity(reviewer),approval(other))).status,409)});
test('current roster revalidation prevents revoked and duplicate identity projection',async()=>{const {service:s,setRows}=setup();await s.submit(identity(person),input);await s.review(identity(reviewer),approval());setRows([]);assert.equal((await s.read(identity(person))).data.status,'verification_required');setRows([{...input,no:'1'},{...input,no:'2'}]);assert.equal((await s.read(identity(person))).data.status,'verification_required')});
test('rate limit and provider outage fail closed',async()=>{const {service:s,setLimited,setFail}=setup();setLimited(true);assert.equal((await s.submit(identity(person),input)).status,429);setLimited(false);await s.submit(identity(person),input);await s.review(identity(reviewer),approval());setFail(true);assert.equal((await s.read(identity(person))).status,503)});

test('name and phone match alone is not reviewer attestation',async()=>{const {service:s}=setup();await s.submit(identity(person),input);assert.equal((await s.review(identity(reviewer),{...approval(),reviewMethod:'match_only'})).status,400)});

test('review queue requires scoped reviewer and masks member contact',async()=>{const {service:s}=setup();await s.submit(identity(person),input);await s.submit(identity(other),{...input,name:'없는 회원'});assert.equal((await s.queue(identity(person))).status,403);const r=await s.queue(identity(reviewer));assert.equal(r.status,200);assert.equal(r.data.items.length,2);assert.equal(r.data.items[0].phoneMasked,'010****1234');assert.ok(!('proof' in r.data.items[0]));assert.ok(!('phone' in r.data.items[0]));assert.equal(r.data.items[1].status,'review_required');});

test('approved link persists but effective dues grade follows the verified account and current fee record',async()=>{const {service:s,setGrade}=setup();await s.submit(identity(person),input);await s.review(identity(reviewer),approval());assert.equal((await s.read(identity(person))).data.membership,'regular');setGrade('associate');assert.equal((await s.read(identity(person))).data.membership,'associate');setGrade('regular');assert.equal((await s.read(identity(person))).data.membership,'regular');});

test('approved signup is linked without submitting a second roster claim',async()=>{
 const subject={store:input.store,name:input.name};
 const {service:s,records,setRows}=setup({joinStatus:async()=>({state:'approved',feeSubject:subject}),joinGrade:async()=> 'regular'});
 assert.deepEqual((await s.read(identity(person))).data,{status:'confirmed',membership:'regular',profile:{storeId,...input}});
 assert.equal(records.size,0);
 setRows([{...input,no:'1'},{...input,no:'2'}]);assert.equal((await s.read(identity(person))).data.status,'verification_required');
});
test('revoked signup never falls back to a legacy approved roster link',async()=>{
 const {service:s}=setup({joinStatus:async()=>({state:'blocked'})});
 await s.submit(identity(person),input);await s.review(identity(reviewer),approval());
 assert.deepEqual((await s.read(identity(person))).data,{status:'verification_required'});
});
