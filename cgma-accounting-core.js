// 청계면상인회 예산·결산 공통 계산 모듈. 원본은 에코디 DB(D1)이며, 아래 시트 형식은 최초 1회 가져오기에만 쓴다.
// - 세부내역{연도} 탭: 7행부터 A일자·B구분·C항목·D내역·H금액(지출은 음수)·I잔액(시트 수식, 쓰지 않음)
// - 예결산{연도} 탭: "1. 수입예산"/"2. 지출예산" 블록의 A항목·B산출근거·G예산액
// 집행액은 시트 SUMIF 대신 이 모듈이 세부내역에서 직접 다시 계산한다(항목 중복·빈 항목 오류 방지).

export const LEDGER_FIRST_ROW = 7;
export const LEDGER_LAST_ROW = 369; // 예결산 탭 SUMIF 범위($7:$369)와 동일
export const UNCLASSIFIED = '미분류';
// 2026-12-19 회장 요청: 이월금을 구분 '수입'으로 보이고, 항목을 전년도 이월금(수입)·차년도 이월금(지출)으로 나눈다.
// DB의 시작 잔액 줄은 계속 kind '이월'(전년 잔액 자동 따라가기·삭제 잠금)로 두고, 화면·시트에는 '수입 / 전년도 이월금'으로 보인다.
// 차년도 이월금은 연말에 남은 돈을 다음 해로 넘기는 일반 지출 항목이다(다음 해 전년도 이월금 = 이 지출을 빼기 전 잔액).
export const CARRY_IN = '전년도 이월금';
export const CARRY_OUT = '차년도 이월금';
export const LEGACY_CARRY = '이월금';
// 2026-12-21 회장 지시: 매년 예비비 예산은 수입예산과 지출예산이 같아지도록 자동으로 맞춘다.
// 예비비 = 수입예산 합계 − (예비비를 뺀) 지출예산 합계. 저장된 예비비 금액은 쓰지 않고, 예비비 줄이 없는 해에는 차이가 있으면 줄을 만든다.
export const RESERVE = '예비비';
export const RESERVE_BASIS = '자동: 수입예산 합계 − 다른 지출예산 합계';
// 2026-12-28 회장 지시: 수입·지출 모두 회계연도는 전년 12월 1일 ~ 그해 11월 30일(이전 2026-12-19 결정: 회비만 12월~다음 해 11월).
// 연말에 남은 돈을 넘기는 '차년도 이월금' 줄은 날짜와 상관없이 그 장부에 둔다.
export const fiscalYearOf = date => { const m = /^(20\d{2})-(\d{2})/.exec(String(date)); return m ? String(Number(m[1]) + (m[2] === '12' ? 1 : 0)) : ''; };
export function ledgerYearFor({ date = '', kind = '', category = '' } = {}) {
  return kind === '이월' || String(category).trim() === CARRY_OUT ? (/^20\d{2}/.exec(String(date))?.[0] || '') : fiscalYearOf(date);
}
export const isCarryIn = name => { const v = String(name ?? '').trim(); return v === CARRY_IN || v === LEGACY_CARRY; };
// 다음 해로 넘길 금액: 장부 잔액 + 이미 '차년도 이월금'으로 지출 처리한 금액
export const carryForwardOf = (entries = []) => entries.reduce((sum, entry) => sum + ((entry.direction === 'out' || entry.kind === '지출') && String(entry.category ?? '').trim() === CARRY_OUT ? 0 : (Number(entry.amount) || 0)), 0);

export const ledgerSheetName = year => `세부내역${year}`;
export const budgetSheetName = year => `예결산${year}`;

const text = value => String(value ?? '').trim();
export function toAmount(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return Math.round(value);
  const cleaned = text(value).replace(/[,원\s]/g, '');
  if (!cleaned || !/^-?\d+(\.\d+)?$/.test(cleaned)) return 0;
  return Math.round(Number(cleaned));
}

// 시트 일자(260105, 251231)를 ISO 날짜로. 빈 칸은 ''.
export function sheetDateToIso(value) {
  const raw = text(typeof value === 'number' ? String(Math.trunc(value)) : value).replace(/\D/g, '');
  if (raw.length === 6) return `20${raw.slice(0, 2)}-${raw.slice(2, 4)}-${raw.slice(4, 6)}`;
  if (raw.length === 8) return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
  return '';
}
export function isoToSheetDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text(iso));
  if (!match) return null;
  const date = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== `${match[1]}-${match[2]}-${match[3]}`) return null;
  return Number(`${match[1].slice(2)}${match[2]}${match[3]}`);
}

// values: 세부내역 탭 A{FIRST}:H{LAST} (UNFORMATTED_VALUE)
export function parseLedger(values = [], firstRow = LEDGER_FIRST_ROW) {
  const entries = [];
  let lastDate = '';
  let balance = 0;
  values.forEach((row = [], index) => {
    const sheetRow = firstRow + index;
    const kind = text(row[1]);
    const amount = toAmount(row[7]);
    const description = text(row[3]);
    const category = text(row[2]);
    if (!kind && !amount && !description && !category && !text(row[0])) return;
    const ownDate = sheetDateToIso(row[0]);
    if (ownDate) lastDate = ownDate;
    const direction = kind === '-' || kind === '이월' || (kind === '수입' && isCarryIn(category)) ? 'opening' : kind === '수입' ? 'in' : kind === '지출' ? 'out' : (amount < 0 ? 'out' : 'in');
    balance += amount;
    entries.push({ sheetRow, date: ownDate || lastDate, dateInherited: !ownDate, direction, kind: kind || '', category, description, amount, balance });
  });
  return entries;
}

// values: 예결산 탭 A1:I (UNFORMATTED_VALUE)
export function parseBudget(values = []) {
  const items = [];
  const accounts = [];
  let section = '';
  values.forEach((row = [], index) => {
    const sheetRow = index + 1;
    const a = text(row[0]);
    if (/^0\.\s*통장현황/.test(a)) { section = 'accounts'; return; }
    if (/^1\.\s*수입예산/.test(a)) { section = 'in'; return; }
    if (/^2\.\s*지출예산/.test(a)) { section = 'out'; return; }
    if (section === 'accounts') {
      if (text(row[1]) && text(row[2])) accounts.push({ sheetRow, purpose: text(row[1]), bank: text(row[2]), number: text(row[3]), balance: row[5] === '' || row[5] == null ? null : toAmount(row[5]), note: text(row[6]) });
      return;
    }
    if (section !== 'in' && section !== 'out') return;
    if (!a || a === '항목') return;
    if (a === '합계') { section = ''; return; }
    items.push({ sheetRow, direction: section, name: a, basis: text(row[1]), budget: toAmount(row[6]), note: text(row[8]) });
  });
  return { items, accounts };
}

// 같은 이름의 예산줄(예: 회의비 3줄)은 하나의 항목으로 묶고 예산은 합산한다.
export function summarize(entries = [], budget = { items: [] }) {
  const groups = { in: new Map(), out: new Map() };
  for (const item of budget.items || []) {
    const map = groups[item.direction];
    const group = map.get(item.name) || { name: item.name, direction: item.direction, budget: 0, actual: 0, count: 0, lines: [] };
    group.budget += item.budget;
    group.lines.push({ id: item.id ?? item.sheetRow, version: item.version ?? 1, basis: item.basis, budget: item.budget, note: item.note });
    map.set(item.name, group);
  }
  const budgetOf = groupsOf => [...groupsOf.values()].reduce((sum, group) => sum + group.budget, 0);
  const otherOut = [...groups.out.values()].filter(group => group.name !== RESERVE).reduce((sum, group) => sum + group.budget, 0);
  const reserveBudget = budgetOf(groups.in) - otherOut;
  if (groups.out.has(RESERVE) || reserveBudget !== 0) {
    const base = groups.out.get(RESERVE) || { name: RESERVE, direction: 'out', budget: 0, actual: 0, count: 0, lines: [] };
    groups.out.set(RESERVE, { ...base, budget: reserveBudget, storedBudget: base.budget, auto: 'reserve', autoBasis: RESERVE_BASIS });
  }
  const unclassified = [];
  let opening = 0;
  for (const entry of entries) {
    if (entry.direction === 'opening') { opening += entry.amount; continue; }
    const map = groups[entry.direction];
    const value = entry.direction === 'out' ? -entry.amount : entry.amount;
    const group = entry.category ? map.get(entry.category) : null;
    if (group) { group.actual += value; group.count += 1; }
    else unclassified.push({ ...entry, value });
  }
  // 전년도 이월금은 시작 잔액 줄(DB kind '이월')로 들어오므로 수입 '전년도 이월금'(옛 이름 '이월금') 항목 실적에 반영한다.
  const carry = groups.in.get(CARRY_IN) || groups.in.get(LEGACY_CARRY);
  if (carry) { carry.actual += opening; if (opening) carry.count += 1; carry.carry = 'in'; }
  // 2026-12-19 회장 결정: 차년도 이월금은 올해 최종 남은 돈을 지출 집행액으로 기록한다(자동 계산, 직접 입력 없음).
  // 그래서 결산은 수입 합계 = 지출 합계(수지 일치)이고, 전년도 이월금은 수입 맨 위, 차년도 이월금은 지출 맨 아래에 둔다.
  const carryForward = carryForwardOf(entries);
  const carryOutGroup = groups.out.get(CARRY_OUT) || { name: CARRY_OUT, direction: 'out', budget: 0, actual: 0, count: 0, lines: [] };
  groups.out.set(CARRY_OUT, { ...carryOutGroup, actual: carryForward, count: carryForward ? 1 : 0, carry: 'out' });
  const addUnclassified = direction => {
    const rows = unclassified.filter(entry => entry.direction === direction);
    if (!rows.length) return [];
    return [{ name: UNCLASSIFIED, direction, budget: 0, actual: rows.reduce((sum, entry) => sum + entry.value, 0), count: rows.length, lines: [], unclassified: true }];
  };
  const finish = direction => {
    const all = [...groups[direction].values(), ...addUnclassified(direction)].map(group => ({ ...group, remaining: group.budget - group.actual, rate: group.budget ? Math.round((group.actual / group.budget) * 1000) / 10 : null }));
    const first = all.filter(group => group.carry === 'in'), last = all.filter(group => group.carry === 'out');
    const list = [...first, ...all.filter(group => !group.carry), ...last];
    const totalBudget = list.reduce((sum, group) => sum + group.budget, 0);
    const totalActual = list.reduce((sum, group) => sum + group.actual, 0);
    return { items: list, budget: totalBudget, actual: totalActual };
  };
  const income = finish('in');
  const expense = finish('out');
  if (!carry && opening) { income.actual += opening; }
  const balance = entries.reduce((sum, entry) => sum + entry.amount, 0);
  const carryOut = carryForward - balance;
  // 실제로 쓴 돈(차년도 이월금 제외): 화면의 '총지출' 카드에 쓴다.
  const spent = entries.reduce((sum, entry) => sum + (entry.direction === 'out' && String(entry.category ?? '').trim() !== CARRY_OUT ? -entry.amount : 0), 0);
  const checks = [];
  if (reserveBudget < 0) checks.push({ code: 'RESERVE_NEGATIVE', message: `지출예산이 수입예산보다 ${(-reserveBudget).toLocaleString('ko-KR')}원 많아 예비비가 마이너스입니다. 다른 지출예산을 줄이거나 수입예산을 늘려 주세요.` });
  if (income.budget !== expense.budget) checks.push({ code: 'BUDGET_UNBALANCED', message: `수입예산(${income.budget.toLocaleString('ko-KR')}원)과 지출예산(${expense.budget.toLocaleString('ko-KR')}원) 합계가 다릅니다.` });
  if (unclassified.length) checks.push({ code: 'UNCLASSIFIED', message: `항목이 비어 있거나 예산에 없는 거래 ${unclassified.length}건이 있습니다.` });
  for (const group of expense.items) if (!group.unclassified && group.budget > 0 && group.actual > group.budget) checks.push({ code: 'OVER_BUDGET', message: `${group.name} 집행액이 예산을 ${(group.actual - group.budget).toLocaleString('ko-KR')}원 초과했습니다.` });
  if (income.actual !== expense.actual) checks.push({ code: 'BALANCE_MISMATCH', message: '수입 합계와 지출 합계(차년도 이월금 포함)가 일치하지 않습니다.' });
  return { opening, income, expense, balance, spent, carryOut, carryForward, unclassified: unclassified.map(({ value, ...entry }) => entry), checks };
}

// 장부 연도 기준에 맞지 않는 거래(예: 원본 시트에서 직접 넣은 12월 회비)를 총무에게 알린다.
export function withFeeYearCheck(summary, entries = [], year = '') {
  const off = entries.filter(entry => entry.direction !== 'opening' && ledgerYearFor(entry) && ledgerYearFor(entry) !== String(year));
  if (!off.length) return summary;
  return { ...summary, checks:[...summary.checks, { code:'LEDGER_YEAR', message:`${year}년 회계연도는 ${Number(year) - 1}년 12월 1일 ~ ${year}년 11월 30일입니다. 이 기간에 맞지 않는 거래 ${off.length}건이 있습니다(12월 거래는 다음 해 장부).` }] };
}

export function maskAccountNumber(number) {
  const digits = text(number);
  if (!digits) return '';
  const tail = digits.replace(/\D/g, '').slice(-4);
  return tail ? `****-${tail}` : '****';
}

// 총무 입력값 검증. 금액은 항상 양수로 받고 지출이면 음수로 저장한다.
export function normalizeEntryInput(body = {}, allowedCategories = null, keepCategory = '') {
  const date = isoToSheetDate(body.date) ? text(body.date) : '';
  const kind = text(body.kind);
  const category = text(body.category).slice(0, 40);
  const description = text(body.description).slice(0, 300);
  const amount = toAmount(body.amount);
  const errors = [];
  if (!date) errors.push('일자');
  if (kind !== '수입' && kind !== '지출') errors.push('구분');
  if (!description) errors.push('내역');
  if (!(amount > 0)) errors.push('금액');
  // 예산에 없는 기존 항목명(예: 원본 시트의 '기타')은 수정할 때 그대로 둘 수 있다. 새 이름은 예산 항목만 허용.
  if (category && allowedCategories && category !== text(keepCategory) && !allowedCategories[kind === '수입' ? 'in' : 'out']?.includes(category)) errors.push('항목');
  if (errors.length) return { ok: false, error: `${errors.join(', ')}을(를) 확인해 주세요.` };
  return { ok: true, entry: { date, kind, category, description, amount: kind === '지출' ? -amount : amount } };
}

export function normalizeBudgetInput(body = {}, { requireName = false } = {}) {
  const budget = toAmount(body.budget);
  const basis = text(body.basis).slice(0, 200);
  const name = text(body.name).slice(0, 40);
  const direction = body.direction === 'in' || body.direction === 'out' ? body.direction : '';
  if (requireName && (!name || !direction)) return { ok: false, error: '구분과 항목명을 입력해 주세요.' };
  if (budget < 0) return { ok: false, error: '예산액은 0원 이상이어야 합니다.' };
  return { ok: true, budget, basis, name, direction };
}

export function normalizeAccountInput(body = {}) {
  const purpose = text(body.purpose).slice(0, 40), bank = text(body.bank).slice(0, 30), number = text(body.number).slice(0, 40), note = text(body.note).slice(0, 100);
  const balance = text(body.balance) === '' ? null : toAmount(body.balance);
  if (!purpose || !bank) return { ok: false, error: '용도와 은행명을 입력해 주세요.' };
  return { ok: true, account: { purpose, bank, number, balance, note } };
}

// DB 거래 레코드 → 화면용 거래(일자·순번 순, 누적 잔액 포함)
export function buildEntries(records = []) {
  let balance = 0;
  // 전년도 이월금(시작 잔액) 줄은 일자와 상관없이 언제나 맨 앞이다.
  const openingFirst = record => (text(record.kind) === '이월' ? 0 : 1);
  return records.slice().sort((a, b) => openingFirst(a) - openingFirst(b) || String(a.date).localeCompare(String(b.date)) || Number(a.seq) - Number(b.seq)).map(record => {
    const kind = text(record.kind);
    const amount = Number(record.amount) || 0;
    balance += amount;
    return { id: record.id, version: Number(record.version) || 1, date: record.date, direction: kind === '수입' ? 'in' : kind === '지출' ? 'out' : 'opening', kind, category: text(record.category), description: text(record.description), amount, balance };
  });
}

// 기존 구글시트(공개 CSV)에서 1회 가져오기용 변환
export function parseCsv(textValue = '') {
  const rows = []; let row = [], cell = '', quoted = false;
  const input = String(textValue).replace(/^\uFEFF/, '');
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quoted) {
      if (ch === '"' && input[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && input[i + 1] === '\n') i += 1; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
export function importRecordsFromSheet({ ledgerValues = [], budgetValues = [], year = '' }) {
  // 머리글(구분·항목) 다음 줄부터가 거래다. 내보내기 방식에 따라 빈 줄이 빠질 수 있어 위치를 찾아 쓴다.
  const header = ledgerValues.findIndex(row => text(row?.[1]) === '구분' && text(row?.[2]) === '항목');
  // 시트의 차년도 이월금 줄은 웹이 계산해 쓰는 줄이라 거래로 가져오지 않는다. 전년도 이월금 줄은 일자가 없으면 전년 12월 31일로 둔다.
  const entries = parseLedger(ledgerValues.slice(header >= 0 ? header + 1 : LEDGER_FIRST_ROW - 1)).filter(entry => (entry.amount || entry.description) && !(entry.direction === 'out' && entry.category === CARRY_OUT)).map((entry, index) => ({
    date: entry.direction === 'opening' && entry.dateInherited && /^20\d{2}$/.test(String(year)) ? `${Number(year) - 1}-12-31` : entry.date, seq: index + 1, kind: entry.direction === 'opening' ? '이월' : entry.direction === 'in' ? '수입' : '지출',
    category: entry.direction === 'opening' ? CARRY_IN : entry.category, description: entry.description, amount: entry.amount,
  }));
  const budget = parseBudget(budgetValues);
  return { entries, budgetItems: budget.items.map((item, index) => ({ direction: item.direction, name: item.direction === 'in' && isCarryIn(item.name) ? CARRY_IN : item.name, basis: item.basis, budget: item.budget, note: item.note, sort: index + 1 })), accounts: budget.accounts.map((account, index) => ({ ...account, sort: index + 1 })) };
}

export function availableYears(sheetTitles = []) {
  const titles = new Set(sheetTitles);
  return [...titles].map(title => /^세부내역(20\d{2})$/.exec(title)?.[1]).filter(year => year && titles.has(budgetSheetName(year))).sort((a, b) => b.localeCompare(a));
}

// 회원에게 보내는 응답: 계좌번호는 가린다.
export function accountingView({ year, years, entries, budget, role }) {
  const manager = role === 'manager';
  return {
    ok: true,
    year,
    years,
    role,
    accounts: budget.accounts.map(account => ({ ...account, number: manager ? account.number : maskAccountNumber(account.number) })),
    proofHistory: manager ? (budget.proofHistory || []) : [],
    budgetItems: budget.items,
    entries,
    summary: withFeeYearCheck(summarize(entries, budget), entries, year),
  };
}
