import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isGivingLedgerPath, givingLedgerKeyFromPath, parseCsv, normalizeDate, normalizeAmount, ledgerRowsFromCsv, summarizeLedger, givingLedgerResponse, GIVING_LEDGERS } from '../giving-ledger.js';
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
    for (const marker of ['회계공지', '연도 선택', '연간 총괄', '월별 소계', 'public-accounting-notice.js', 'giving-ledger-view.js', header, footer, '수입·지출 내역', '후원내역', 'data-giving-tab="donors"', 'giving-hero', '원장 문서 보기']) assert.ok(html.includes(marker), `${key} missing ${marker}`);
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
