import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');

test('ledger category select offers "+ 새 항목 추가" filtered by 수입/지출', () => {
  assert.match(ui, /const NEW_CATEGORY = '__new__'/);
  assert.match(ui, /\+ 새 \$\{kind === '수입' \? '수입' : '지출'\}항목 추가…/);
  assert.match(ui, /name="newCategory"/);
  // 구분을 바꾸면 항목 목록을 그 구분의 예산 항목으로 다시 그린다.
  assert.match(ui, /if \(event\.target\.name === 'kind'\) form\.elements\.category\.innerHTML = categoryOptions\(event\.target\.value, ''\)/);
});

test('a new category is registered as a budget item (0원) before the entry is saved', () => {
  const save = ui.slice(ui.indexOf('function saveEntry'), ui.indexOf('function startEdit'));
  const budgetPost = save.indexOf("request('/budget', { method:'POST'");
  const entryPost = save.indexOf("request('/entries', { method:'POST'");
  assert.ok(budgetPost > 0 && entryPost > budgetPost, 'budget item must be created before the entry');
  assert.match(save, /direction:payload\.kind === '수입' \? 'in' : 'out', name:newName, basis:'', budget:0/);
  assert.match(save, /새 항목명을 입력해 주세요/);
});

test('budget-item add form is reachable from every 예산 대비 집행 view, and side is declared before use', () => {
  assert.match(ui, /\+ 수입·지출 항목 추가/);
  assert.ok(ui.indexOf("const side = ['in', 'out']") < ui.indexOf('const add = isManager()'));
  assert.doesNotMatch(ui, /\$\{side === 'all' \? '' : add\}/);
});
