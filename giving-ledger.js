// 에코디교회·에코디선교회 후원 공개원장(구글시트) ↔ 회계공지 페이지 실시간 연동.
// - 원장은 '링크가 있는 모든 사용자 보기' 구글시트이며, 개인 후원자 이름은 원장에 이미 가린 형태(박○희)로만 적는다.
//   실명 원장은 별도 비공개 시트에 두고 여기서는 읽지 않는다.
// - 조회 때마다 시트 CSV를 읽어(엣지 캐시 60초) 총괄표·수입지출 내역·후원 명단을 계산한다.
// - 두 조직의 회계는 서로 섞지 않는다(조직별 시트·조직별 응답).
export const GIVING_LEDGERS = Object.freeze({
  ekodichurch: { name: '에코디교회', sheetId: '1_Sxt9W0l6TJJCqK7fCsOYuqlyglZqbMBYPYNRGqql-k', gid: '0' },
  ekodimission: { name: '에코디선교회', sheetId: '1760B2X9k3LWXWGMeHPGF8zqQw-5COQeNZhWyqa2iGAc', gid: '0' },
});
export const GIVING_LEDGER_CACHE_SECONDS = 60;
export const isGivingLedgerWorkspace = key => Object.hasOwn(GIVING_LEDGERS, String(key || ''));
export const givingLedgerSheetUrl = key => {
  const l = GIVING_LEDGERS[key];
  return l ? `https://docs.google.com/spreadsheets/d/${l.sheetId}/edit#gid=${l.gid}` : '';
};
// gviz CSV(링크 공유 시트, 워커에서 안정적) → 실패 시 export CSV
const csvUrls = l => [
  `https://docs.google.com/spreadsheets/d/${l.sheetId}/gviz/tq?tqx=out:csv&headers=1&gid=${l.gid}`,
  `https://docs.google.com/spreadsheets/d/${l.sheetId}/export?format=csv&gid=${l.gid}`,
];
export const GIVING_LEDGER_PATH = /^\/giving-ledger\/(ekodichurch|ekodimission)\/?$/;
export const givingLedgerKeyFromPath = pathname => GIVING_LEDGER_PATH.exec(String(pathname || ''))?.[1] || '';
export const isGivingLedgerPath = pathname => Boolean(givingLedgerKeyFromPath(pathname));

// RFC4180 CSV
export function parseCsv(text) {
  const rows = []; let row = [], cell = '', quoted = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (quoted) {
      if (ch === '"') { if (s[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false; }
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => String(c).trim() !== ''));
}

// 시트 표시형식이 달라도 날짜를 YYYY-MM-DD로(2026-01-01, 2026. 1. 1, 2026/1/1, 1/1/2026, 2026)
export function normalizeDate(value) {
  const v = String(value ?? '').trim();
  let m = /^(20\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})/.exec(v);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})\/(\d{1,2})\/(20\d{2})/.exec(v);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  m = /^(20\d{2})$/.exec(v);
  if (m) return `${m[1]}-12-31`;
  return '';
}
export function normalizeAmount(value) {
  const v = String(value ?? '').replace(/[,\s원₩]/g, '');
  if (!/^\d+$/.test(v)) return null;
  const n = Number(v);
  return Number.isSafeInteger(n) ? n : null;
}

const COLUMNS = { date: '일자', dir: '구분', account: '계정', name: '후원자·항목', amount: '금액', type: '유형', cycle: '주기', status: '상태', note: '비고' };
const TYPES = new Set(['거래', '약정', '예상', '결산', '예산']);

export function ledgerRowsFromCsv(text) {
  const table = parseCsv(text);
  if (!table.length) return [];
  const header = table[0].map(h => String(h).trim());
  const at = Object.fromEntries(Object.entries(COLUMNS).map(([k, label]) => [k, header.indexOf(label)]));
  if (at.dir < 0 || at.amount < 0 || at.name < 0) throw Object.assign(new Error('GIVING_LEDGER_HEADER_INVALID'), { code: 'GIVING_LEDGER_HEADER_INVALID' });
  const get = (r, k) => (at[k] >= 0 ? String(r[at[k]] ?? '').trim() : '');
  return table.slice(1).map(r => {
    const dirText = get(r, 'dir');
    const dir = dirText === '수입' ? 'in' : dirText === '지출' ? 'out' : '';
    const typeText = get(r, 'type') || '거래';
    const date = normalizeDate(get(r, 'date'));
    return {
      date, year: date.slice(0, 4), month: date.slice(0, 7), dir,
      account: get(r, 'account'), name: get(r, 'name'), amount: normalizeAmount(get(r, 'amount')),
      type: TYPES.has(typeText) ? typeText : '거래', cycle: get(r, 'cycle'), status: get(r, 'status'), note: get(r, 'note'),
    };
  }).filter(r => r.dir && r.name);
}

const sum = (rows, dir) => rows.filter(r => r.dir === dir).reduce((t, r) => t + (r.amount || 0), 0);
const trio = rows => { const income = sum(rows, 'in'), expense = sum(rows, 'out'); return { income, expense, balance: income - expense }; };

// GIVING-OVERVIEW-001 (2027-01-01 소유자 지시: 상인회 총괄표처럼): 항목 · 예산액 · 집행액 · 잔액.
// - 예산액은 유형 「예산」, 집행액은 유형 「거래」만 합산한다(결산이 있는 해는 「결산」이 집행액). 약정·예상은 넣지 않는다.
// - 잔액: 수입은 집행액−예산액, 지출은 예산액−집행액(상인회 장부와 같은 부호).
const accountTokens = name => String(name || '').split(/[·/,\s]+/).filter(Boolean);
// 거래 계정이 예산 항목과 조금 달라도(십일조 ↔ 십일조·주일헌금) 들어갈 예산 항목이 하나뿐이면 그 항목에 합산한다.
export function budgetItemFor(account, names) {
  if (names.includes(account)) return account;
  const tokens = accountTokens(account);
  const hits = tokens.length ? names.filter(n => { const own = accountTokens(n); return tokens.every(t => own.includes(t)); }) : [];
  return hits.length === 1 ? hits[0] : account;
}
export function ledgerOverview(rows, year) {
  const y = String(year);
  const ofYear = type => rows.filter(r => r.type === type && r.year === y);
  const budgets = ofYear('예산'), settlements = ofYear('결산'), tx = ofYear('거래');
  const settled = settlements.length > 0, budgeted = budgets.length > 0;
  const actuals = settled ? settlements : tx;
  // 예산이 아직 없는 올해·새해는 가장 최근 예산의 항목 이름만 빌려 「예산 미정」으로 보인다.
  const latest = rows.filter(r => r.type === '예산' && r.year && r.year < y).map(r => r.year).sort().pop();
  const template = !budgeted && !settled && latest ? rows.filter(r => r.type === '예산' && r.year === latest) : [];
  const section = dir => {
    const items = new Map();
    const at = name => { if (!items.has(name)) items.set(name, { name, budget: budgeted ? 0 : null, actual: 0, count: 0, basis: '' }); return items.get(name); };
    for (const r of template.filter(r => r.dir === dir)) at(r.account || '기타');
    for (const r of budgets.filter(r => r.dir === dir)) {
      const item = at(r.account || '기타'); item.budget += r.amount || 0;
      if (r.note && !/문서$/.test(r.note)) item.basis = item.basis ? `${item.basis} / ${r.note}` : r.note;
    }
    const names = [...items.keys()];
    for (const r of actuals.filter(r => r.dir === dir)) { const item = at(budgetItemFor(r.account || '기타', names)); item.actual += r.amount || 0; item.count += 1; }
    const list = [...items.values()].map(i => ({ ...i, remain: i.budget == null ? null : dir === 'in' ? i.actual - i.budget : i.budget - i.actual }));
    const actual = list.reduce((t, i) => t + i.actual, 0), budget = budgeted ? list.reduce((t, i) => t + i.budget, 0) : null;
    return { items: list, budget, actual, remain: budget == null ? null : dir === 'in' ? actual - budget : budget - actual };
  };
  const income = section('in'), expense = section('out');
  return { year: y, budgeted, settled, income, expense,
    balance: { budget: budgeted ? income.budget - expense.budget : null, actual: income.actual - expense.actual },
    unverified: actuals.filter(r => r.status === '확인필요').length };
}

export function summarizeLedger(rows, year) {
  const y = String(year);
  const tx = rows.filter(r => r.type === '거래' && r.year === y).sort((a, b) => a.date.localeCompare(b.date));
  const pledges = rows.filter(r => r.type === '약정' && (!r.year || r.year <= y));
  const monthly = pledges.filter(r => /^매월/.test(r.cycle));
  const estimates = rows.filter(r => r.type === '예상' && r.year === y);
  const annual = rows.filter(r => r.type === '결산' || r.type === '예산');
  const months = [...new Set(tx.map(r => r.month).concat(estimates.map(r => r.month)))].sort().map(month => ({
    month, ...trio(tx.filter(r => r.month === month)),
    estimate: estimates.some(r => r.month === month) ? trio(estimates.filter(r => r.month === month)) : null,
  }));
  const years = [...new Set(annual.map(r => r.year))].sort().map(yy => {
    const list = annual.filter(r => r.year === yy);
    return { year: yy, kind: list.some(r => r.type === '결산') ? '결산' : '예산', ...trio(list),
      lines: list.map(r => ({ dir: r.dir, account: r.account, amount: r.amount })) };
  });
  const byAccount = {};
  for (const r of tx) {
    const key = `${r.dir}|${r.account || '기타'}`;
    byAccount[key] = byAccount[key] || { dir: r.dir, account: r.account || '기타', amount: 0, count: 0 };
    byAccount[key].amount += r.amount || 0; byAccount[key].count += 1;
  }
  const donors = rows.filter(r => r.dir === 'in' && (r.type === '거래' ? r.year === y : r.type === '약정' && (!r.year || r.year <= y)))
    .map(r => ({ name: r.name, account: r.account, amount: r.amount, type: r.type, when: r.type === '거래' ? r.date : r.cycle, status: r.status, note: r.note }));
  const pledgeTotals = trio(monthly);
  const availableYears = [...new Set(rows.filter(r => r.year && r.type !== '약정').map(r => r.year).concat([y]))].sort().reverse();
  return {
    year: y, availableYears, overview: ledgerOverview(rows, y),
    summary: {
      transactions: { ...trio(tx), count: tx.length },
      monthlyPledge: { ...pledgeTotals, count: monthly.length, undecided: monthly.filter(r => r.amount == null).length },
      annualizedPledge: { income: pledgeTotals.income * 12, expense: pledgeTotals.expense * 12, balance: pledgeTotals.balance * 12 },
    },
    accounts: Object.values(byAccount),
    months, years, donors,
    transactions: tx.map(r => ({ date: r.date, dir: r.dir, account: r.account, name: r.name, amount: r.amount, status: r.status, note: r.note })),
    pledges: pledges.map(r => ({ dir: r.dir, account: r.account, name: r.name, amount: r.amount, cycle: r.cycle, since: r.date, status: r.status, note: r.note })),
  };
}

export const seoulYear = (now = new Date()) => String(new Date(now.getTime() + 9 * 3600e3).getUTCFullYear());

export async function givingLedgerResponse(key, url, fetcher = fetch) {
  const ledger = GIVING_LEDGERS[key];
  const headers = { 'content-type': 'application/json; charset=utf-8', 'x-content-type-options': 'nosniff', 'x-ekodi-route': 'giving-ledger' };
  if (!ledger) return new Response(JSON.stringify({ ok: false, error: 'NOT_FOUND' }), { status: 404, headers: { ...headers, 'cache-control': 'no-store' } });
  const requested = String(url.searchParams.get('year') || '');
  const year = /^20\d{2}$/.test(requested) ? requested : seoulYear();
  try {
    let text = '', lastStatus = 0;
    for (const source of csvUrls(ledger)) {
      const res = await fetcher(source, { redirect: 'follow', headers: { accept: 'text/csv,*/*' }, cf: { cacheTtl: GIVING_LEDGER_CACHE_SECONDS, cacheEverything: true } });
      lastStatus = res.status;
      const body = res.ok ? await res.text() : '';
      if (res.ok && body && !/^\s*</.test(body)) { text = body; break; }
    }
    if (!text) throw Object.assign(new Error(`GIVING_LEDGER_SOURCE_${lastStatus}`), { code: 'GIVING_LEDGER_SOURCE_UNAVAILABLE', status: lastStatus });
    const rows = ledgerRowsFromCsv(text);
    const body = { ok: true, workspace: key, organization: ledger.name, source: 'google-sheet', syncedAt: new Date().toISOString(), ...summarizeLedger(rows, year) };
    return new Response(JSON.stringify(body), { status: 200, headers: { ...headers, 'cache-control': `public, max-age=${GIVING_LEDGER_CACHE_SECONDS}` } });
  } catch (error) {
    return new Response(JSON.stringify({ ok: false, workspace: key, error: error?.code || 'GIVING_LEDGER_FAILED', upstream: error?.status || null }), { status: 502, headers: { ...headers, 'cache-control': 'no-store' } });
  }
}
