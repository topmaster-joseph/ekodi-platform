// READING-HOME-001: 에코디독서는 ekodi.kr/reading 한 곳이고, 나눔은 영화와 같은 원장을 책별로 나눠 쓴다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeCulturePreview} from '../culture-preview-route.js';
import {FILM_TALKS} from '../cinema-talk.js';
import {TOPICS,topicById,createMeetingState,toggleMeeting,tickMeeting,changeMeetingStage,formatFacilitatorGuide,formatMeetingNotes} from '../culture-studio/reading/topics.js';
const text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),html=text('culture-studio/reading/index.html');
const env={DB:{prepare:()=>({all:async()=>({results:[]})})},ASSETS:{fetch:async request=>new Response(new URL(request.url).pathname)}};

test('/reading 은 열리고 검색되며, 다른 문화예술 시범 화면은 계속 검색에서 빠진다',async()=>{
  const reading=await routeCulturePreview(new Request('https://ekodi.kr/reading?topic=plague'),env);
  assert.deepEqual([reading.status,await reading.text(),reading.headers.get('x-robots-tag')],[200,'/_sites/culture/reading/',null]);
  assert.match((await routeCulturePreview(new Request('https://ekodi.kr/cinema/'),env)).headers.get('x-robots-tag'),/noindex/);
  assert.match(html,/rel="canonical" href="https:\/\/ekodi\.kr\/reading\/"/);assert.doesNotMatch(html,/noindex/);
});
test('모든 문화예술 화면의 메뉴에서 영화 바로 옆에 독서가 있다',()=>{
  for(const id of ['culture','art','photo','cinema','reading','stage'])assert.match(text('culture-studio/'+id+'/index.html'),/>영화<\/a><a href="\/reading\/"[^>]*>독서<\/a>/);
  assert.match(text('culture-studio/culture/index.html'),/class="tile reading"/);
});
test('탭과 화면이 짝을 이루고, 나눔 질문은 서버가 받는 질문과 같다',()=>{
  const tabs=[...html.matchAll(/data-tab="(\w+)"/g)].map(m=>m[1]);
  assert.deepEqual(tabs,['meeting','talk','books','idea','tools']);
  for(const id of tabs){assert.ok(html.includes('data-static-panel="'+id+'"'));assert.ok(html.includes('aria-controls="reading-'+id+'"')&&html.includes('id="reading-'+id+'"'))}
  for(const page of ['cinema','reading']){
    const source=text('culture-studio/'+page+'/index.html'),key=source.match(/data-talk="([^"]+)"/)[1];
    assert.deepEqual([...source.matchAll(/data-question="(\w+)"/g)].map(m=>m[1]),[...FILM_TALKS[key]]);
  }
  assert.match(html,/첫 모임 준비 중/);
});
test('진행 도구: 시간은 눌러야 흐르고 메모는 밖으로 보내지 않는다',()=>{
  for(const topic of TOPICS)assert.equal(topic.stages.reduce((n,s)=>n+s.min,0),topic.duration);
  const topic=topicById('plague'),start=createMeetingState(topic);
  assert.equal(tickMeeting(start,9e9).secondsLeft,600);
  const ended=tickMeeting(toggleMeeting(start,0),600000);
  assert.deepEqual([ended.secondsLeft,ended.running],[0,false]);
  assert.equal(changeMeetingStage(ended,topic,2).secondsLeft,1500);
  assert.match(formatFacilitatorGuide(topic),/^에코디독서/);assert.match(formatMeetingNotes(topic,'경청',0,'질문'),/경청/);
  assert.doesNotMatch(text('culture-studio/reading/tools.js'),/fetch\(|localStorage|sessionStorage|innerHTML/);
});
