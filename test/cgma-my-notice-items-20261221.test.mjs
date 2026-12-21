// 2026-12-21 회장 안내문: 정회원 마이페이지에서 정관 · 수입·지출 · 예산안 · 회의 결과를 모두 바로 연다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
const src = readFileSync(new URL('../prototypes/cgma-my.js', import.meta.url), 'utf8');
const slice = src.slice(src.indexOf('const MY_GROUP='), src.indexOf('const NEWSLETTER='));
const run = now => runInNewContext(slice.replace('function budgetYear(now=new Date())', 'function budgetYear(now=NOW)') + '\n;({MY_GROUP,budgetYear})', { NOW: now });

test('안내문의 네 가지(정관·수입지출·예산안·회의 결과)가 마이페이지 버튼에 모두 있다', () => {
  const { MY_GROUP } = run(new Date('2026-12-21T12:00:00Z'));
  const labels = MY_GROUP.items.map(i => i.label);
  for (const want of ['상인회 정관', '수입·지출 총괄표', '2027년 예산안', '정기총회 회의 결과']) assert.ok(labels.includes(want), want);
  const budget = MY_GROUP.items.find(i => i.key === 'my-budget');
  assert.equal(budget.href, '/cgma/member/?embed=my&tab=accounting&year=2027');
  assert.equal(MY_GROUP.items.find(i => i.key === 'my-minutes').link, '/cgma/programs/assembly/2026/');
  assert.equal(MY_GROUP.items[0].key, 'my-accounting', '첫 화면은 그대로 수입·지출 총괄표');
});

test('예산안 연도: 한국 시각 12월은 다음 해, 그 밖에는 올해', () => {
  assert.equal(run(new Date('2026-11-30T16:00:00Z')).budgetYear(), 2027); // KST 12/1
  assert.equal(run(new Date('2026-11-30T14:00:00Z')).budgetYear(), 2026); // KST 11/30
  assert.equal(run(new Date('2027-03-01T00:00:00Z')).budgetYear(), 2027);
});

test('회의 결과는 프레임이 아니라 총회 페이지로 이동하고, cgma.or.kr 에서는 /cgma 접두사를 뗀다', () => {
  assert.match(src, /if\(item\.link\)\{location\.href=linkHref\(item\.link\);return\}/);
  const fn = runInNewContext(src.slice(src.indexOf('export function linkHref'), src.indexOf('const $=')).replace('export ', '') + ';linkHref');
  assert.equal(fn('/cgma/programs/assembly/2026/', 'cgma.or.kr'), '/programs/assembly/2026/');
  assert.equal(fn('/cgma/programs/assembly/2026/', 'ekodi.kr'), '/cgma/programs/assembly/2026/');
});
