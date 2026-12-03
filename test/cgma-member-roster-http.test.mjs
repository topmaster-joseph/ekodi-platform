import test from 'node:test';
import assert from 'node:assert/strict';
import {handleRosterSelfHttp,ROSTER_SELF_PATH} from '../cgma-member-roster-http.mjs';
const url='https://ekodi.kr'+ROSTER_SELF_PATH;
const get=(headers={})=>new Request(url,{headers:{authorization:'Bearer fixture-token',...headers}});
const post=(body,headers={})=>new Request(url,{method:'POST',headers:{authorization:'Bearer fixture-token',origin:'https://ekodi.kr','content-type':'application/json',...headers},body});
const fixture={storeId:'fixture-shop',store:'시험 상가',name:'시험 회원',phone:'01000000000'};
function setup(){let calls=0;let submitted;const serviceFactory=async()=>{calls++;return {read:async()=>({status:200,data:{status:'confirmed',profile:{...fixture,privateNote:'do not leak'},rows:['private']}}),submit:async(_,p)=>{submitted=p;return {status:202,data:{status:'review_pending',candidate:'private'}}}}};return {options:{enabled:true,serviceFactory},calls:()=>calls,submitted:()=>submitted};}
test('disabled route, missing bearer, foreign origin, and methods never call service',async()=>{const s=setup();assert.equal((await handleRosterSelfHttp(get(),{...s.options,enabled:false})).status,503);assert.equal((await handleRosterSelfHttp(new Request(url),s.options)).status,401);assert.equal((await handleRosterSelfHttp(post('{}',{origin:'https://wrong.example'}),s.options)).status,403);assert.equal((await handleRosterSelfHttp(new Request(url,{method:'DELETE'}),s.options)).status,405);assert.equal(s.calls(),0);});
test('bounded JSON and minimal input projection',async()=>{const s=setup();assert.equal((await handleRosterSelfHttp(post('{}',{origin:''}),s.options)).status,403);assert.equal((await handleRosterSelfHttp(post('x'.repeat(4097)),s.options)).status,413);assert.equal((await handleRosterSelfHttp(post('[]'),s.options)).status,400);assert.equal((await handleRosterSelfHttp(post('{}',{'content-type':'text/plain'}),s.options)).status,415);const response=await handleRosterSelfHttp(post(JSON.stringify({...fixture,personId:'forged',role:'admin'})),s.options);assert.equal(response.status,202);assert.deepEqual(await response.json(),{status:'review_pending'});assert.deepEqual(s.submitted(),{store:fixture.store,name:fixture.name,phone:fixture.phone});});
test('confirmed GET projects only self-service fields and no-store',async()=>{const s=setup();const response=await handleRosterSelfHttp(get(),s.options);assert.match(response.headers.get('cache-control'),/no-store/);assert.deepEqual(await response.json(),{status:'confirmed',profile:fixture});});
test('adapter failures never expose details',async()=>{const response=await handleRosterSelfHttp(get(),{enabled:true,serviceFactory:async()=>{throw Error('private detail')}});assert.equal(response.status,503);assert.deepEqual(await response.json(),{status:'unavailable'});});

test('review HTTP route never returns proof or unmasked phone',async()=>{
 const url='https://ekodi.kr'+ROSTER_SELF_PATH+'/review';
 const request=new Request(url,{headers:{authorization:'Bearer fixture-token'}});
 const fixture={personId:'fixture-person',version:'v1',requestedAt:1,status:'candidate',rosterNo:'1',storeId:'fixture-shop',store:'시험 상가',name:'시험 회원',phoneMasked:'010****1234'};
 const response=await handleRosterSelfHttp(request,{enabled:true,serviceFactory:async()=>({queue:async()=>({status:200,data:{status:'review_queue',items:[{...fixture,proof:'private-proof',phone:'01000001234',auth_user_id:'private-id'}]}})})});
 assert.deepEqual(await response.json(),{status:'review_queue',items:[fixture]});
 const denied=await handleRosterSelfHttp(request,{enabled:true,serviceFactory:async()=>({queue:async()=>({status:403,data:{status:'forbidden',items:[fixture]}})})});
 assert.equal(denied.status,403);assert.deepEqual(await denied.json(),{status:'forbidden'});
});
test('review POST projects only the intended review fields',async()=>{
 const url='https://ekodi.kr'+ROSTER_SELF_PATH+'/review';
 const payload={personId:'fixture-person',storeId:'fixture-shop',version:'v1',reviewMethod:'in_person'};
 let submitted;
 const request=new Request(url,{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer fixture-token','content-type':'application/json'},body:JSON.stringify({...payload,role:'chair',proof:'forged'})});
 const response=await handleRosterSelfHttp(request,{enabled:true,serviceFactory:async()=>({review:async(_,p)=>{submitted=p;return {status:200,data:{status:'confirmed'}};}})});
 assert.equal(response.status,200);assert.deepEqual(submitted,payload);
});
