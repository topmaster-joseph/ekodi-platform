// CINEMA-TALK-001: 나눔 답은 올리는 즉시 모두에게 보이고, 쓴 사람과 운영자만 내릴 수 있다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';
import {handleFilmTalk} from '../cinema-talk.js';
const A='a'.repeat(32),B='b'.repeat(32),text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function world(){
  const raw=new DatabaseSync(':memory:');
  const prepare=sql=>{let args=[];const run=()=>{const s=raw.prepare(sql);return /^\s*SELECT/i.test(sql)?{results:s.all(...args)}:{success:true,meta:{changes:Number(s.run(...args).changes)}}};
    const st={bind(...v){args=v.map(x=>x===undefined?null:x);return st},async run(){return run()},async first(){return raw.prepare(sql).get(...args)??null},async all(){return run()}};return st};
  const DB={prepare,async batch(list){const out=[];for(const s of list)out.push(await s.run());return out}};
  raw.exec('CREATE TABLE admins(email TEXT,role TEXT);CREATE TABLE admin_google_accounts(email TEXT,role TEXT,status TEXT)');
  const env={DB,CONTROL_API:{fetch:async()=>new Response('{}',{status:401})}};
  const make=(method,{code='',body,query='',origin='https://ekodi.kr',auth=''}={})=>new Request('https://ekodi.kr/mission/board/api/film-talk?film=the-way-home'+query,{method,
    headers:{...(method==='GET'?{}:{origin}),...(code?{'x-ekodi-talk-code':code}:{}),...(auth?{authorization:auth}:{}),...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)});
  const call=async(method,o)=>{const r=await handleSiteBoardRequest(make(method,o),env);return {status:r.status,data:await r.json()}};
  return {raw,env,make,call};
}
const say=(message,nickname='은혜')=>({question:'memory',nickname,message});

test('한 사람이 쓰면 다른 사람 목록에 바로 보이고 기기 코드는 나가지 않는다',async()=>{
  const {raw,call}=world();
  assert.deepEqual((await call('GET',{code:B})).data.items,[]);
  const made=await call('POST',{code:A,body:say('외할머니요')});
  assert.equal(made.status,201);assert.equal(made.data.items[0].mine,true);
  const seen=(await call('GET',{code:B})).data;
  assert.deepEqual([seen.items[0].message,seen.items[0].mine],['외할머니요',false]);
  assert.doesNotMatch(JSON.stringify(seen),/code|hash|aaaa/);
  assert.notEqual(raw.prepare('SELECT code_hash h FROM ekodi_film_talk').get().h,A);
  assert.equal((await call('POST',{code:A,body:say('외할머니요')})).data.items.length,1,'같은 글을 다시 보내도 하나만 남는다');
});
test('공감은 한 기기에서 한 번만 센다',async()=>{
  const {call}=world(),id=(await call('POST',{code:A,body:say('어머니')})).data.items[0].id;
  await call('POST',{code:B,body:{heart:id,on:true}});
  const twice=(await call('POST',{code:B,body:{heart:id,on:true}})).data.items[0];
  assert.deepEqual([twice.hearts,twice.hearted],[1,true]);
  assert.equal((await call('POST',{code:B,body:{heart:id,on:false}})).data.items[0].hearts,0);
});
test('남의 글은 못 지우고, 본인은 지우고, 운영자는 가린다',async()=>{
  const {raw,env,make,call}=world(),id=(await call('POST',{code:A,body:say('선생님')})).data.items[0].id;
  assert.equal((await call('DELETE',{code:B,query:'&id='+id})).status,403);
  const log=[],ctx={actor:async()=>({authenticated:true,manage:true}),audit:async(...a)=>log.push(a)};
  assert.equal((await (await handleFilmTalk(make('GET',{query:'&manage=1',auth:'Bearer x'}),env,ctx)).json()).canHide,true);
  assert.equal((await (await handleFilmTalk(make('DELETE',{code:B,query:'&id='+id}),env,ctx)).json()).items.length,0);
  assert.equal(log[0][0],'film.talk.hide');assert.equal(raw.prepare('SELECT status s FROM ekodi_film_talk').get().s,'hidden');
  const own=(await call('POST',{code:A,body:say('아버지')})).data.items[0].id;
  assert.equal((await call('DELETE',{code:A,query:'&id='+own})).data.items.length,0);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM ekodi_film_talk').get().n,1);
});
test('연락처·링크·빈 글·다른 출처·도배를 막는다',async()=>{
  const {call}=world();
  for(const [body,error] of [[say('010-1234-5678로 주세요'),'private_text'],[say('https://x.kr'),'private_text'],[say(' '),'invalid_message'],[say('a'.repeat(501)),'invalid_message'],[say('<b>'),'invalid_message'],[say('네',''),'invalid_nickname'],[{...say('네'),question:'x'},'question_not_found']])
    assert.equal((await call('POST',{code:A,body})).data.error,error);
  assert.equal((await call('POST',{code:A,body:say('네'),origin:'https://x.kr'})).status,403);
  assert.equal((await call('POST',{body:say('네')})).data.error,'device_code_required');
  for(let i=0;i<12;i++)assert.equal((await call('POST',{code:A,body:say('글 '+i)})).status,201);
  assert.equal((await call('POST',{code:A,body:say('글 13')})).status,429);
});
test('영화 나눔과 책 나눔은 서로 섞이지 않는다',async()=>{
  const {env,call}=world();await call('POST',{code:A,body:say('영화 이야기')});
  const book=(method,body)=>handleSiteBoardRequest(new Request('https://ekodi.kr/mission/board/api/film-talk?film=book-ai-progress-poverty',{method,headers:{origin:'https://ekodi.kr','x-ekodi-talk-code':B,'content-type':'application/json'},body:body&&JSON.stringify(body)}),env);
  assert.deepEqual((await (await book('GET')).json()).items,[]);
  assert.equal((await book('POST',{question:'memory',nickname:'하늘',message:'책'})).status,400);
  assert.equal((await book('POST',{question:'share',nickname:'하늘',message:'책 이야기'})).status,201);
  assert.deepEqual((await call('GET',{code:A})).data.items.map(i=>i.message),['영화 이야기']);
});
test('머리글: MY EKODI 없이 공통 로그인 표시가 오른쪽 자리에 들어간다',()=>{
  for(const id of ['culture','art','photo','cinema','reading','stage']){
    const html=text('culture-studio/'+id+'/index.html');
    assert.doesNotMatch(html,/MY EKODI/);
    assert.match(html,/<header data-ekodi-auth-header="native">.*<div class="account" data-ekodi-header-actions><\/div><\/div><nav/);
    assert.ok(html.includes('src="/shell/unified-user-auth.js"'));
  }
  assert.doesNotMatch(text('culture-studio/cinema/talk.js'),/innerHTML/);
  assert.match(text('culture-studio/cinema/index.html'),/<input id="talk-name" required aria-required="true"/);
});
