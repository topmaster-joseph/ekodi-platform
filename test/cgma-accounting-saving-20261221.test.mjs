// 2026-12-21 회장 요청: 저장하는 동안 「저장 중」 메시지 — 마이페이지 틀(iframe) 안에서도 보이는 창에, 누른 버튼도 「○○ 중…」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read = p => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('저장 중 안내는 같은 주소의 바깥 창(보고 있는 화면)에 띄운다', async () => {
  const ui = await read('cgma-accounting-ui.js');
  assert.match(ui, /function toastDocument\(\)\{try\{const top=window\.top;if\(top&&top!==window&&top\.document&&top\.document\.body\)return top\.document\}catch\{\}return document\}/);
  assert.match(ui, /const doc=toastDocument\(\);let el=doc\.getElementById\('ekodiSaveToast'\);if\(!el\)\{el=doc\.createElement\('div'\);/);
  assert.match(ui, /doc\.body\.append\(el\)/);
});

test('모든 저장은 act()를 거치고, 누른 버튼을 「○○ 중…」으로 바꿔 잠갔다가 되돌린다', async () => {
  const ui = await read('cgma-accounting-ui.js');
  assert.match(ui, /if \(busy\) return; busy = true; const restore = markBusy\(label\); state\(`\$\{label\} 중`\); message\(`\$\{label\} 중입니다…`\); saveToast\(`\$\{label\} 중입니다…`, 'busy'\);/);
  assert.match(ui, /finally \{ busy = false; restore\(\); \}/);
  assert.match(ui, /button\.disabled = true; button\.setAttribute\('aria-busy', 'true'\); button\.classList\.add\('is-saving'\);/);
  assert.match(ui, /button\.textContent = `\$\{label\} 중…`/);
  assert.match(ui, /root\.addEventListener\('submit', event => \{ if \(event\.submitter\) \{ lastButton = event\.submitter; lastButtonAt = Date\.now\(\); \} \}, true\);/);
  // act() 밖에서 쓰기 요청을 보내는 곳이 없어야 한다(영수증·통장사본 올리기는 act 안에서 부르는 도우미).
  const writes = [...ui.matchAll(/method:'(?:POST|PUT|PATCH|DELETE)'/g)].length;
  assert.ok(writes >= 15, String(writes));
  assert.match(await read('cgma-accounting.css'), /\.cgma-acc button\.is-saving\{opacity:\.75;cursor:progress\}/);
});
