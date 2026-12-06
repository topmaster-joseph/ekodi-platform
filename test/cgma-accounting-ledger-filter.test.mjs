import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');

test('구분이 전체면 항목 버튼 줄을 숨기고, 수입·지출을 고르면 그 구분의 항목만 보인다', () => {
  assert.match(ui, /\$\{filter\.kind \|\| filter\.category \? `<div class="chip-row" role="group" aria-label="항목 조회">/);
  assert.match(ui, /filter\.kind = t\.dataset\.filterKind; if \(!filter\.kind\) filter\.category = '';/);
  assert.match(ui, /ledgerCategories\(filter\.kind\)\.map\(name => chip\('data-filter-category'/);
});

test('목록 줄을 한 번 누르면 바로 수정 상태가 된다(입력칸·수정 중인 줄 제외)', () => {
  assert.match(ui, /event\.target\.closest\('input,select,textarea,a,label,\[data-row-mode\]'\)/);
  assert.match(ui, /editing\?\.id !== row\.dataset\.rowEdit\) startEdit\(row\.dataset\.rowEdit\)/);
});
