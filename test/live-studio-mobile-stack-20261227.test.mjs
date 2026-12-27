// LIVE-STUDIO-MOBILE-STACK-001 (2026-12-27 소유자 지시): 휴대폰에서는 방송 영상 아래에 설정을 둔다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const css=readFileSync(new URL('../tenant-live.css',import.meta.url),'utf8');
test('데스크톱 사이트 폭의 휴대폰도 한 줄 배치를 쓴다',()=>{
  const wide=css.slice(css.lastIndexOf('@media(min-width:901px) and (pointer:coarse) and (orientation:portrait)'));
  assert.match(wide,/#studioView#studioView\{grid-template-columns:minmax\(0,1fr\)/);
  assert.match(wide,/\.compact-panel\{zoom:1\.7\}/);
  // PC용 2단 규칙보다 뒤에 있어야 이긴다.
  assert.ok(css.indexOf('minmax(0,460px) minmax(0,390px)')<css.length-wide.length);
});
test('바뀐 스타일을 바로 받도록 주소 버전을 올린다',()=>{
  assert.match(readFileSync(new URL('../tenant-live-page.js',import.meta.url),'utf8'),/tenant-live\.css\?v=\$\{assetVersion\}-stack1/);
});
