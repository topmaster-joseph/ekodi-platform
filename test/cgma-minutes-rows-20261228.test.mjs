import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const js=readFileSync(new URL('../prototypes/cgma-my.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../prototypes/cgma-my.html',import.meta.url),'utf8');
const part=(a,b)=>js.slice(js.indexOf(a),js.indexOf(b,js.indexOf(a)));

test('회의록은 임원·정회원 화면 모두 한 줄 펼침 목록이다',()=>{
  assert.match(part('function minutesRow','async function memberMinutes'),/el\('details',\{class:'my-min-item'\},el\('summary'/);
  assert.match(part('async function memberMinutes','\nfunction '),/minutesRow\(m,m\.kind/);
  const officer=part('async function officerMinutes','\nfunction editor');
  assert.match(officer,/minutesRow\(m,state/);
  assert.match(officer,/itemRows\.get\(openId\)/);
  assert.match(officer,/close:\(\)=>\{row\.open=false\}/);
  assert.doesNotMatch(js,/my-min-row/);
});
test('한 줄 높이와 휴대폰 입력 글자 크기를 지킨다',()=>{
  assert.match(html,/\.my-min-item>summary\{[^}]*min-height:42px/);
  assert.match(html,/\.my-min-field input,[^{]*\{min-height:40px!important;[^}]*font-size:16px/);
});
