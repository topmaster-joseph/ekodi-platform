// CULTURE-COMMUNITY-001: 문화예술 분야마다 추천·감상·토론·아이디어를 받고, 아이디어는 운영자에게 알린다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {FILM_TALKS,handleFilmTalk} from '../cinema-talk.js';
import {notifyCultureIdea} from '../culture-idea-notice.js';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const PAGES={art:'culture-studio/art',photo:'culture-studio/photo',cinema:'culture-studio/cinema',reading:'culture-studio/reading',stage:'culture-studio/stage',culture:'culture-studio/culture',music:'music-studio',publishing:'publishing'};
function world(){
  const raw=new DatabaseSync(':memory:'),sent=[];
  const prepare=sql=>{let a=[];const st={bind(...v){a=v;return st},async run(){if(/^\s*SELECT/i.test(sql))return {results:raw.prepare(sql).all(...a)};return {meta:{changes:Number(raw.prepare(sql).run(...a).changes)}}},async first(){return raw.prepare(sql).get(...a)??null}};return st};
  const DB={prepare,async batch(l){const o=[];for(const s of l)o.push(await s.run());return o}};
  const post=(field,body,code='a')=>handleFilmTalk(new Request('https://ekodi.kr/mission/board/api/film-talk?film=field-'+field,{method:'POST',headers:{origin:'https://ekodi.kr','content-type':'application/json','x-ekodi-talk-code':code.repeat(32)},body:JSON.stringify({nickname:'이웃',...body})}),{DB},{actor:async()=>null,audit:async()=>{},notify:async(...v)=>sent.push(v)});
  return {post,sent};
}
test('여덟 화면이 모두 자기 분야의 추천과 아이디어를 받고, 서버에도 그 분야가 있다',()=>{
  for(const [id,dir] of Object.entries(PAGES)){
    const html=text(dir+'/index.html');
    assert.ok(html.includes('data-talk="field-'+id+'"'),id);
    assert.match(html,/data-community="[^"]*idea/);
    assert.ok(html.indexOf('/_sites/culture/community.js')<html.indexOf('/_sites/culture/cinema/talk.js'),id+' 불러오는 순서');
    assert.deepEqual([...FILM_TALKS['field-'+id]],['pick','feel','debate','idea']);
  }
  for(const id of ['art','photo','stage'])assert.deepEqual([...text(PAGES[id]+'/index.html').matchAll(/data-tab="(\w+)"/g)].map(m=>m[1]),['picks','talk','idea','studio','drafts']);
  assert.doesNotMatch(text('culture-studio/community.js'),/innerHTML|fetch\(/);
});
test('분야끼리 글이 섞이지 않고, 아이디어만 운영자에게 알리며 10분에 한 번만 알린다',async()=>{
  const {post,sent}=world();
  assert.equal((await post('art',{question:'pick',message:'세한도를 추천합니다'})).status,201);
  assert.equal(sent.length,0);
  assert.equal((await post('art',{question:'idea',message:'마을 벽화를 그려요'})).status,201);
  assert.equal((await post('art',{question:'idea',message:'작은 전시도 좋아요'},'b')).status,201);
  const other=await (await post('music',{question:'idea',message:'합창단을 만들어요'})).json();
  assert.deepEqual(other.items.map(i=>i.message),['합창단을 만들어요']);
  assert.deepEqual(sent,[['art','마을 벽화를 그려요'],['music','합창단을 만들어요']]);
  assert.equal((await post('art',{question:'memory',message:'없는 질문'})).status,400);
});
test('아이디어 알림은 문자를 쓰지 않고, 준비가 안 되면 조용히 넘어간다',async()=>{
  let called=0;await notifyCultureIdea({DB:{}},'art','글',async()=>{called++});
  assert.equal(called,0);
  assert.match(text('culture-idea-notice.js'),/sms:false/);
});
test('출판 첫 화면: 탭 안의 구역을 공용 접기 장치가 다시 숨기지 않는다',()=>{
  const html=text('publishing/index.html');
  assert.match(html,/<html [^>]*data-ekodi-progressive-home="off"/);
  assert.equal([...html.matchAll(/data-pub-tab="/g)].length,4);
  assert.match(text('shell/shell.js'),/progressive-home|ekodiProgressiveHome/);
});
