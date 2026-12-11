import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('2026-12-12 Saturday shows the Christmas invitation detail activity without a joint link', async()=>{
  const s=await readFile(new URL('../space/ekodimission-saturday.js',import.meta.url),'utf8');
  assert.match(s,/'2026-12-12':Object\.freeze\(\{tag:'토요모임 · 세부활동: 성탄축하 예배 및 행사 초대장 만들기'/);
  assert.match(s,/예레미야애가 3:19-39 「주의 긍휼이 아침마다 새로우니」/);
  assert.match(s,/if\(special\?\.href&&!root\.querySelector\('\[data-mission-saturday-joint-link\]'\)\)/);
  assert.match(s,/'2026-12-05':Object\.freeze\(\{tag:'토요모임 · 연탄 나눔 봉사',href:'\/volunteer\/activities\/2026-coal-delivery'/);
});
