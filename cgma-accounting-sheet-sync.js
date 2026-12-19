// 청계면상인회 수입·지출 ↔ 원본 구글시트(예: '_상인회예산결산내역') 양방향 동기화.
// - 시트 → 웹: 조회 때 시트를 읽어 마지막 동기화 이후 바뀌었으면 해당 연도 D1 자료를 시트 내용으로 바꾼다.
// - 웹 → 시트: 총무가 웹에서 입력·수정·삭제하면 같은 자리(세부내역 A:D·H, 예결산 항목 A·B·G·I, 통장현황 B·C·D·F·G)에 다시 쓴다.
//   잔액(세부내역 I열)·집행액(예결산 H열 SUMIF)·합계 수식은 시트 수식 그대로 두며, 예산 줄 수가 바뀌면 행을 넣고 빼서 수식 범위를 유지한다.
// - 둘 다 바뀐 경우: 웹 저장 직전에 시트 변경을 먼저 불러오고 다시 저장하도록 알린다(덮어쓰기 방지).
// 시트 주소는 총무가 설정 화면에서 연결하며 저장소에 남기지 않는다.
import { LEDGER_FIRST_ROW, LEDGER_LAST_ROW, ledgerSheetName, budgetSheetName, importRecordsFromSheet, isoToSheetDate, CARRY_IN, CARRY_OUT, carryForwardOf } from './cgma-accounting-core.js';

const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
const a1 = (tab, range) => `'${String(tab).replaceAll("'", "''")}'!${range}`;
export const sheetIdFromUrl = value => /\/spreadsheets\/d\/([A-Za-z0-9_-]{20,100})/.exec(String(value || ''))?.[1] || '';

async function api(access, path, init = {}, fetcher = fetch) {
  const response = await fetcher(`${SHEETS}${path}`, { ...init, headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json', ...(init.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data?.error?.message || `SHEETS_${response.status}`), { status: response.status, code: response.status === 401 ? 'GOOGLE_REAUTH_REQUIRED' : 'CGMA_SHEET_SYNC_FAILED' });
  return data;
}

// 시트 자료를 비교용 정규형으로(서식·잔액·수식 결과는 제외)
export function canonicalOf({ entries = [], budgetItems = [], accounts = [] }) {
  return JSON.stringify({
    e: entries.map(e => [e.date, e.kind, e.kind === '이월' ? '' : e.category, e.description, e.amount]),
    b: budgetItems.map(i => [i.direction, i.name, i.basis, i.budget, i.note || '']),
    a: accounts.map(x => [x.purpose, x.bank, x.number, x.balance ?? null, x.note || '']),
  });
}
export async function digest(value) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function readSheetYear(access, sheetId, year, fetcher = fetch) {
  const meta = await api(access, `/${sheetId}?fields=sheets(properties(sheetId,title))`, {}, fetcher);
  const tabs = new Map((meta.sheets || []).map(s => [s.properties?.title, s.properties?.sheetId]));
  const ledgerTab = ledgerSheetName(year), budgetTab = budgetSheetName(year);
  if (!tabs.has(ledgerTab) || !tabs.has(budgetTab)) return { available: false };
  const ranges = [a1(ledgerTab, `A1:H${LEDGER_LAST_ROW}`), a1(budgetTab, 'A1:I200')];
  const data = await api(access, `/${sheetId}/values:batchGet?majorDimension=ROWS&valueRenderOption=UNFORMATTED_VALUE&${ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&')}`, {}, fetcher);
  const [ledgerValues = [], budgetValues = []] = (data.valueRanges || []).map(v => v.values || []);
  const records = importRecordsFromSheet({ ledgerValues, budgetValues, year });
  const canonical = canonicalOf(records);
  return { available: true, records, budgetValues, ledgerTabId: tabs.get(ledgerTab), budgetTabId: tabs.get(budgetTab), hash: await digest(canonical) };
}

// 예결산 탭의 블록(통장현황·수입예산·지출예산) 행 위치
export function budgetBlocks(budgetValues = []) {
  const blocks = { accounts: [], in: [], out: [] };
  const header = { accounts: 0, in: 0, out: 0 };
  let section = '';
  budgetValues.forEach((row = [], index) => {
    const sheetRow = index + 1, a = String(row[0] ?? '').trim();
    if (/^0\.\s*통장현황/.test(a)) { section = 'accounts'; header.accounts = sheetRow; return; }
    if (/^1\.\s*수입예산/.test(a)) { section = 'in'; return; }
    if (/^2\.\s*지출예산/.test(a)) { section = 'out'; return; }
    if (section === 'accounts') { if (String(row[1] ?? '').trim() && String(row[2] ?? '').trim()) blocks.accounts.push(sheetRow); return; }
    if (section !== 'in' && section !== 'out') return;
    if (a === '항목') { header[section] = sheetRow; return; }
    if (!a) return;
    if (a === '합계') { blocks[section + 'Total'] = sheetRow; section = ''; return; }
    blocks[section].push(sheetRow);
  });
  return { ...blocks, header };
}

// D1 자료를 시트에 쓰기 위한 요청(행 추가·삭제 + 값). 아래 블록부터 처리해 위쪽 행 번호가 바뀌지 않게 한다.
export function buildSheetWrite({ year, entries, items, accounts, budgetValues, budgetTabId }) {
  const ledgerTab = ledgerSheetName(year), budgetTab = budgetSheetName(year);
  const capacity = LEDGER_LAST_ROW - LEDGER_FIRST_ROW + 1;
  // 맨 끝에 차년도 이월금 줄(일자 없음)을 하나 더 쓴다.
  if (entries.length + 1 > capacity) throw Object.assign(new Error('CGMA_SHEET_LEDGER_FULL'), { code: 'CGMA_SHEET_LEDGER_FULL' });
  const ledgerAD = [], ledgerH = [];
  // 2026-12-19 회장 결정: 전년도 이월금은 맨 위(일자 없음), 차년도 이월금은 올해 남은 돈을 지출로 맨 아래(일자 없음).
  const carryForward = carryForwardOf(entries.map(e => ({ ...e, direction: e.kind === '지출' ? 'out' : e.kind === '수입' ? 'in' : 'opening' })));
  const rows = [...entries, { kind: '지출', category: CARRY_OUT, description: `${Number(year) + 1}년으로 이월`, amount: -carryForward, carryOut: true }];
  for (let i = 0; i < capacity; i += 1) {
    const e = rows[i];
    if (!e) { ledgerAD.push(['', '', '', '']); ledgerH.push(['']); continue; }
    const opening = e.kind === '이월';
    // 시작 잔액 줄은 시트에 '수입 / 전년도 이월금'으로 쓴다 → 예결산 탭 SUMIF가 전년도 이월금 수입액을 바로 잡는다.
    ledgerAD.push([opening || e.carryOut ? '' : (isoToSheetDate(e.date) ?? ''), opening ? '수입' : e.kind, opening ? CARRY_IN : (e.category || ''), e.description || '']);
    ledgerH.push([Number(e.amount) || 0]);
  }
  const data = [
    { range: a1(ledgerTab, `A${LEDGER_FIRST_ROW}:D${LEDGER_LAST_ROW}`), values: ledgerAD },
    { range: a1(ledgerTab, `H${LEDGER_FIRST_ROW}:H${LEDGER_LAST_ROW}`), values: ledgerH },
  ];
  // 첫 줄이 전년도 이월이면 I열 시작 잔액도 맞춘다(시트에서 수식이 아닌 값).
  if (entries[0]?.kind === '이월') data.push({ range: a1(ledgerTab, `I${LEDGER_FIRST_ROW}`), values: [[Number(entries[0].amount) || 0]] });

  const blocks = budgetBlocks(budgetValues);
  const structure = [];

  const plan = [];
  const fit = (rows, wanted, insertAfterRow) => {
    // rows: 현재 블록 행 번호들(연속), wanted: 필요한 줄 수. 반환: 최종 행 번호 목록(이 블록 기준, 아래 블록 변화 전)
    const first = rows[0] ?? insertAfterRow + 1;
    const diff = wanted - rows.length;
    if (diff > 0) structure.push({ insertDimension: { range: { sheetId: budgetTabId, dimension: 'ROWS', startIndex: first - 1 + rows.length, endIndex: first - 1 + rows.length + diff }, inheritFromBefore: rows.length > 0 } });
    if (diff < 0) structure.push({ deleteDimension: { range: { sheetId: budgetTabId, dimension: 'ROWS', startIndex: first - 1 + wanted, endIndex: first - 1 + rows.length } } });
    return { first, diff };
  };
  const byDir = dir => items.filter(i => i.direction === dir);
  const outFit = fit(blocks.out, byDir('out').length, blocks.header.out);
  const inFit = fit(blocks.in, byDir('in').length, blocks.header.in);
  const accFit = fit(blocks.accounts, accounts.length, blocks.header.accounts);
  // 값 쓰기: 위 블록의 행 변화만큼 아래 블록 시작 행이 밀린다.
  const accFirst = accFit.first;
  const inFirst = inFit.first + accFit.diff;
  const outFirst = outFit.first + accFit.diff + inFit.diff;
  const sumif = row => `=SUMIF('${ledgerTab}'!$C$${LEDGER_FIRST_ROW}:$C$${LEDGER_LAST_ROW},A${row},'${ledgerTab}'!$H$${LEDGER_FIRST_ROW}:$H$${LEDGER_LAST_ROW})`;
  const itemRows = (list, first) => list.map((item, i) => ({ row: first + i, item }));
  for (const { row, item } of [...itemRows(byDir('in'), inFirst), ...itemRows(byDir('out'), outFirst)]) {
    plan.push({ range: a1(budgetTab, `A${row}:B${row}`), values: [[item.name, item.basis || '']] });
    plan.push({ range: a1(budgetTab, `G${row}:I${row}`), values: [[Number(item.budget) || 0, sumif(row), item.note || '']] });
  }
  accounts.forEach((acc, i) => {
    const row = accFirst + i;
    plan.push({ range: a1(budgetTab, `B${row}:D${row}`), values: [[acc.purpose, acc.bank, acc.number || '']] });
    plan.push({ range: a1(budgetTab, `F${row}:G${row}`), values: [[acc.balance == null ? '' : Number(acc.balance), acc.note || '']] });
  });
  // 합계 행 수식 범위(SUM(G10:G15) 등)는 행 추가·삭제 때 시트가 자동으로 조정한다.

  return { structure, ledgerData: data, budgetData: plan };
}

export async function writeSheetYear(access, sheetId, payload, fetcher = fetch) {
  const { structure, ledgerData, budgetData } = buildSheetWrite(payload);
  if (structure.length) await api(access, `/${sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: structure }) }, fetcher);
  // 세부내역은 RAW(일자 260105를 숫자 그대로), 예결산은 USER_ENTERED(집행액 SUMIF 수식 유지).
  await api(access, `/${sheetId}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: ledgerData }) }, fetcher);
  if (budgetData.length) await api(access, `/${sheetId}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data: budgetData.map(d => ({ ...d, values: d.values.map(row => row.map(v => typeof v === 'string' && /^[=+\-@]/.test(v) && !v.startsWith('=SUMIF(') ? `'${v}` : v)) })) }) }, fetcher);
}
