// CULTURE-STUDIO-002: 초안은 기기에 남고 서버로 나가지 않으며, 영화 화면에는 창작 탭이 없다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const text=p=>readFileSync(new URL('../culture-studio/'+p,import.meta.url),'utf8');
test('영화 화면에는 창작 스튜디오와 초안 탭이 없고 모임 탭만 있다',()=>{
  const html=text('cinema/index.html');
  assert.deepEqual([...html.matchAll(/data-tab="(\w+)"/g)].map(m=>m[1]),['meeting','talk','films','idea']);
  assert.doesNotMatch(html,/창작 스튜디오|나의 초안|id="view"/);
});
test('초안은 이 기기에 저장하고, 예전 초안을 옮기고, 통신하지 않는다',()=>{
  const js=text('app.js');
  assert.match(js,/localStorage\.setItem/);assert.match(js,/moveOld\(\)/);
  assert.doesNotMatch(js,/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|innerHTML/);
  for(const word of ['고치기','보내기','삭제'])assert.ok(js.includes("'"+word+"'"));
  for(const id of ['art','photo','stage'])assert.match(text(id+'/index.html'),/이 기기에만 저장/);
});
