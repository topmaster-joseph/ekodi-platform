// EDU-LAB-OVERFLOW-20261213: 실습실 탭바(margin:0 -16px)가 모바일 운영 화면에서 390px 화면을 398px로 넓혀
// Education 운영 배포 검증(factchat-120m-mobile lab horizontal overflow)을 막았다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('lab column clips the full-bleed tab bar without breaking sticky', async () => {
  const css = await readFile(new URL('../education/study/live/live.css', import.meta.url), 'utf8');
  assert.match(css, /\.lv \.tabs-wrap\{position:sticky[^}]*margin:0 -16px/);
  assert.match(css, /\.lv \.lab\{overflow-x:clip\}/);
  assert.doesNotMatch(css, /\.lv \.lab\{[^}]*overflow-x:(hidden|auto|scroll)/, 'hidden/auto would create a scroll container and break sticky');
  const html = await readFile(new URL('../education/study/live/lab/index.html', import.meta.url), 'utf8');
  assert.match(html, /href="\.\.\/live\.css\?v=20261213-lab-clip"/);
});
