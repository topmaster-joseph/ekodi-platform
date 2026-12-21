// 2026-12-21 회장 지시: 매년 예비비 지출예산은 수입예산과 지출예산이 같아지도록 자동으로 맞춘다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { summarize, RESERVE, RESERVE_BASIS } from '../cgma-accounting-core.js';

const line = (direction, name, budget, basis = '') => ({ direction, name, budget, basis, id: `${direction}-${name}` });
const get = (s, name) => s.expense.items.find(item => item.name === name);

test('2026년 실제 예산: 예비비 = 8,047,412 − 8,000,000 = 47,412원(저장값과 같음)', () => {
  const items = [
    line('in', '전년도 이월금', 2347412), line('in', '기존회비', 3000000), line('in', '신규회비', 2200000), line('in', '후원금', 500000), line('in', '기타', 0),
    ...[['회장비', 0], ['국장비', 600000], ['총무비', 600000], ['운영비', 1000000], ['회의비', 500000], ['정기모임', 800000], ['정기총회', 800000], ['공과금', 0], ['홍보비', 1000000], ['기념품', 1600000], ['축제비', 500000], ['적립금', 600000]].map(([n, b]) => line('out', n, b)),
    line('out', RESERVE, 47412, '예비비'), line('out', '차년도 이월금', 0),
  ];
  const s = summarize([], { items });
  assert.equal(get(s, RESERVE).budget, 47412);
  assert.equal(s.income.budget, 8047412);
  assert.equal(s.expense.budget, 8047412);
  assert.equal(s.expense.items.at(-1).name, '차년도 이월금', '차년도 이월금은 그대로 맨 아래');
  assert.deepEqual(s.checks.filter(c => c.code === 'BUDGET_UNBALANCED' || c.code === 'RESERVE_NEGATIVE'), []);
});

test('다른 예산을 바꾸면 예비비가 따라 바뀌고, 저장된 예비비 금액은 쓰지 않는다', () => {
  const s = summarize([], { items: [line('in', '회비', 1000000), line('out', '운영비', 700000), line('out', RESERVE, 5, '예비비')] });
  assert.equal(get(s, RESERVE).budget, 300000);
  assert.equal(get(s, RESERVE).storedBudget, 5);
  assert.equal(get(s, RESERVE).autoBasis, RESERVE_BASIS);
  assert.equal(s.income.budget, s.expense.budget);
});

test('예비비 줄이 없는 해에도 차이가 있으면 예비비를 만들어 맞춘다(차이가 없으면 만들지 않음)', () => {
  const s = summarize([], { items: [line('in', '회비', 500000), line('out', '운영비', 200000), line('out', '차년도 이월금', 0)] });
  assert.equal(get(s, RESERVE).budget, 300000);
  assert.equal(s.expense.items.at(-1).name, '차년도 이월금');
  const even = summarize([], { items: [line('in', '회비', 200000), line('out', '운영비', 200000)] });
  assert.equal(get(even, RESERVE), undefined);
});

test('지출예산이 더 많으면(2027년 실제: 6,008,062 vs 8,100,000) 예비비는 마이너스로 맞추고 경고한다', () => {
  const s = summarize([], { items: [line('in', '수입', 6008062), line('out', '지출', 8100000), line('out', RESERVE, 47412, '예비비')] });
  assert.equal(get(s, RESERVE).budget, -2091938);
  assert.equal(s.income.budget, s.expense.budget);
  const warn = s.checks.find(c => c.code === 'RESERVE_NEGATIVE');
  assert.ok(warn);
  assert.match(warn.message, /2,091,938원 많아 예비비가 마이너스/);
});

test('화면·공개요약: 예비비 산출근거는 자동 설명, 예산액 칸은 직접 고치지 않음', async () => {
  const ui = await readFile(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /group\.auto === 'reserve' && !group\.lines\.some\(line => line\.basis && line\.basis !== group\.name\)/);
  assert.match(ui, /value="\$\{esc\(group\.budget\)\}" readonly aria-describedby="cgmaAccReserveNote"/);
  assert.match(ui, /예비비 예산액은 매년 자동으로 맞춥니다/);
  const control = await readFile(new URL('../cgma-accounting-control.js', import.meta.url), 'utf8');
  assert.match(control, /basis:group\.auto === 'reserve' && !group\.lines\.some\(line => line\.basis && line\.basis !== group\.name\) \? group\.autoBasis :/);
});
