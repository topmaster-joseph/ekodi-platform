// CGMA-CHAIR-AGENDA-001 (2026-12-28 회장 지시): 안건 초안은 사이트관리 회의록 안의 회장 전용 탭.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleCgmaMinutes,minutesSession} from '../cgma-minutes-api.js';

function d1(){const sql=new DatabaseSync(':memory:');const st=(q,a=[])=>({bind:(...v)=>st(q,v),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...a).changes)}}),first:async()=>sql.prepare(q).get(...a)||null,all:async()=>({results:sql.prepare(q).all(...a)})});return {prepare:q=>st(q),batch:async l=>{const o=[];for(const s of l)o.push(await s.run());return o}}}
const WHO={chair:{email:'chair@x.kr',officer:true,approver:true,chair:true},admin:{email:'sec@x.kr',officer:true,approver:true,chair:false},member:{email:'m@x.kr',officer:false}};
function setup(){const env={DB:d1()};return async(who,method,path,body)=>{const r=await handleCgmaMinutes(new Request('https://ekodi.kr/s/cgma-minutes'+path,{method,body:body&&JSON.stringify(body)}),env,{base:'/s',json:(d,s=200)=>Response.json(d,{status:s}),session:async()=>({session:WHO[who]})});return{status:r.status,data:await r.json()}}}
const doc={meetingDate:'2026-12-28',title:'안건',body:'## 하나\n- 둘'};

test('회장은 초안을 쓰고 고치고 지운다',async()=>{
  const call=setup();const made=await call('chair','POST','/agendas',doc);
  assert.equal(made.status,201);const {id}=made.data.item;
  assert.equal((await call('chair','GET','/agendas')).data.items[0].body,doc.body);
  const put=await call('chair','PUT','/agendas/'+id,{...doc,title:'고침',version:1});
  assert.equal(put.data.item.title,'고침');assert.equal(put.data.item.version,2);
  assert.equal((await call('chair','PUT','/agendas/'+id,{...doc,version:1})).status,409);
  assert.equal((await call('chair','DELETE',`/agendas/${id}?version=1`)).status,409);
  assert.equal((await call('chair','DELETE',`/agendas/${id}?version=2`)).status,200);
  assert.equal((await call('chair','POST','/agendas',{...doc,body:' '})).status,400);
});
test('다른 임원·정회원에게는 초안이 가지 않고 회의록 목록에도 섞이지 않는다',async()=>{
  const call=setup();const {id}=(await call('chair','POST','/agendas',doc)).data.item;
  for(const who of ['admin','member'])for(const [m,p,b] of [['GET','/agendas'],['POST','/agendas',doc],['PUT','/agendas/'+id,{...doc,version:1}],['DELETE',`/agendas/${id}?version=1`]])assert.equal((await call(who,m,p,b)).status,403,who+m);
  const list=await call('admin','GET','');assert.equal(list.data.chair,false);assert.equal(list.data.items.length,0);
  assert.equal((await call('chair','GET','')).data.chair,true);
  assert.equal((await call('member','GET','/published')).data.items.length,0);
});
test('회장 판정은 최고관리자뿐이며 사이트 관리자 역할만으로는 되지 않는다',async()=>{
  const run=async active=>(await minutesSession(new Request('https://x/',{headers:{authorization:'Bearer a.b.c'}}),{},{json:(d,s)=>Response.json(d,{status:s}),workspaceSlugs:new Set(['cheonggye']),adminRoles:new Set(['tenant_admin']),adminSession:async()=>({}),supabaseJson:async p=>p.includes('/user')?{id:'u',email:'a@x.kr'}:[{tenant:'cheonggye',tenant_id:'t',authorization_role:'tenant_admin',platform_admin_active:active}]})).session.chair;
  assert.equal(await run(false),false);assert.equal(await run(true),true);
});
test('화면은 글자로만 넣고 초안 내용을 공개 파일에 담지 않는다',()=>{
  const js=readFileSync(new URL('../prototypes/cgma-my.js',import.meta.url),'utf8');
  const part=js.slice(js.indexOf('let minutesView='),js.indexOf('async function officerMinutes'));
  assert.doesNotMatch(part,/innerHTML/);assert.match(part,/회장만 볼 수 있습니다/);
});
