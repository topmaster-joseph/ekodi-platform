import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('MYPAGE-MEMBER-ONLY-001: 공방 「내 공방」 has only my requests; the staff desk renders inside 사이트관리',()=>{
  const app=read('experience/gongbang/app.js');
  assert.doesNotMatch(app,/<div id="gb-my"><\/div><div id="gb-staff"><\/div>/,'no staff box in the member view');
  assert.match(app,/document\.querySelector\('\[data-ekodi-mypage-panel="site"\]'\)/);
  assert.match(app,/if\(!Array\.isArray\(reqs\) && !Array\.isArray\(partners\)\) return;[^\n]*\n\s*const box = await staffHost\(\)/,'authority is checked before anything is drawn');
});

test('MYPAGE-MEMBER-ONLY-001: 동행 member pages carry no operator link',()=>{
  assert.doesNotMatch(read('sites/ekodi-singles/public/app.js'),/운영자 입금내역 관리/);
});
