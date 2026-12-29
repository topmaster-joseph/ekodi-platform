import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isPass } from '../cgma-pass.js';
const js = await readFile(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const html = await readFile(new URL('../prototypes/cgma-my.html', import.meta.url), 'utf8');
test('청계패스는 마이페이지 바로 옆 탭이고 계정 줄의 흐린 링크는 없다', () => {
  assert.match(js, /tab\('my','마이페이지'\);\n  tab\('pass','청계패스'\);\n  tab\('store'/);
  assert.doesNotMatch(html, /my-quick/);
});
test('청계패스 메뉴는 모두 실제 청계패스 화면으로 가고, 정회원이 아니어도 열린다', () => {
  const menu = new Function('return ' + /PASS_MENU=Object\.freeze\((\[\[.*?\]\])\)/.exec(js)[1])();
  assert.deepEqual(menu.map(m => m[0]), ['쿠폰 고르기', '내 쿠폰', '내 매장 · 판매 확인']);
  for (const [, href] of menu) assert.ok(isPass(href), href);
  assert.match(js, /key:'my-pass',label:'청계패스',localPanel:'pass',always:true/);
});
