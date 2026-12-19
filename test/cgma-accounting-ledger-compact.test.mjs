import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// 2026-12-09 회장 요청: 세부내역 목록 간격 최소화, 일자는 yy.mm.dd.
const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../cgma-accounting.css', import.meta.url), 'utf8');
const src = ui.slice(ui.indexOf('export function ledgerDate'), ui.indexOf('\n', ui.indexOf('export function ledgerDate')));
const ledgerDate = new Function(`${src.replace('export ', '')};return ledgerDate;`)();

test('ledger dates read yy.mm.dd.', () => {
  assert.equal(ledgerDate('2026-01-05'), '26.01.05.');
  assert.equal(ledgerDate('2025-12-31T00:00:00Z'), '25.12.31.');
  assert.equal(ledgerDate(''), '');
  // 2026-12-19: 전년도·차년도 이월금 줄은 일자를 비운다.
  assert.match(ui, /<td class="date">\$\{isCarryRow\(entry\) \? '' : esc\(ledgerDate\(entry\.date\)\)\}<\/td>/);
});

test('ledger rows are compact and pinned after the mobile rules', () => {
  const rule = '.cgma-acc table.ledger tbody td,.cgma-acc table.ledger thead th{padding:1px 6px!important;line-height:1.2!important';
  assert.ok(css.includes(rule));
  assert.ok(css.lastIndexOf(rule) > css.lastIndexOf('@media (max-width'), 'comes after every media block');
});

test('ledger fits the screen like the summary: no 720px floor, short columns shrink, entry inputs stay small (2026-12-09)', () => {
  const tail = css.slice(css.lastIndexOf('세부내역도 총괄표처럼'));
  assert.match(tail, /\.cgma-acc-table table\.ledger\{min-width:0!important;width:100%\}/);
  assert.match(tail, /\.cgma-acc table\.ledger td:not\(\.desc\),\.cgma-acc table\.ledger th\{width:1%;white-space:nowrap\}/);
  assert.match(tail, /input\[type="date"\]\{min-width:0!important;width:8\.6em!important\}/);
  assert.ok(css.lastIndexOf('세부내역도 총괄표처럼') > css.lastIndexOf('@media (max-width'));
});
