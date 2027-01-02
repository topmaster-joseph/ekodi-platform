// READING-SAMPLE-001: 저자가 공개를 승인한 『에코디언을 찾아서』 1장만 글과 AI 낭독으로 연다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const url=p=>new URL('../'+p,import.meta.url),text=p=>readFileSync(url(p),'utf8');
const sample=JSON.parse(text('culture-studio/reading/sample/ekodian-1.json')),html=text('culture-studio/reading/index.html'),js=text('culture-studio/reading/sample.js');
test('공개한 것은 1장뿐이고 본문은 처음부터 끝까지 한국어 그대로다',()=>{
  assert.deepEqual(readdirSync(url('culture-studio/reading/sample/')).sort(),['ekodian-1-female.mp3','ekodian-1-male.mp3','ekodian-1.json']);
  assert.equal(sample.title,'1장. “교회가 뭐예요?” 한 아이의 질문');assert.equal(sample.lines.length,38);
  assert.equal(sample.lines[0],'그 아이는 아주 태연하게 물었습니다.');assert.equal(sample.lines.at(-1),'내 월요일은 그 문장과 같은가?');
  for(const line of sample.lines)assert.doesNotMatch(line,/[A-Za-z]/);
});
test('두 목소리 모두 문장마다 시작 시각이 있고 시간 순서대로다',()=>{
  for(const name of ['female','male']){
    const {starts,duration}=sample.audio[name];assert.equal(starts.length,sample.lines.length);
    for(let i=1;i<starts.length;i++)assert.ok(starts[i]>starts[i-1]);assert.ok(duration>starts.at(-1)&&duration<300);
    assert.ok(readFileSync(url('culture-studio/reading/sample/ekodian-1-'+name+'.mp3')).length>400000);
    assert.ok(html.includes('data-voice="'+name+'"'));
  }
  assert.equal(sample.synthetic,true);assert.match(html,/에코디 AI 음성/);
});
test('추천 카드에서 바로 열리고, 이어 읽을 책으로 연결된다',()=>{
  assert.ok(text('culture-studio/community.js').includes("'/reading/?sample=ekodian-1',null,'1장 읽기·듣기'"));
  assert.match(html,/href="\/books\/ekodian\/">이어서 읽기/);assert.match(html,/reading\/sample\.js" type="module"/);
  assert.deepEqual([...html.matchAll(/data-speed="([\d.]+)"/g)].map(m=>m[1]),['0.5','1','1.5','2']);
  assert.doesNotMatch(js,/innerHTML|localStorage|https?:\/\//);
});
