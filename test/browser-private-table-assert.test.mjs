import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { normalizeTask, tableAssertion, tableAssertionInPage, tableAssertionVerdict } from '../scripts/ekodi-background-browser-worker.mjs';

const row = cells => ({ cells: cells.map(text => ({ innerText: text })) });
const SECRET = ['홍길동', '010-1234-5678', '가게비밀'];
const rows = [
  row(['3', '26.12.06', '2026년', '음식점', SECRET[2], SECRET[0], '60,000']),
  row(['2', '26.9.30', '2026년', '카페', '가게B', '회원B', '60,000']),
  row(['1', '25.12.26', '2026년', '미용', '가게C', SECRET[1], '110,000']),
];
// The worker injects the function by source text; prove that path works exactly like the import.
const injected = new Function('rows', 'spec', 'return (' + tableAssertionInPage.toString() + ')(rows,spec)');

test('assertTable checks order and format inside the page and returns numbers only', () => {
  const spec = tableAssertion({ selector: '#cgmaMemberBody tr[data-row]', column: 1, order: 'desc', parse: 'date' });
  const stats = injected(rows, spec);
  assert.deepEqual(stats, { rows: 3, missingCells: 0, patternMismatches: 0, orderViolations: 0, firstViolationRow: -1, unparsed: 0 });
  assert.deepEqual(tableAssertionVerdict(spec, stats), []);
  const year = tableAssertion({ selector: 'tr', column: 2, cellPattern: '^\\d{4}년$', minRows: 3, maxRows: 3 });
  assert.deepEqual(tableAssertionVerdict(year, injected(rows, year)), []);
});

test('a wrong order or format fails with counts and positions, never cell values', () => {
  const asc = tableAssertion({ selector: 'tr', column: 1, order: 'asc', parse: 'date' });
  const problems = tableAssertionVerdict(asc, injected(rows, asc));
  assert.equal(problems.length, 1);
  assert.match(problems[0], /2 rows out of asc order \(first at row 1\)/);
  const names = tableAssertion({ selector: 'tr', column: 5, cellPattern: '^회원' });
  const message = tableAssertionVerdict(names, injected(rows, names)).join(' ');
  assert.match(message, /2 cells do not match the expected format/);
  for (const secret of SECRET) assert.ok(!message.includes(secret) && !JSON.stringify(injected(rows, names)).includes(secret));
});

test('assertTable inputs are bounded and validated', () => {
  assert.throws(() => tableAssertion({ selector: 'tr', column: 99 }), /column/);
  assert.throws(() => tableAssertion({ selector: 'tr', column: 1, order: 'sideways' }), /order/);
  assert.throws(() => tableAssertion({ selector: 'tr', column: 1, cellPattern: '(' }), /pattern/);
  assert.throws(() => tableAssertion({ selector: 'tr', column: 1, cellPattern: 'a'.repeat(121) }), /too long/);
  assert.throws(() => tableAssertion({ selector: 'tr', column: 1, minRows: 5, maxRows: 2 }), /minRows/);
  assert.throws(() => tableAssertion({ column: 1 }), /Selector/);
  const task = normalizeTask({ path: '/cgma/admin/member', actions: [{ type: 'assertTable', selector: 'tr', column: 1, order: 'desc', parse: 'date' }] });
  assert.equal(task.actions[0].type, 'assertTable');
});

test('worker records only counts for assertTable', () => {
  const src = readFileSync(new URL('../scripts/ekodi-background-browser-worker.mjs', import.meta.url), 'utf8');
  const handler = src.slice(src.indexOf("if(action.type==='assertTable'){"), src.indexOf("if(action.type==='assertHidden'||"));
  assert.match(handler, /results\.push\(\{type:'assertTable',selector:action\.selector,column:action\.column,order:action\.order\|\|null,parse:action\.parse,rows:counts\.rows,passed:true\}\)/);
  assert.match(handler, /const counts=\{rows:Number\(stats\.rows\)/, 'only numeric fields are copied out of the page');
  assert.doesNotMatch(handler, /innerText|textContent|stats\.cells/);
});
