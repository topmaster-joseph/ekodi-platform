// JOURNAL-PILL-TITLE-20261206: '저널 새 소식' 알림은 메인 왼쪽 타이틀(EKODI Control) 옆에 붙는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const src = fs.readFileSync(new URL('../admin-journal-inbox.js', import.meta.url), 'utf8');

test('알림은 임베드된 Control 타이틀(.topbar strong) 옆에 인라인으로 놓인다', () => {
  assert.match(src, /ekodiControlHomeFrame/);
  assert.match(src, /querySelector\('\.topbar strong'\)/);
  assert.match(src, /anchor\.appendChild\(pill\)/);
  assert.match(src, /INLINE_CSS = 'position:static;/);
});

test('패널은 알림과 같은 문서에서 알림 바로 아래 왼쪽 정렬로 열린다', () => {
  assert.match(src, /const doc = pill\.ownerDocument \|\| document;/);
  assert.match(src, /panel\.style\.left = /);
  assert.match(src, /doc\.body\.appendChild\(panel\)/);
});

test('타이틀이 없는 화면에서는 예전 오른쪽 위 고정 표시로 돌아간다', () => {
  assert.match(src, /FLOAT_CSS = 'position:fixed;top:12px;right:16px;/);
});

test('새 소식이 0건이면 숨김이 인라인 display 에 가려지지 않는다', () => {
  assert.doesNotMatch(src, /INLINE_CSS = '[^']*display:/);
});
