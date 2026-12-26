import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// LEDGER-ROW-LIST-001(2026-12-27 소유자 지시): 휴대폰에서도 원장·명부는 내역 하나가 가로 한 줄이다.
const ui = readFileSync(new URL('../sheet-ledger-admin-ui.js', import.meta.url), 'utf8');
test('휴대폰 목록은 주요 칸만 한 줄로, 나머지 칸과 수정·삭제는 펼친 줄에 둔다', () => {
  assert.match(ui, /\['일자','구분','후원자·항목','금액'\]/);
  assert.match(ui, /\['이름','구분','상태','연락처'\]/);
  assert.match(ui, /class:'sla-more'/);
  assert.match(ui, /'aria-expanded':String\(open\)/);
  assert.match(ui, /\.sla-lean\{table-layout:fixed/);
  assert.match(ui, /!state\.editing&&!body\.querySelector\('\.sla-add\[open\]'\)/, '화면을 돌려도 입력 중인 내용은 지우지 않는다');
});
