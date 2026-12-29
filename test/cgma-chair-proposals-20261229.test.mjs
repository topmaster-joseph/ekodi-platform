// CGMA-CHAIR-PROPOSAL-001 (2026-12-29 회장 지시): 기관별 제안서 초안은 회장만 보고, 기관 이름·본문은 공개 코드에 두지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleCgmaMinutes} from '../cgma-minutes-api.js';

const js=readFileSync(new URL('../prototypes/cgma-my.js',import.meta.url),'utf8');
function d1(){const sql=new DatabaseSync(':memory:');const st=(q,a=[])=>({bind:(...v)=>st(q,v),run:async()=>({meta:{changes:Number(sql.prepare(q).run(...a).changes)}}),first:async()=>sql.prepare(q).get(...a)||null,all:async()=>({results:sql.prepare(q).all(...a)})});return {prepare:q=>st(q),batch:async l=>{const o=[];for(const s of l)o.push(await s.run());return o}}}
const WHO={chair:{email:'chair@x.kr',officer:true,approver:true,chair:true},admin:{email:'sec@x.kr',officer:true,approver:true,chair:false},member:{email:'m@x.kr',officer:false}};
function setup(){const env={DB:d1()};return async(who,method,path,body)=>{const r=await handleCgmaMinutes(new Request('https://ekodi.kr/s/cgma-minutes'+path,{method,body:body&&JSON.stringify(body)}),env,{base:'/s',json:(d,s=200)=>Response.json(d,{status:s}),session:async()=>({session:WHO[who]})});return{status:r.status,data:await r.json()}}}
const doc={agency:'가 기관',meetingDate:'2026-12-29',title:'제안',body:'## 하나\n- 둘'};
const fn=(name,...deps)=>{const at=js.indexOf(`export function ${name}(`);const end=js.indexOf('\n}',at),line=js.indexOf('\n',at);const src=js.slice(at,js.slice(at,line).trimEnd().endsWith('}')?line:end+2).replace('export ','');return new Function(...deps,`${src};return ${name}`)};

test('회장은 기관별 제안서를 등록 순서대로 보고 고치고 지운다',async()=>{
  const call=setup();const {id}=(await call('chair','POST','/proposals',doc)).data.item;
  assert.equal((await call('chair','POST','/proposals',{...doc,agency:'나 기관'})).status,201);
  assert.deepEqual((await call('chair','GET','/proposals')).data.items.map(i=>i.agency),['가 기관','나 기관']);
  const put=await call('chair','PUT','/proposals/'+id,{...doc,title:'고침',version:1});
  assert.equal(put.data.item.title,'고침');assert.equal(put.data.item.version,2);
  assert.equal((await call('chair','PUT','/proposals/'+id,{...doc,version:1})).status,409);
  assert.equal((await call('chair','DELETE',`/proposals/${id}?version=1`)).status,409);
  assert.equal((await call('chair','DELETE',`/proposals/${id}?version=2`)).status,200);
  for(const bad of [{agency:' '},{body:' '},{title:''},{meetingDate:'x'}])assert.equal((await call('chair','POST','/proposals',{...doc,...bad})).status,400);
});
test('임원·정회원은 제안서를 볼 수도 바꿀 수도 없고 안건·회의록에도 섞이지 않는다',async()=>{
  const call=setup();const {id}=(await call('chair','POST','/proposals',doc)).data.item;
  for(const who of ['admin','member'])for(const [m,p,b] of [['GET','/proposals'],['POST','/proposals',doc],['PUT','/proposals/'+id,{...doc,version:1}],['DELETE',`/proposals/${id}?version=1`]])assert.equal((await call(who,m,p,b)).status,403,who+m);
  assert.equal((await call('admin','GET','')).data.items.length,0);
  assert.equal((await call('chair','GET','/agendas')).data.items.length,0);
  assert.equal((await call('member','GET','/published')).data.items.length,0);
});
test('메뉴는 최고관리자에게만 보인다',()=>{
  assert.match(js,/if\(data\?\.platformAdmin\)found\.push\(CHAIR_PROPOSALS\)/);
  assert.equal(js.match(/found\.push\([^)]*CHAIR_PROPOSALS/g).length,1);
});
test('화면은 글자로만 넣고 기관 이름을 공개 코드에 적지 않는다',()=>{
  const part=js.slice(js.indexOf('// 기관별 제안서(2026-12-29'),js.indexOf('async function officerMinutes'));
  assert.doesNotMatch(part,/innerHTML/);assert.match(part,/회장만 볼 수 있습니다/);
  assert.doesNotMatch(part,/은행|농협|신협|무안군|목포대/);
});
test('링크로 받은 묶음은 형식이 맞는 것만 채우고, 구글 문서 주소만 링크로 바꾼다',()=>{
  const read=fn('proposalsFromHash')();const pack=o=>'#proposals='+Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.deepEqual(read(pack([{a:'가',d:'2026-12-29',t:'제목',b:'본문'},{a:'',d:'2026-12-29',t:'x',b:'y'},{a:'나',d:'어제',t:'x',b:'y'}])),[{agency:'가',meetingDate:'2026-12-29',title:'제목',body:'본문'}]);
  assert.deepEqual(read('#proposals=%%%'),[]);assert.deepEqual(read(pack({a:1})),[]);
  const parts=fn('docLinkParts')();
  assert.deepEqual(parts('원본 https://docs.google.com/document/d/a/edit'),[{text:'원본 '},{href:'https://docs.google.com/document/d/a/edit'}]);
  assert.deepEqual(parts('https://evil.example/docs.google.com/'),[{text:'https://evil.example/docs.google.com/'}]);
});
