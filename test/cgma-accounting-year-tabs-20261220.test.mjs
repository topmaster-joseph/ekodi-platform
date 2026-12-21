// 2026-12-20 회장 요청: 2027년 총괄표도 바로 보이게 — 연도는 고르는 칸 대신 탭 버튼, 세부내역은 아래 탭으로 바로.
// 같은 날: 청계면상인회 로그인 화면의 「청계상권 · 정회원」 문구는 모두 「청계면상인회」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL(`../${p}`, import.meta.url), 'utf8');

test('회계 화면: 연도 탭 버튼(오래된 해부터), 점검용 2000년은 총무에게만, 연도를 바꾸면 그 해 총괄표', async () => {
  const ui = await read('cgma-accounting-ui.js');
  assert.match(ui, /<nav id="cgmaAccYears" class="cgma-acc-years" role="tablist" aria-label="연도"><\/nav>/);
  assert.match(ui, /<label class="cgma-acc-year" hidden><span>조회 연도<\/span><select id="cgmaAccYear"/, '고르는 칸은 숨기고 탭 버튼이 같은 칸을 바꾼다');
  assert.match(ui, /const CANARY_YEAR = '2000';/);
  assert.match(ui, /filter\(y => y !== CANARY_YEAR \|\| isManager\(\) \|\| y === year\)\.sort\(\(a, b\) => a\.localeCompare\(b\)\)/);
  assert.match(ui, /data-acc-year="\$\{esc\(y\)\}" aria-selected="\$\{y === year\}"/);
  assert.match(ui, /renderYearTabs\(\);/);
  assert.match(ui, /tab = 'budget';\s*select\.value = picked; select\.dispatchEvent\(new Event\('change'\)\);/);
  // 세부내역은 연도 아래 탭으로 바로(총괄표 · 세부내역 · 통장현황).
  assert.match(ui, /const TABS = \[\['budget','총괄표'\], \['ledger','세부내역'\], \['accounts','통장현황'\]/);
  const css = await read('cgma-accounting.css');
  assert.match(css, /\.cgma-acc-years button\[aria-selected="true"\]\{background:var\(--acc-teal\)/);
  assert.match(ui, /cgma-accounting\.css\?v=20261221-grouphead/);
  for (const file of ['workspace-admin-page.js', 'cgma-accounting-member.js']) assert.match(await read(file), /cgma-accounting-ui\.js\?v=accounting-20261221-grouphead/, file);
});

test('청계면상인회 로그인 화면 이름은 「청계면상인회」(정회원·고객 로그인 모두)', async () => {
  const auth = await read('auth-site/auth.js');
  const client = await read('auth-site/client-auth.js');
  assert.match(auth, /cgma:\{name:'청계면상인회',tenant:'cheonggye',role:'member'/);
  assert.match(client, /'cgma-client':\{name:'청계면상인회',/);
  assert.doesNotMatch(auth + client, /청계상권/);
});

test('총괄표: 수입·지출 표시는 왼쪽 「구분」 칸이 아니라 각 묶음 맨 위 머리줄 (2026-12-21)', async () => {
  const ui = await read('cgma-accounting-ui.js');
  const fn = /function summaryTable\(s\) \{[\s\S]*?\n  \}\n/.exec(ui)?.[0] || '';
  assert.ok(fn, 'summaryTable');
  assert.match(fn, /<tr class="group-head" data-kind="\$\{kind === '수입' \? 'in' : 'out'\}"><th scope="rowgroup" colspan="6" class="kind">\$\{kind\}<\/th><\/tr>/);
  assert.match(fn, /return groupHead\(kind\) \+ section\.items\.map/);
  assert.doesNotMatch(fn, /rowspan/, '세로로 합친 구분 칸은 없다');
  assert.match(fn, /<thead><tr><th>항목<\/th><th class="basis-head">산출근거<\/th><th>예산액<\/th><th>집행액<\/th><th>잔액<\/th><th>집행률<\/th><\/tr><\/thead>/, '6칸');
  assert.match(fn, /<tr class="subtotal"><th scope="row">\$\{kind\} 소계<\/th>/);
  assert.match(fn, /<tfoot><tr><th>수지 차액/);
  const css = await read('cgma-accounting.css');
  assert.match(css, /\.cgma-acc table\.summary tr\.group-head th\.kind\{width:auto;text-align:left/);
});
