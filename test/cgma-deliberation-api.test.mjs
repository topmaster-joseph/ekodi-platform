import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {handleCgmaDeliberation,deliberationD1Store,cgmaDeliberationAuthority} from '../cgma-deliberation-api.js';
const root='https://ekodi.kr/cgma/my/deliberation-api';
const member={tenant:'cgma',verified:true,active:true,personId:'a',accountAllowed:true,fullMember:true};
const chair={...member,personId:'chair',office:'chair',officeVerified:true,chairAccountVerified:true};
const officer={...member,personId:'b',office:'planning',officeVerified:true};
const feedback={projects:[{project:'marketing',choice:'approve',priority:5}],comment:'fixture only'};
function fixture(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync(new URL('../migrations/202612161800_cgma_deliberation_2027.sql',import.meta.url),'utf8'));
 const db={prepare(q){const s=sqlite.prepare(q);return{bind(...args){return{first:async()=>s.get(...args),all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:s.run(...args).changes}})}}}}};
 const users={a:member,b:officer,c:chair,guest:{...member,personId:'guest',fullMember:false},global:{platformAdmin:true},foreign:{...member,tenant:'other'},impostor:{...chair,chairAccountVerified:false},revoked:{...member,active:false}};
 const store=deliberationD1Store(db),authority={resolveContext:async t=>users[t]??null,resolveRoster:async()=>({tenant:'cgma',verified:true,personIds:['a','b','chair'],asOf:'2026-12-16T00:00:00Z'})};
 const req=(token,path,body,origin)=>handleCgmaDeliberation(new Request(root+path,{method:body===undefined?'GET':'PUT',headers:{...(token?{authorization:'Bearer '+token}:{}),...(body!==undefined?{'content-type':'application/json'}:{}),...(origin?{origin}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),{authority,store});
 return {sqlite,store,req,users,authority};
}
test('default closed, requires verified authority and server roles',async()=>{
 assert.equal(cgmaDeliberationAuthority({}),null);
 assert.equal((await handleCgmaDeliberation(new Request(root+'/access'))).status,503);
 const {req}=fixture();
 assert.equal((await req(null,'/feedback')).status,401);
 for(const token of ['a','b','global','guest','foreign','impostor','revoked'])assert.equal((await req(token,'/plan')).status,403);
 for(const token of ['global','guest','foreign','revoked'])assert.equal((await req(token,'/feedback')).status,403);
 assert.equal((await req('a','/references')).status,403);
 assert.equal((await req('a','/feedback',{revision:0,value:feedback})).status,409);
 assert.equal((await req('a','/feedback',undefined,'https://other.invalid')).status,403);
});
test('chair opens survey, own revisions, conflict/history, no cross-member leaks',async()=>{
 const {req,sqlite,store}=fixture();const x=await(await req('c','/plan')).json();
 assert.equal(x.stats.responded,0);assert.equal(x.record,null);assert.match(x.defaultPlan.projects.find(p=>p.project==='marketing').reason,/미수렴/);assert.ok(x.defaultPlan.projects.find(p=>p.project==='marketing').activities);
 const plan={...x.defaultPlan,open:true};
 assert.equal((await req('c','/plan',{revision:0,value:plan})).status,200);
 const a=await req('a','/feedback',{revision:0,value:feedback});assert.equal(a.status,200);assert.match(a.headers.get('cache-control'),/no-store/);
 assert.equal((await req('a','/feedback',{revision:0,value:feedback})).status,409);
 assert.equal((await req('a','/feedback',{revision:1,value:{...feedback,comment:'updated'}})).status,200);
 const b=await(await req('b','/feedback')).json();assert.equal(b.record,null);assert.equal(b.summary,null);
 assert.equal(sqlite.prepare('SELECT count(*) n FROM cgma_delib_feedback_history').get().n,2);
 const result=await(await req('c','/plan')).json();assert.equal(result.stats.responded,1);assert.equal(result.responses[0].feedback.comment,'updated');assert.match(result.defaultPlan.projects.find(p=>p.project==='marketing').reason,/찬성 1/);assert.equal(result.defaultPlan.projects.find(p=>p.project==='marketing').decision,'draft');
 assert.equal((await req('c','/summary-publish',{revision:0,value:{}})).status,409);
 assert.equal((await req('c','/plan',{revision:1,value:{...plan,open:false}})).status,200);
 assert.equal((await req('a','/feedback',{revision:2,value:feedback})).status,409);
 assert.equal(await store.save('feedback','a',2,feedback,'a'),null,'atomic gate denies write after survey close');
});
test('expired survey closes atomically even if plan remains open',async()=>{
 const {req,store}=fixture();const x=await(await req('c','/plan')).json();
 const plan={...x.defaultPlan,open:true,deadline:'2020-01-01T00:00:00.000Z'};
 assert.equal((await req('c','/plan',{revision:0,value:plan})).status,200);
 assert.equal((await req('a','/feedback',{revision:0,value:feedback})).status,409);
 assert.equal(await store.save('feedback','a',0,feedback,'a'),null);
});
test('simulation isolated per user and no ledger write',async()=>{
 const {req,sqlite}=fixture();
 const input={existingMembers:50,newMembers:0,annualFee:60000,joiningFee:50000,paymentRate:9000,carry:1000,confirmedSponsorship:0,otherConfirmed:0,restrictedGrant:0,expenses:[]};
 assert.equal((await req('a','/simulation/base',{revision:0,value:input})).status,403);
 const r=await req('b','/simulation/base',{revision:0,value:input});assert.equal(r.status,200);assert.equal((await r.json()).record.value.result.dues,2700000);
 assert.equal((await(await req('c','/simulation/base')).json()).record,null);
 assert.equal(sqlite.prepare("SELECT count(*) n FROM sqlite_master WHERE name LIKE 'cgma_acc_%'").get().n,0);
});
test('revoked role cannot write after initial request authorization',async()=>{
 const {store}=fixture();const authority={resolveContext:async()=>({...chair,chairAccountVerified:false})};
 const r=await handleCgmaDeliberation(new Request(root+'/plan',{headers:{authorization:'Bearer x'}}),{store,authority});assert.equal(r.status,403);
});

test('no plan disclosure if chair account changes while feedback is read',async()=>{
 const {req,authority}=fixture();
 let calls=0;
 authority.resolveContext=async()=>({...chair,authUserId:++calls===1?'first':'second'});
 const result=await req('c','/plan');
 assert.equal(result.status,403);
 assert.deepEqual(await result.json(),{error:'FORBIDDEN'});
});

test('member bulletin excludes private fields, verifies roles, supports withdrawal and conflicts',async()=>{
 const {req}=fixture(),v={revision:0,value:{published:true,text:'sample',actor:'private'}};
 for(const id of ['meeting','amendment','result']){
  const path='/bulletin/'+id;
  for(const who of ['a','b','guest','foreign','global','impostor'])assert.equal((await req(who,path,v)).status,403);
  assert.equal((await req('c',path,v)).status,200);
  for(const who of ['guest','foreign','global','revoked'])assert.equal((await req(who,path)).status,403);
  assert.deepEqual((await (await req('a',path)).json()).record.value,{published:true,text:'sample'});
  assert.equal((await req('c',path,v)).status,409);
  assert.equal((await req('c',path,{revision:1,value:{published:false,text:'draft'}})).status,200);
  assert.equal((await (await req('a',path)).json()).record,null);
 }
});
test('budget snapshot excludes old carry and private details, distinguishes unknown and zero',async()=>{
 const {req,sqlite}=fixture(),path='/bulletin/estimate';
 sqlite.exec("CREATE TABLE cgma_acc_budget(year TEXT,direction TEXT,name TEXT,budget INTEGER,note TEXT); INSERT INTO cgma_acc_budget VALUES('2027','in','전년도 이월금',99,'private'),('2027','in','회비',10,''),('2027','out','운영비',20,''),('2026','out','기타',1,'')");
 const publish=(revision,carry)=>req('c',path,{revision,value:{published:true,carry}});
 assert.equal((await publish(0,-1)).status,400);
 assert.equal((await publish(0,null)).status,200);
 sqlite.exec("UPDATE cgma_acc_budget SET budget=30");
 const read=async()=> (await (await req('a',path)).json()).record.value.rows;
 assert.deepEqual(await read(),[{direction:'in',name:'전년도 이월금',amount:null},{direction:'in',name:'회비',amount:10},{direction:'out',name:'운영비',amount:20}]);
 assert.equal((await publish(1,0)).status,200);assert.equal((await read())[0].amount,0);
 assert.equal((await req('guest',path)).status,403);
});
