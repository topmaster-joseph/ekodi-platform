import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('2026-12-12 detail activity sits inside the regular meeting 「내용」, not as a joint-event tag', async()=>{
  const s=await read('space/ekodimission-saturday.js');
  assert.match(s,/DETAIL_SATURDAYS=Object\.freeze\(\{'2026-12-12':'성탄축하 예배 및 행사 초대장 만들기'\}\)/);
  assert.doesNotMatch(s,/'2026-12-12':Object\.freeze\(\{tag:/,'no tag override for a regular Saturday');
  assert.match(s,/'세부활동 · '\+detailText/);
  assert.match(s,/scriptureRow\.before\(detailNode\)/);
  const css=await read('space/ekodimission.css');
  assert.match(css,/\.mission-saturday-detail\{/);
});

test('timeouts show a Korean message, retry once and keep an already rendered meeting', async()=>{
  const s=await read('space/ekodimission-saturday.js');
  assert.match(s,/error\?\.name==='TimeoutError'/);
  assert.match(s,/연결이 지연되어 다시 불러오고 있습니다\./);
  assert.match(s,/if\(rendered\)\{/);
  const p=await read('space/ekodimission-participation.js');
  assert.match(p,/slowError\(error\)\?'연결이 지연되고 있습니다/);
});

test('Saturday GET skips idempotent writes when the calendar is already current', async()=>{
  const s=await read('site-board-control.js');
  assert.match(s,/const SCHEMA_READY=new WeakSet\(\);/);
  assert.match(s,/if\(SCHEMA_READY\.has\(env\.DB\)\)return;/);
  assert.match(s,/AS has_until/);
  assert.match(s,/if\(need&&Number\(need\.has_until\)>0&&Number\(need\.stale\)===0&&Number\(need\.fix\)===0\)return;/);
});

test('Saturday title carries a live link that is inert outside the meeting window', async()=>{
  const s=await read('space/ekodimission-saturday.js');
  assert.match(s,/const LIVE_HREF='\/ekodimission\/live';/);
  assert.match(s,/from:start-10\*60e3,to:start\+150\*60e3/);
  assert.match(s,/live\.removeAttribute\('href'\);live\.setAttribute\('aria-disabled','true'\)/);
  assert.match(s,/'라이브 · 준비중'/);
  const css=await read('space/ekodimission.css');
  assert.match(css,/\.mission-saturday-live\.is-waiting\{[^}]*pointer-events:none/);
});
