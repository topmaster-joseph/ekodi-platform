import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../prototypes/cgma-my.js',import.meta.url),'utf8');
const part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)));
const source="const WEEK='일월화수목금토';\n"+part('function dateLabel','\nasync function minutesFetch')+'\n'+part('const minutesShareTitle','\nconst shareMinutes').replaceAll('export ','');
const {memberShareText,memberMinutesLink}=new Function(source+'\nreturn {memberShareText,memberMinutesLink}')();
const item={id:'m-1',meetingDate:'2026-12-19',title:'총회 후 임원회의',summary:'공개 요약',body:'비공개 본문',attendees:'비공개 참석자',
  decisions:[{text:'가결 안건',status:'agreed'},{text:'논의 안건',status:'proposed'},{text:'보류 안건',status:'deferred'},{text:'이견 안건',status:'disputed'},{text:'둘째 결정',status:'agreed'}]};

test('정회원 공유 글에는 공개 요약과 「결정」 사항만 담긴다',()=>{
  const text=memberShareText(item);
  assert.match(text,/^\[청계면상인회\] 2026\. 12\. 19\. \(토\) 총회 후 임원회의 회의록/);
  assert.match(text,/공개 요약[\s\S]*■ 결정 사항\n1\. 가결 안건\n2\. 둘째 결정/);
  assert.doesNotMatch(text,/비공개|논의 안건|보류 안건|이견 안건/);
  assert.doesNotMatch(memberShareText({...item,decisions:[]}),/결정 사항/);
});
test('정회원 주소는 마이페이지 회의록 탭의 그 회의록을 연다',()=>{
  assert.equal(memberMinutesLink('m-1',{origin:'https://ekodi.kr',pathname:'/cgma/my/'}),'https://ekodi.kr/cgma/my/?tab=my-minutes&minutes=m-1');
  assert.match(js,/memberMinutes\(params\.get\('minutes'\)\|\|''\)/);
  assert.match(part('async function memberMinutes','\nfunction '),/if\(m\.id===openId\)list\.lastElementChild\.open=true/);
});
test('「정회원에게 공유」는 승인·공개된 회의록에서만 「임원에게 공유」 바로 옆에 보인다',()=>{
  assert.match(js,/btn\('임원에게 공유'[^\n]*\n  if\(item\?\.state==='approved'\)buttons\.append\(btn\('정회원에게 공유'/);
});
