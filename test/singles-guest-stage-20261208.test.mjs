import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const surface=readFileSync(new URL('../singles-surface.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../sites/ekodi-singles/public/app.js',import.meta.url),'utf8');
test('공개 개통 후 비로그인 화면이 준비 중으로 보이지 않는다',()=>{
 assert.doesNotMatch(surface,/id="serviceStage">서비스 준비 중</);
 assert.match(surface,/id="serviceStage">연결 확인 중</);
 assert.doesNotMatch(app,/소개 공개 · 회원서비스 준비/);
 assert.match(app,/'공개 운영 · 로그인 후 이용'/);
});
