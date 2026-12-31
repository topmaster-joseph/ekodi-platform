import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isGivingLedgerPath, givingLedgerKeyFromPath, parseCsv, normalizeDate, normalizeAmount, ledgerRowsFromCsv, summarizeLedger, ledgerOverview, budgetItemFor, givingLedgerResponse, GIVING_LEDGERS } from '../giving-ledger.js';
import { publicAccountingNoticePage } from '../public-accounting-notice-page.js';

const CSV = `일자,구분,계정,후원자·항목,금액,유형,주기,상태,비고
2026. 7. 29,수입,지정후원금,박○승,"100,000",거래,,확인필요,
2026-08-01,수입,지정후원금,임○협,300000,거래,,확인필요,
2026-01-01,수입,일반후원금,동양교회 50대남선교회,30000,약정,매월 11일,확인필요,
2026-12-01,수입,일반후원금,동양교회,,약정,매월(금액 미정),신규,"12월부터, 후원 시작"
2026-01-01,지출,총회연금,총회연금,300000,약정,매월 15일,확인필요,
2026-07-31,수입,월결산,7월 합계,393880,예상,,확인필요,
2026-07-31,지출,월결산,7월 합계,710000,예상,,확인필요,
2025-12-31,수입,일반후원금,2025년 결산,1200000,결산,,확인완료,
2025-12-31,지출,목회활동비,2025년 결산,1200000,결산,,확인완료,
`;

test('CSV·날짜·금액 정규화', () => {
  assert.deepEqual(parseCsv('a,"b,""c"""\n1,2\n'), [['a', 'b,"c"'], ['1', '2']]);
  assert.equal(normalizeDate('2026. 7. 29'), '2026-07-29');
  assert.equal(normalizeDate('7/29/2026'), '2026-07-29');
  assert.equal(normalizeDate('2025'), '2025-12-31');
  assert.equal(normalizeAmount('100,000원'), 100000);
  assert.equal(normalizeAmount(''), null);
});

test('원장 집계: 장부·약정·예상·연도결산을 섞지 않는다', () => {
  const s = summarizeLedger(ledgerRowsFromCsv(CSV), '2026');
  assert.deepEqual(s.summary.transactions, { income: 400000, expense: 0, balance: 400000, count: 2 });
  assert.equal(s.summary.monthlyPledge.income, 30000);
  assert.equal(s.summary.monthlyPledge.expense, 300000);
  assert.equal(s.summary.monthlyPledge.undecided, 1);
  assert.equal(s.summary.annualizedPledge.balance, -270000 * 12);
  assert.deepEqual(s.months.find(m => m.month === '2026-07').estimate, { income: 393880, expense: 710000, balance: -316120 });
  assert.deepEqual(s.years.map(y => [y.year, y.kind, y.balance]), [['2025', '결산', 0]]);
  const names = s.donors.map(d => d.name);
  assert.ok(names.includes('동양교회 50대남선교회') && names.includes('동양교회'));
  assert.equal(s.donors.find(d => d.name === '동양교회').amount, null);
});

test('JSON 응답과 원본 오류 처리', async () => {
  const ok = await givingLedgerResponse('ekodimission', new URL('https://ekodi.kr/ekodimission/accounting?format=ledger&year=2026'), async url => {
    assert.match(String(url), new RegExp(GIVING_LEDGERS.ekodimission.sheetId));
    return new Response(CSV);
  });
  const body = await ok.json();
  assert.equal(ok.status, 200);
  assert.equal(body.workspace, 'ekodimission');
  assert.equal(body.summary.transactions.income, 400000);
  const calls = [];
  const fallback = await givingLedgerResponse('ekodichurch', new URL('https://ekodi.kr/giving-ledger/ekodichurch'), async url => { calls.push(String(url)); return calls.length === 1 ? new Response('<html>login</html>') : new Response(CSV); });
  assert.equal(fallback.status, 200);
  assert.match(calls[0], /gviz\/tq/); assert.match(calls[1], /export\?format=csv/);
  const shared = await givingLedgerResponse('ekodichurch', new URL('https://ekodi.kr/giving-ledger/ekodichurch'), async () => new Response('<html>login</html>'));
  assert.equal(shared.status, 502);
  assert.equal(isGivingLedgerPath('/giving-ledger/ekodimission'), true);
  assert.equal(givingLedgerKeyFromPath('/giving-ledger/ekodichurch/'), 'ekodichurch');
  assert.equal(isGivingLedgerPath('/giving-ledger/cgma'), false);
  assert.equal((await givingLedgerResponse('cgma', new URL('https://ekodi.kr/cgma/accounting'))).status, 404);
});

test('교회·선교회 회계공지는 각 사이트 머리·바닥과 원장 영역을 쓰고, 기존 공지 표식은 유지한다', async () => {
  for (const [key, header, footer] of [['ekodichurch', 'church-devotion-header', 'church-footer'], ['ekodimission', 'mission-site-header', 'EKODI MISSION · ekodi.kr/mission']]) {
    const html = await publicAccountingNoticePage(`/${key}/accounting`).text();
    for (const marker of ['회계공지', '연도 선택', '연간 총괄', '월별 소계', 'public-accounting-notice.js', 'giving-ledger-view.js', header, footer, '세부내역', '후원내역', 'data-giving-tab="donors"', 'giving-hero', '원장 문서 보기']) assert.ok(html.includes(marker), `${key} missing ${marker}`);
    assert.doesNotMatch(html, /계좌번호|<script>(?!<)/);
  }
  const biz = await publicAccountingNoticePage('/ekodibiz/accounting').text();
  assert.doesNotMatch(biz, /giving-ledger/);
});

test('정적 자산이 배포 산출물과 Shared Site 경로에 포함된다', () => {
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  for (const f of ['public-accounting-notice.js', 'public-accounting-notice.css', 'giving-ledger-view.js', 'giving-ledger-view.css']) assert.ok(build.includes(`'${f}'`), f);
  const site = readFileSync(new URL('../site-worker.js', import.meta.url), 'utf8');
  assert.match(site, /url\.searchParams\.get\('format'\) === 'ledger'/);
  assert.match(site, /givingLedgerKeyFromPath\(url\.pathname\)/);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.ok(router.indexOf('isGivingLedgerPath(url.pathname)') > 0 && router.indexOf('isGivingLedgerPath(url.pathname)') < router.indexOf('isCgmaAccountingMemberPath(url.pathname))'));
  const view = readFileSync(new URL('../giving-ledger-view.js', import.meta.url), 'utf8');
  assert.match(view, /'\/giving-ledger\/'\+encodeURIComponent\(workspace\)/);
  assert.ok(site.indexOf("searchParams.get('format') === 'ledger'") < site.indexOf('return withHostSecurity(publicAccountingNoticePage'));
});

test('총괄표: 예산액·집행액·잔액을 상인회 장부와 같은 기준으로 계산한다', () => {
  const rows = ledgerRowsFromCsv(`일자,구분,계정,후원자·항목,금액,유형,주기,상태,비고
2025-12-31,수입,일반후원금,2025년 결산,1200000,결산,,확인완료,연도별결산 문서
2026-12-31,수입,십일조·주일헌금,2026년 예산,6000000,예산,,확인완료,연도별결산 문서
2026-12-31,지출,선교·구제·후원비,2026년 예산,150000,예산,,확인필요,월 10원×12
2026-12-31,지출,예비비,2026년 예산,50000,예산,,확인필요,
2026-02-01,수입,십일조,박○희,500000,거래,,확인필요,
2026-02-02,수입,지정후원금,임○협,300000,거래,,확인완료,
2026-02-03,지출,선교/후원비,호산나,200000,거래,,확인완료,
2026-01-01,수입,십일조,박○희,500000,약정,매월 1일,확인필요,
2026-07-31,지출,월결산,7월 합계,710000,예상,,확인필요,
`);
  const o = ledgerOverview(rows, '2026');
  assert.deepEqual(o.income.items.map(i => [i.name, i.budget, i.actual, i.remain]), [['십일조·주일헌금', 6000000, 500000, -5500000], ['지정후원금', 0, 300000, 300000]]);
  assert.deepEqual(o.expense.items.map(i => [i.name, i.budget, i.actual, i.remain, i.basis]), [['선교·구제·후원비', 150000, 200000, -50000, '월 10원×12'], ['예비비', 50000, 0, 50000, '']]);
  assert.deepEqual(o.balance, { budget: 5800000, actual: 600000 });
  assert.equal(o.unverified, 1);
  const settled = ledgerOverview(rows, '2025');
  assert.equal(settled.settled, true); assert.equal(settled.income.budget, null); assert.equal(settled.income.actual, 1200000);
  const next = ledgerOverview(rows, '2027');
  assert.equal(next.budgeted, false); assert.equal(next.income.budget, null); assert.equal(next.income.actual, 0);
  assert.deepEqual(next.expense.items.map(i => i.name), ['선교·구제·후원비', '예비비']);
  assert.equal(budgetItemFor('후원비', ['선교·후원비', '구제·후원비']), '후원비', '후보가 둘이면 합치지 않는다');
});

test('연도 목록은 원장 화면만 관리하고 은행 집계가 덮어쓰지 않는다', async () => {
  for (const key of ['ekodichurch', 'ekodimission']) assert.match(await publicAccountingNoticePage(`/${key}/accounting`).text(), /id="accountingYear" data-year-owner="ledger"/);
  assert.doesNotMatch(await publicAccountingNoticePage('/ekodibiz/accounting').text(), /data-year-owner/);
  assert.match(readFileSync(new URL('../public-accounting-notice.js', import.meta.url), 'utf8'), /if\(!ledgerOwnsYear\)year\.replaceChildren/);
});
