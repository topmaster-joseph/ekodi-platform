import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../cgma-accounting.css', import.meta.url), 'utf8');
test('휴대폰: 새 거래 입력칸과 거래 목록을 제목·테두리로 구분한다', () => {
  assert.match(css, /tr\.cgma-acc-rowedit\[data-row-mode="new"\]::before\{content:"＋ 새 거래 입력";grid-area:head/);
  assert.match(css, /\+ tr\[data-row-edit\]:not\(\.cgma-acc-rowedit\)::before\{content:"거래 목록 · 줄을 누르면 수정";grid-area:lab/);
  assert.match(css, /grid-template-areas:"lab lab lab" "date cat amt"/);
});
