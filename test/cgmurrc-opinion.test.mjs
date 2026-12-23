import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { OPINION_API_PREFIX as P, OPINION_TOPICS, CLIENT_LIMIT, handleCgmurrcOpinions, hasPersonalData } from '../cgmurrc-opinion-api.js';

const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const NOW=Date.parse('2026-12-23T15:00:00+09:00');
function setup(){
  const db=new DatabaseSync(':memory:');db.exec(read('migrations/202612231500_cgmurrc_opinions.sql'));
  const st=(sql,p=[])=>({bind:(...a)=>st(sql,a),async first(){return db.prepare(sql).get(...p)??null},async all(){return {results:db.prepare(sql).all(...p)}},async run(){return db.prepare(sql).run(...p)}});
  const pushes=[];
  return {db,env:{DB:{prepare:s=>st(s)}},pushes,options:{now:()=>NOW,sendPush:async(_e,m)=>{pushes.push(m)},resolveAuthority:async()=>({ok:true,scope:'tenant',email:'admin@example.org'})}};
}
const req=(path,body,headers={})=>new Request('https://ekodi.kr'+P+path,body?{method:'POST',body:JSON.stringify(body),headers:{origin:'https://ekodi.kr','x-ekodi-intake-request':'1','cf-connecting-ip':'203.0.113.9',...headers}}:{});
const good=(extra={})=>({topic:'street380',stance:'improve',relation:'merchant',body:'담장 색을 조금 더 밝게 해 주세요.',submission_key:crypto.randomUUID(),...extra});

test('an opinion stays private until an administrator publishes it with a reply',async()=>{
  const {env,db,pushes,options}=setup();
  assert.equal((await handleCgmurrcOpinions(req('',good()),env,options)).status,201);
  let pub=await (await handleCgmurrcOpinions(req(''),env,options)).json();
  assert.equal(pub.total,1);assert.deepEqual(pub.opinions,[]);
  assert.equal(pushes.length,1);assert.doesNotMatch(JSON.stringify(pushes),/담장/);
  const adm=await (await handleCgmurrcOpinions(req('/admin'),env,options)).json();const id=adm.opinions[0].id;
  assert.equal((await handleCgmurrcOpinions(req('/admin',{action:'answer',id,reply:'설계사에 전달했습니다.',handling:'forwarded'}),env,options)).status,200);
  assert.equal((await handleCgmurrcOpinions(req('/admin',{action:'publish',id}),env,options)).status,200);
  pub=await (await handleCgmurrcOpinions(req(''),env,options)).json();
  assert.equal(pub.opinions[0].reply,'설계사에 전달했습니다.');assert.equal(pub.opinions[0].date,'2026-12-23');assert.equal('id' in pub.opinions[0],false);
  await handleCgmurrcOpinions(req('/admin',{action:'hold',id}),env,options);
  assert.equal((await (await handleCgmurrcOpinions(req(''),env,options)).json()).opinions.length,0);
  await handleCgmurrcOpinions(req('/admin',{action:'delete',id}),env,options);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM cgmurrc_opinions').get().n,0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM cgmurrc_opinion_audit').get().n,4);
});

test('invalid, personal, cross-origin and repeated submissions',async()=>{
  const {env,db,options}=setup();
  for(const bad of [{topic:'x'},{topic:'constructor'},{stance:''},{body:'짧다'},{body:'가'.repeat(1001)},{website:'x'},{name:'x'},{submission_key:'1'},{body:'제 번호는 010-1234-5678 입니다'}])
    assert.equal((await handleCgmurrcOpinions(req('',good(bad)),env,options)).status,400,JSON.stringify(bad).slice(0,50));
  assert.equal((await handleCgmurrcOpinions(req('',good(),{origin:'https://evil.example'}),env,options)).status,403);
  const same=good();
  assert.equal((await handleCgmurrcOpinions(req('',same),env,options)).status,201);
  assert.equal((await handleCgmurrcOpinions(req('',same),env,options)).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM cgmurrc_opinions').get().n,1);
  for(let i=1;i<CLIENT_LIMIT;i++)assert.equal((await handleCgmurrcOpinions(req('',good()),env,options)).status,201);
  assert.equal((await handleCgmurrcOpinions(req('',good()),env,options)).status,429);
  assert.equal((await handleCgmurrcOpinions(req('',good({body:'가'.repeat(1000)}),{'cf-connecting-ip':'203.0.113.10'}),env,options)).status,201);
  assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM cgmurrc_opinions').all())+JSON.stringify(db.prepare('SELECT * FROM cgmurrc_opinion_rate').all()),/203\.0\.113/);
});

test('personal data detection leaves ordinary numbers alone',()=>{
  for(const t of ['061-450-1234','01012345678','a@b.com','770101-1234567'])assert.equal(hasPersonalData(t),true,t);
  for(const t of ['사업비 250억원 2026-12-23','2027. 3. 착공, 437-3번지','1,950㎡'])assert.equal(hasPersonalData(t),false,t);
});

test('administrator API is closed without authority and asks for the exact action',async()=>{
  const {env,options}=setup();const seen=[];
  for(const [status,want] of [[401,401],[403,403],[503,503]]){
    const o={...options,resolveAuthority:async(_r,_e,x)=>{seen.push(x.accessAction);return {ok:false,status}}};
    assert.equal((await handleCgmurrcOpinions(req('/admin'),env,o)).status,want);
    assert.equal((await handleCgmurrcOpinions(req('/admin',{action:'delete',id:'x'}),env,o)).status,want);
  }
  assert.deepEqual(seen.slice(0,2),['read','delete']);
  assert.equal((await handleCgmurrcOpinions(req('/admin'),env,{...options,resolveAuthority:async()=>({ok:true,scope:'other'})})).status,403);
});

test('pages offer every topic, name no individual and ship no inline script',()=>{
  const html=read('prototypes/cgmurrc-opinion/index.html'),admin=read('prototypes/cgmurrc-opinion/admin.html');
  for(const [k,label] of Object.entries(OPINION_TOPICS))assert.ok(html.includes(`<option value="${k}">${label}</option>`),k);
  assert.doesNotMatch(html,/대표자<\/th>|01[016789]-\d{3,4}-\d{4}/);
  for(const page of [html,admin]){assert.equal((page.match(/<script\b/g)||[]).length,1);assert.match(page,/<script type="module" src="\/cgmurrc\/opinion\/(admin\/)?app\.js">/);}
  for(const f of ['app.js','admin.js'])assert.doesNotMatch(read('prototypes/cgmurrc-opinion/'+f),/innerHTML|localStorage/);
  assert.match(read('cgmurrc.html'),/href="\/cgmurrc\/opinion\/"/);
  const h=read('_headers');for(const p of ['/cgmurrc/opinion/\n','/cgmurrc/opinion/admin/*\n'])assert.match(h.slice(h.indexOf('\n'+p)).split('\n\n')[0],/script-src 'self'/);
});

test('home and opinion pages share one header, footer and chrome style, and generated pictures are labelled',()=>{
  const home=read('cgmurrc.html'),sub=read('prototypes/cgmurrc-opinion/index.html'),css=read('prototypes/cgmurrc-opinion/style.css');
  const part=(s,tag)=>s.slice(s.indexOf(`<${tag} class=`),s.indexOf(`</${tag}>`));
  for(const tag of ['header','footer'])assert.equal(part(sub,tag),part(home,tag));
  const chrome=s=>s.slice(s.indexOf('/* cgmurrc-chrome:start */'),s.indexOf('/* cgmurrc-chrome:end */'));
  assert.ok(chrome(css).length>500);assert.equal(chrome(css),chrome(home));
  for(const id of ['project','archive','about','organization','participate'])assert.ok(home.includes(`id="${id}"`),id);
  assert.equal((home.match(/<img /g)||[]).length,(home.match(/AI 생성 이미지<\/span>/g)||[]).length);
  for(const [,f] of home.matchAll(/\/cgmurrc\/img\/([\w-]+\.webp)/g))assert.ok(fs.statSync(new URL('../prototypes/cgmurrc-img/'+f,import.meta.url)).size<200000,f);
});

test('public minutes keep meeting content but no member name, contact or photo',()=>{
  const page=read('prototypes/cgmurrc-minutes/index.html'),home=read('cgmurrc.html');
  assert.equal((page.match(/<details id="m-2025/g)||[]).length,12);assert.equal((page.match(/<details id="m-2026/g)||[]).length,5);
  assert.doesNotMatch(page,/<img|<script|0\d{1,2}-\d{3,4}-\d{4}|drive\.google|docs\.google/);
  // 직함 앞뒤에 성명이 붙는 표기(예: "대표 홍길동", "홍길동 위원")를 막는다.
  assert.doesNotMatch(page,/(?:대표|부대표|감사|사무국장|센터장|팀장)[(: ]+[가-힣]{3}[),]/);
  for(const tag of ['header','footer'])assert.equal(page.slice(page.indexOf(`<${tag} class=`),page.indexOf(`</${tag}>`)),home.slice(home.indexOf(`<${tag} class=`),home.indexOf(`</${tag}>`)));
  assert.match(home,/href="\/cgmurrc\/minutes\/"/);
  assert.equal(fs.readFileSync(new URL('../prototypes/cgmurrc-minutes/rules-2024-12-18.pdf',import.meta.url)).subarray(0,5).toString(),'%PDF-');
});
