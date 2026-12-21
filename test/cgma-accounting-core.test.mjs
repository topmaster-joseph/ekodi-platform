import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, buildEntries, parseLedger, parseBudget, summarize, normalizeEntryInput, normalizeBudgetInput, isoToSheetDate, sheetDateToIso, availableYears, accountingView, maskAccountNumber, UNCLASSIFIED } from '../cgma-accounting-core.js';

// 2026-12-02 기준 실제 `세부내역2026` 탭 (A:H, 이름은 일부 축약)
const L = (date, kind, category, description, amount) => [date, kind, category, description, '', '', '', amount];
const ledger = [
  L(251231,'-','','전년도',2347412), L(260105,'수입','기존회비','회원1',60000), L(260107,'지출','홍보비','현수막',-104000),
  L(260107,'수입','','13개 업소',780000), L(260108,'수입','기존회비','3곳',170000), L(260113,'수입','기존회비','a',60000),
  L(260115,'수입','신규회비','b',110000), L(260116,'수입','기존회비','c',120000), L(260123,'수입','기존회비','d',60000),
  L(260211,'수입','신규회비','e',110000), L(260212,'수입','기존회비','f',300000), L('','수입','기존회비','',''),
  L(260219,'수입','기존회비','g',60000), L(260220,'지출','총무비','1.2월',-100000), L('','지출','국장비','1.2월',-100000),
  L('','지출','회의비','임원1',-42400), L(260224,'수입','기존회비','h',60000), L('','지출','홍보비','명함',-13400),
  L(260226,'수입','기존회비','i',60000), L('','지출','회의비','운영위',-92500), L(260227,'수입','기존회비','j',60000),
  L(260305,'수입','기존회비','k',60000), L(260319,'수입','기존회비','l',60000), L(260415,'지출','국장비','3,4',-100000),
  L(260415,'지출','총무비','3,4',-100000), L(260612,'수입','기존회비','m',60000), L(260616,'지출','국장비','5,6',-100000),
  L(260616,'지출','총무비','5,6',-100000), L(260619,'수입','기존회비','n',60000), L(260620,'수입','기타','이자',1820),
  L(260623,'지출','기념품','봉투',-632000), L(260625,'지출','기타','복사비',-6000), L(260625,'지출','정기총회','총회',-79500),
  L(260626,'수입','기타','환급',410800), L(260627,'지출','회의비','임원2',-41000), L(260713,'지출','홍보비','조끼',-118000),
  L(260716,'수입','신규회비','o',110000), L(260721,'수입','신규회비','p',110000), L(260722,'지출','','복사',-66000),
  L(260731,'지출','','봉투',-2370), L(260806,'수입','기존회비','q',60000), L(260812,'수입','신규회비','r',110000),
  L(260827,'수입','신규회비','s',110000), L(260828,'지출','','집게',-20000), L('','지출','','봉투',-6400),
  L('','지출','','다과',-5700), L('','지출','','총무7,8',-100000), L('','지출','','국장7,8',-100000),
  L(260909,'지출','','임원회의',-83400), L(261023,'수입','신규회비','t',110000), L(261024,'지출','','다과',-14300),
  L('','지출','','국장9,10',-100000), L('','지출','','총무9,10',-100000), L('','지출','','홈페이지',-500000),
  L(261106,'지출','','면민의날',-300000), L('','지출','','문화콘텐츠',-1000000), L('','','','',''),
];
const B = (a, b, g, i='') => [a, b, '', '', '', '', g, '', i];
const budgetValues = [
  ['2026년 청계면상인회 예산 및 결산'], [],
  ['0. 통장현황','용도','은행명','계좌번호','','잔액','비고'],
  ['','수입금 계좌','신한','111 222 333444','','','회비'], ['','적립금 계좌','신협','555 666 777888','',12615,''],
  ['1. 수입예산'], ['항목','산출근거'], [],
  B('이월금','2025년 결산 잔액',2347412), B('적립금','',0), B('기존회비','50명',3000000), B('신규회비','20명',2200000), B('후원금','',500000), B('기타','이자',0), B('합계','',8047412),
  [], ['2. 지출예산'], ['항목','산출근거'], [],
  B('회장비','',0), B('국장비','',600000), B('총무비','',600000), B('운영비','',600000), B('회의비','임원',500000), B('회의비','운영위',500000), B('회의비','상반기',1000000),
  B('정기총회','',1000000), B('공과금','',0), B('홍보비','',600000), B('기념품','',2000000), B('축제비','',500000), B('적립금','',600000,'명시이월'), B('예비비','',47412), B('합계','',8547412),
];

test('ledger parses rows with sheet row numbers and running balance', () => {
  const entries = parseLedger(ledger);
  assert.equal(entries[0].sheetRow, 7);
  assert.equal(entries[0].direction, 'opening');
  assert.equal(entries.at(-1).balance, 1493062);
  assert.equal(entries.find(e => e.description === '1.2월' && e.category === '국장비').date, '2026-02-20');
  assert.equal(entries.find(e => e.description === '1.2월' && e.category === '국장비').dateInherited, true);
});

test('summary recomputes actuals correctly instead of the broken sheet SUMIF', () => {
  const entries = parseLedger(ledger);
  const budget = parseBudget(budgetValues);
  const s = summarize(entries, budget);
  const get = (dir, name) => s[dir === 'in' ? 'income' : 'expense'].items.find(item => item.name === name);
  assert.equal(get('in', '이월금').actual, 2347412);
  assert.equal(get('in', '기존회비').actual, 1310000);
  assert.equal(get('in', UNCLASSIFIED).actual, 780000);
  assert.equal(get('out', '회의비').budget, 2000000); // 3줄 합산, 실적은 한 번만
  assert.equal(get('out', '회의비').actual, 175900);
  assert.equal(get('out', UNCLASSIFIED).actual, 2404170);
  assert.equal(s.income.actual, 5620032);
  // 2026-12-19: 차년도 이월금(남은 돈)을 지출 맨 아래 집행액으로 → 수입 합계 = 지출 합계, 실제로 쓴 돈은 spent
  assert.equal(s.spent, 4126970);
  assert.equal(s.expense.actual, 5620032);
  assert.deepEqual(s.expense.items.at(-1), { ...s.expense.items.at(-1), name:'차년도 이월금', actual:1493062, carry:'out' });
  assert.equal(s.income.items[0].name, '이월금');
  assert.ok(!s.checks.some(c => c.code === 'BALANCE_MISMATCH'));
  assert.equal(s.balance, 1493062);
  assert.equal(s.income.actual - s.spent, s.balance);
  // 2026-12-21 회장 지시: 예비비가 수입예산과 지출예산을 자동으로 맞추므로 예산 합계는 늘 같다.
  assert.equal(s.income.budget, s.expense.budget);
  assert.ok(!s.checks.some(c => c.code === 'BUDGET_UNBALANCED'));
  const reserve = get('out', '예비비');
  assert.equal(reserve.auto, 'reserve');
  assert.equal(reserve.budget, s.income.budget - s.expense.items.filter(item => item.name !== '예비비').reduce((sum, item) => sum + item.budget, 0));
  assert.ok(s.checks.some(c => c.code === 'UNCLASSIFIED'));
  assert.ok(!s.checks.some(c => c.code === 'BALANCE_MISMATCH'));
});

test('budget parser reads accounts and both budget blocks', () => {
  const b = parseBudget(budgetValues);
  assert.equal(b.accounts.length, 2);
  assert.equal(b.items.filter(i => i.direction === 'in').length, 6);
  assert.equal(b.items.filter(i => i.direction === 'out').length, 14);
  assert.equal(b.items.find(i => i.name === '국장비').sheetRow, 21);
});

test('member view masks account numbers, manager view does not', () => {
  const budget = parseBudget(budgetValues);
  const entries = parseLedger(ledger);
  const member = accountingView({ year:'2026', years:['2026'], entries, budget, role:'member' });
  const manager = accountingView({ year:'2026', years:['2026'], entries, budget, role:'manager' });
  assert.equal(member.accounts[0].number, '****-3444');
  assert.equal(manager.accounts[0].number, '111 222 333444');
  assert.equal(maskAccountNumber(''), '');
});

test('entry input validation stores expenses as negative and rejects invalid input', () => {
  const allowed = { in:['기존회비'], out:['회의비'] };
  assert.deepEqual(normalizeEntryInput({ date:'2026-12-02', kind:'지출', category:'회의비', description:'임원 다과', amount:'12,000' }, allowed).entry, { date:'2026-12-02', kind:'지출', category:'회의비', description:'임원 다과', amount:-12000 });
  assert.equal(normalizeEntryInput({ date:'2026-12-02', kind:'수입', category:'', description:'홍길동', amount:60000 }, allowed).entry.amount, 60000);
  assert.equal(normalizeEntryInput({ date:'2026-02-30', kind:'수입', description:'x', amount:1 }).ok, false);
  assert.equal(normalizeEntryInput({ date:'2026-12-02', kind:'지출', category:'없는항목', description:'x', amount:1 }, allowed).ok, false);
  assert.equal(normalizeEntryInput({ date:'2026-12-02', kind:'지출', description:'x', amount:-5 }).ok, false);
  assert.equal(normalizeBudgetInput({ budget:'-1' }).ok, false);
  assert.equal(normalizeBudgetInput({ budget:'600,000', basis:'월 5만원' }).budget, 600000);
  assert.equal(normalizeBudgetInput({ budget:1 }, { requireName:true }).ok, false);
});

test('date and year helpers', () => {
  assert.equal(sheetDateToIso(260105), '2026-01-05');
  assert.equal(isoToSheetDate('2026-01-05'), 260105);
  assert.deepEqual(availableYears(['세부내역2026','예결산2026','2025','예결산2025','쓰레기봉투지급명단']), ['2026']);
});

test('csv parser handles quoted commas and buildEntries orders by date', () => {
  assert.deepEqual(parseCsv('a,"b,c","d ""q"""\r\n1,2'), [['a','b,c','d "q"'],['1','2']]);
  const rows = buildEntries([{ id:'2', date:'2026-02-01', seq:1, kind:'지출', amount:-10 }, { id:'1', date:'2026-01-01', seq:0, kind:'이월', amount:100 }]);
  assert.deepEqual(rows.map(r => [r.id, r.direction, r.balance]), [['1','opening',100],['2','out',90]]);
});
