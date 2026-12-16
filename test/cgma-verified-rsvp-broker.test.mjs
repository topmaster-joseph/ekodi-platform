import test from 'node:test';import assert from 'node:assert/strict';
import {submitCgmaVerifiedRsvp,readCgmaMaterials} from '../supabase/functions/membership-api/cgma-verified-rsvp.mjs';
const user='10000000-0000-4000-8000-000000000001',person='20000000-0000-4000-8000-000000000001',store='30000000-0000-4000-8000-000000000001';
const payload={choice:'참석',publishedRevision:7,participationType:'self',storeId:store,name:'시험 회원',phone:'010-0000-1234'};
const request=(p=payload,headers={})=>new Request('https://example.invalid/membership-api/cgma-assembly-2026-rsvp',{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer test-token','content-type':'application/json',...headers},body:JSON.stringify(p)});
function setup(overrides={}){const writes=[],reads=[];const deps={enabled:true,userId:user,now:()=>1700000000000,identity:async()=>({authenticated:true,canonical:true,auth_user_id:user,person_id:person}),roster:async token=>{reads.push(token);return {status:'confirmed',membership:'regular',profile:{storeId:store}}},write:async p=>{writes.push(p);return {data:{ok:true}}},...overrides};return {deps,writes,reads}}
test('server uses canonical identity and fresh roster, not caller role or person',async()=>{const s=setup();const r=await submitCgmaVerifiedRsvp(request({...payload,person:'forged',verifiedAt:'forged',role:'officer'}),s.deps);assert.equal(r.data.status,'saved');assert.deepEqual(s.writes[0],{p_user:user,p_person:person,p_choice:'참석',p_store:store,p_name:'시험 회원',p_phone:'01000001234',p_published_revision:7,p_verified_at:'2023-11-14T22:13:20.000Z'});assert.deepEqual(s.reads,['Bearer test-token']);});
test('disabled or foreign origin cannot invoke privileged write',async()=>{const s=setup({enabled:false});assert.equal((await submitCgmaVerifiedRsvp(request(),s.deps)).http,503);const a=setup();assert.equal((await submitCgmaVerifiedRsvp(request(payload,{origin:'https://wrong.example'}),a.deps)).http,403);assert.equal(a.writes.length,0);});
test('unlinked, mismatch, stale identity and nonself do not save',async()=>{for(const roster of [{status:'verification_required'},{status:'confirmed',profile:{storeId:'30000000-0000-4000-8000-000000000002'}}]){const s=setup({roster:async()=>roster});assert.equal((await submitCgmaVerifiedRsvp(request(),s.deps)).http,409);assert.equal(s.writes.length,0)}const a=setup({identity:async()=>({authenticated:true,canonical:false})});assert.equal((await submitCgmaVerifiedRsvp(request(),a.deps)).http,401);const b=setup();assert.equal((await submitCgmaVerifiedRsvp(request({...payload,participationType:'proxy'}),b.deps)).http,400);assert.equal(b.writes.length,0);});
test('decline requires verified identity but stores no contact or shop',async()=>{const s=setup();assert.equal((await submitCgmaVerifiedRsvp(request({...payload,choice:'불참'}),s.deps)).data.status,'saved');assert.equal(s.reads.length,0);assert.equal(s.writes[0].p_name,null);assert.equal(s.writes[0].p_phone,null);assert.equal(s.writes[0].p_store,null);});
test('database conflicts are stable and internal messages never leak',async()=>{for(const [message,status] of [['store_already_registered','store_already_registered'],['secret detail','unavailable']]){const s=setup({write:async()=>({error:{message}})});const r=await submitCgmaVerifiedRsvp(request(),s.deps);assert.deepEqual(r.data,{status});}});
test('malformed and oversized requests fail closed',async()=>{const s=setup();assert.equal((await submitCgmaVerifiedRsvp(request({...payload,name:'x'.repeat(5000)}),s.deps)).http,400);assert.equal((await submitCgmaVerifiedRsvp(request({...payload,publishedRevision:'7'}),s.deps)).http,400);assert.equal(s.writes.length,0);});

const materialRequest=(origin='https://ekodi.kr')=>new Request('https://example.invalid/membership-api/cgma-assembly-2026-materials',{headers:{origin,authorization:'Bearer test-token'}});
test('materials require fresh canonical identity and confirmed membership',async()=>{
 let n=0;const read=async()=>{n++;return {data:{status:'withheld'}}};
 for(const roster of [{status:'review_pending'},{status:'verification_required'}]){
  const s=setup({roster:async()=>roster,read});assert.equal((await readCgmaMaterials(materialRequest(),s.deps)).http,403);
 }
 const a=setup({enabled:false,read});assert.equal((await readCgmaMaterials(materialRequest(),a.deps)).http,503);
 const b=setup({read});assert.equal((await readCgmaMaterials(materialRequest('https://other.example'),b.deps)).http,403);assert.equal(n,0);
 assert.deepEqual((await readCgmaMaterials(materialRequest(),b.deps)).data,{status:'withheld'});assert.equal(n,1);
});
test('materials delivery projects only approved snapshot fields',async()=>{
 let args;const progress=[{period:'test',title:'report',detail:'detail'}],budgetLines=[{item:'test',basis:'fixture',qty:1,unit:5,amount:5}];
 const s=setup({read:async p=>{args=p;return {data:{status:'released',publishedRevision:7,agenda:[{time:'15:00',kind:'보고',title:'fixture',detail:'detail',private:'hidden'}],materials:{progress:progress.map(x=>({...x,private:'hidden'})),budgetLines:budgetLines.map(x=>({...x,private:'hidden'})),budgetTotal:5,private:'hidden'}}}}});
 assert.deepEqual((await readCgmaMaterials(materialRequest(),s.deps)).data,{status:'released',publishedRevision:7,agenda:[{time:'15:00',kind:'보고',title:'fixture',detail:'detail'}],materials:{progress,budgetLines,budgetTotal:5}});
 assert.deepEqual(args,{p_user:user,p_person:person,p_verified_at:'2023-11-14T22:13:20.000Z'});
});

test('agenda-only delivery does not leak unreleased financial materials',async()=>{const s=setup({read:async()=>({data:{status:'agenda_only',publishedRevision:7,agenda:[{time:'15:00',kind:'보고',title:'fixture',detail:'detail'}],materials:{budgetTotal:999}}})});assert.deepEqual((await readCgmaMaterials(materialRequest(),s.deps)).data,{status:'agenda_only',publishedRevision:7,agenda:[{time:'15:00',kind:'보고',title:'fixture',detail:'detail'}]});});

test('new applicant fee and account review conflicts do not become a successful RSVP',async()=>{for(const message of ['membership_fees_unconfirmed','membership_approval_required']){const s=setup({write:async()=>({error:{message}})});const result=await submitCgmaVerifiedRsvp(request(),s.deps);assert.equal(result.http,409);assert.deepEqual(result.data,{status:message});}});

test('associate or unavailable dues proof never grants attendance or member materials',async()=>{
 for(const membership of ['associate','review_required',undefined]){
  const s=setup({roster:async()=>({status:'confirmed',membership,profile:{storeId:store}}),read:async()=>{throw Error('unexpected read')}});
  assert.equal((await submitCgmaVerifiedRsvp(request(),s.deps)).http,409);assert.equal(s.writes.length,0);
  assert.equal((await readCgmaMaterials(materialRequest(),s.deps)).http,403);
 }
});
