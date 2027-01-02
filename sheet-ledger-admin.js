// 에코디교회·에코디선교회 원장(구글시트) ↔ 웹 관리 양방향 동기화.
// - 원본은 언제나 구글시트다. 웹 저장은 시트에 바로 쓰고, 시트에서 직접 고친 내용은 다음 조회 때 그대로 웹에 보인다.
// - 덮어쓰기 방지: 수정·삭제 때 화면이 읽었던 그 행의 값(expect)과 시트의 현재 값이 다르면 저장하지 않고 새로 불러오게 한다.
// - 두 기관의 원장은 서로 섞지 않는다(기관별 시트·기관별 권한).
// - 후원·재정 원장은 공개원장(개인 이름은 가운데 글자 가림), 교인·회원명부는 비공개(사이트 관리자만 열람).
// - 주민등록번호·계좌번호는 어떤 원장에도 받지 않는다.
import {
  CARE_COLUMNS, CARE_INPUT_COLUMNS, CARE_STATUSES, CARE_TYPES, CHURCH_OFFICES, FAITH_LEVELS, ROSTER_BASE_COLUMNS, ROSTER_ID_COLUMN, ROSTER_STAT_COLUMNS,
  canManageCare, composeCareRecord, defaultStatYear, kstStamp, newMemberId, normalizePhone,
} from './church-roster-care.js';
import { FINANCE_COLUMNS, cleanFormValues, financeSum, hasFinance } from './church-statistics-form.js';
import { REPORT_COLUMNS, REPORT_JSON_COLUMNS, REPORT_FIELDS, REPORT_GUIDES, REPORT_INPUTS, REPORT_MONEY, VERIFIED_FORM, churchReport, ledgerTotals } from './church-statistics-report.js';
import { addEvidence, assertEvidenceRoom, checkEvidenceImage, evidenceImageResponse, listEvidence, removeEvidence } from './ledger-evidence.js';
export const SHEET_LEDGER_PATH = '/sheet-ledger';
// 증빙번호: 내역과 증빙 이미지를 잇는 번호. 첫 이미지를 올릴 때 원장 행에 적히므로 행이 옮겨지거나 내용이 바뀌어도 증빙이 따라간다.
// 원장은 공개 문서지만 번호만으로는 이미지를 볼 수 없다(관리자 로그인 필요).
const EVIDENCE_COLUMN = '증빙번호';
const GIVING_COLUMNS = Object.freeze(['일자', '구분', '계정', '후원자·항목', '금액', '유형', '주기', '상태', '비고', EVIDENCE_COLUMN]);
export const SHEET_LEDGERS = Object.freeze({
  'giving/ekodichurch': { title: '에코디교회 후원·재정 공개원장', org: '에코디교회', sheetId: '1_Sxt9W0l6TJJCqK7fCsOYuqlyglZqbMBYPYNRGqql-k', gid: 0, visibility: 'public',
    tenants: ['ekodi-church', 'ekodichurch'], columns: GIVING_COLUMNS, autoColumns: [EVIDENCE_COLUMN], evidenceColumn: EVIDENCE_COLUMN, required: ['구분', '후원자·항목', '금액'], numeric: ['금액'], dates: ['일자'],
    choices: { 구분: ['수입', '지출'], 유형: ['거래', '약정', '예상', '결산', '예산'] }, mask: '후원자·항목' },
  'giving/ekodimission': { title: '에코디선교회 후원·재정 공개원장', org: '에코디선교회', sheetId: '1760B2X9k3LWXWGMeHPGF8zqQw-5COQeNZhWyqa2iGAc', gid: 0, visibility: 'public',
    tenants: ['ekodimission', 'mission'], columns: GIVING_COLUMNS, autoColumns: [EVIDENCE_COLUMN], evidenceColumn: EVIDENCE_COLUMN, required: ['구분', '후원자·항목', '금액'], numeric: ['금액'], dates: ['일자'],
    choices: { 구분: ['수입', '지출'], 유형: ['거래', '약정', '예상', '결산', '예산'] }, mask: '후원자·항목' },
  'roster/ekodichurch': { title: '에코디교회 교인명부 원장', org: '에코디교회', sheetId: '1hyAmTzhRKC1j5-Npcq8R4aDyPOj7mpv_fmL3sNSVJcg', gid: 0, visibility: 'private',
    tenants: ['ekodi-church', 'ekodichurch'], columns: [...ROSTER_BASE_COLUMNS, ...ROSTER_STAT_COLUMNS, ROSTER_ID_COLUMN], required: ['이름', '연락처'], numeric: [], dates: ['등록일', '생년월일', '신급일'],
    // autoColumns: 원장 머리줄에 없으면 빈 값으로 읽고 첫 저장 때 열을 더한다. strict: 정해진 값만 받는다(교세통계 집계 기준).
    autoColumns: [...ROSTER_STAT_COLUMNS, ROSTER_ID_COLUMN], idColumn: ROSTER_ID_COLUMN, phones: ['연락처'], strict: ['성별', '신급', '시무구분'], stats: ROSTER_STAT_COLUMNS, care: true,
    choices: { 구분: ['교인', '새가족', '출석인'], 상태: ['재적', '휴면', '이명', '별세'], 성별: ['남', '여'], 신급: FAITH_LEVELS, 시무구분: ['시무', '은퇴', '기타'], '직분·역할': CHURCH_OFFICES, 교회학교: ['영아부', '유치부', '아동부', '중고등부', '청년부', '교사'] } },
  'roster/ekodimission': { title: '에코디선교회 회원명부 원장', org: '에코디선교회', sheetId: '1qLdiFoywj--st31RfQQKT269S_J07p9I2ifcGsYFhww', gid: 0, visibility: 'private',
    tenants: ['ekodimission', 'mission'], columns: ['이름', '구분', '상태', '가입일', '연락처', '생년월일', '이메일', '소속', '역할', '비고'], required: ['이름'], numeric: [], dates: ['가입일', '생년월일'],
    // 생년월일(2027-01-03 소유자 지시): 원장 머리줄에 없으면 첫 저장 때 오른쪽 끝에 더한다.
    autoColumns: ['생년월일'],
    choices: { 구분: ['정회원', '후원회원', '협력교회', '협력단체'], 상태: ['활동', '휴면', '탈퇴'] } },
});
// 돌봄이력: 교인명부와 같은 문서의 별도 탭. 탭이 없으면 첫 기록 때 만든다.
const CARE_LEDGER = Object.freeze({ title: '에코디교회 돌봄이력', org: '에코디교회', sheetId: SHEET_LEDGERS['roster/ekodichurch'].sheetId, tabTitle: '돌봄이력',
  columns: CARE_COLUMNS, autoColumns: CARE_COLUMNS, required: ['유형'], numeric: [], dates: ['일자', '예정일'], strict: ['유형', '상태'], long: ['내용', '다음 행동'], choices: { 유형: CARE_TYPES, 상태: CARE_STATUSES } });
// 교세통계 직접 입력값: 연도별 한 줄.
const REPORT_LEDGER = Object.freeze({ title: '에코디교회 교세통계', org: '에코디교회', sheetId: SHEET_LEDGERS['roster/ekodichurch'].sheetId, tabTitle: '교세통계',
  columns: REPORT_COLUMNS, autoColumns: REPORT_COLUMNS, required: ['연도'], numeric: REPORT_MONEY, dates: [], phones: ['교회전화'], long: REPORT_FIELDS.notes, serverOnly: REPORT_JSON_COLUMNS });
export const SHEET_LEDGER_ADMIN_ROLES = new Set(['platform_admin', 'tenant_admin', 'workspace_admin', 'owner', 'admin', 'manager', 'client_admin']);
const ROUTE = /^\/sheet-ledger\/(giving|roster)\/(ekodichurch|ekodimission)(?:\/rows(?:\/(\d{1,5}))?|\/(care)(?:\/(C\d{6}-[0-9a-f]{6}))?|\/(statistics)|\/(birthdays)(?:\/(\d{1,5}))?)?\/?$/;
const EVIDENCE_ROUTE = /^\/sheet-ledger\/(giving\/(?:ekodichurch|ekodimission))\/(?:rows\/(\d{1,5})\/evidence|evidence\/([0-9a-f-]{36}))\/?$/;
const EVIDENCE_ID = /^E\d{6}-[0-9a-f]{12}$/;
const newEvidenceId = () => `E${kstStamp().replace(/\D/g, '').slice(2, 8)}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
const MAX_ROWS = 3000;
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
// 주민등록번호(######-#######)·긴 계좌번호 형태는 받지 않는다.
// 휴대전화 번호(010-1234-5678)는 계좌번호 형태로 보지 않는다.
const MOBILE = /(?<![\d-])01[016789]-\d{3,4}-\d{4}(?![\d-])/g;
const FORBIDDEN = [/\d{6}\s*-\s*[1-4]\d{6}/, /\d{3,6}-\d{2,6}-\d{4,8}(?:-\d{1,4})?/];

export function parseSheetLedgerRoute(subpath) {
  const m = ROUTE.exec(String(subpath || ''));
  if (!m) return null;
  const key = `${m[1]}/${m[2]}`;
  if ((m[4] || m[6]) && !SHEET_LEDGERS[key].care) return null;
  if (m[7] && m[1] !== 'roster') return null;
  return { key, ledger: SHEET_LEDGERS[key], birthdays: Boolean(m[7]), birthRow: m[8] ? Number(m[8]) : null, care: Boolean(m[4]), careId: m[5] || '', statistics: Boolean(m[6]), row: m[3] ? Number(m[3]) : null, rowsPath: /\/rows(\/|$)/.test(subpath) };
}
export const sheetLedgerUrl = key => { const l = SHEET_LEDGERS[key]; return l ? `https://docs.google.com/spreadsheets/d/${l.sheetId}/edit#gid=${l.gid}` : ''; };

// 개인 이름 가운데 글자 가리기(교회·단체명이 앞에 붙은 경우 마지막 단어만): 박은희 → 박○희, 로뎀교회 정순이 → 로뎀교회 정○이
export function maskPersonName(value) {
  const parts = String(value || '').trim().split(/\s+/);
  const last = parts.pop() || '';
  if (!/^[가-힣]{2,4}$/.test(last) || /(교회|선교회|봉사|팀|회|부|단|재단|협회|센터)$/.test(last)) return [...parts, last].join(' ');
  const masked = last.length === 2 ? `${last[0]}○` : `${last[0]}${'○'.repeat(last.length - 2)}${last.at(-1)}`;
  return [...parts, masked].join(' ');
}
const cellText = v => String(v ?? '').replace(/\r\n?/g, '\n').trim();
export function normalizeLedgerDate(value) {
  const v = cellText(value);
  if (!v) return '';
  const m = /^(20\d{2}|19\d{2})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})\s*일?$/.exec(v);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${m[1]}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// 웹 입력 한 줄을 검사·정리한다. 실패 시 { error } 를 돌려준다.
export function validateLedgerRow(ledger, input = {}, { maskName = false } = {}) {
  const out = {};
  for (const col of ledger.columns) {
    let v = cellText(input[col]);
    // 서버가 검사해 만든 칸(교세통계 세부값)은 화면 입력으로 받지 않는다.
    if (ledger.serverOnly?.includes(col)) { out[col] = ''; continue; }
    if (v.length > (col === '주소' || col === '비고' || ledger.long?.includes(col) ? 300 : 120)) return { error: `${col} 항목이 너무 깁니다.` };
    if (FORBIDDEN.some((re, i) => !(i && ledger.phones?.includes(col)) && re.test(v.replace(MOBILE, '')))) return { error: `${col}에 주민등록번호·계좌번호 형태는 넣을 수 없습니다.` };
    if (ledger.numeric.includes(col) && v) {
      const digits = v.replace(/[,\s원₩]/g, '');
      if (!/^\d{1,12}$/.test(digits)) return { error: `${col}은 숫자(원)만 입력합니다.` };
      v = String(Number(digits));
    }
    if (ledger.phones?.includes(col) && v) {
      const phone = normalizePhone(v);
      if (phone === null) return { error: `${col}는 010-1234-5678 형식으로 입력합니다(해외 번호는 +로 시작).` };
      v = phone;
    }
    if (ledger.strict?.includes(col) && v && !ledger.choices[col].includes(v)) return { error: `${col}은 ${ledger.choices[col].join('·')} 중 하나입니다.` };
    if (ledger.dates.includes(col) && v) {
      const d = normalizeLedgerDate(v);
      if (d === null) return { error: `${col}은 2026-12-20 형식으로 입력합니다.` };
      v = d;
    }
    if (ledger.choices?.[col] && v && ledger.choices[col].includes(v) === false && ledger.required.includes(col)) return { error: `${col}은 ${ledger.choices[col].join('·')} 중 하나입니다.` };
    out[col] = v;
  }
  for (const col of ledger.required) if (!out[col]) return { error: `${col}은 반드시 입력합니다.` };
  if (ledger.mask && maskName) out[ledger.mask] = maskPersonName(out[ledger.mask]);
  if (ledger.choices?.유형 && !out.유형) out.유형 = '거래';
  return { row: out };
}

const a1 = (tab, range) => `'${String(tab).replaceAll("'", "''")}'!${range}`;
async function sheetsApi(access, path, init = {}, fetcher = fetch) {
  const res = await fetcher(`${SHEETS}${path}`, { ...init, headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json', ...(init.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message = data?.error?.message || `SHEETS_${res.status}`;
    throw Object.assign(new Error(message), { status: res.status, code: res.status === 401 ? 'GOOGLE_REAUTH_REQUIRED' : res.status === 403 || res.status === 404 ? 'SHEET_LEDGER_ACCESS_DENIED' : 'SHEET_LEDGER_SYNC_FAILED' });
  }
  return data;
}

// 원장 탭 전체를 읽는다: 머리줄로 열 위치를 찾아(열 순서·추가 열 허용) 행 번호와 함께 돌려준다.
export async function readLedger(access, ledger, fetcher = fetch) {
  const meta = await sheetsApi(access, `/${ledger.sheetId}?fields=sheets(properties(sheetId,title,index,gridProperties(columnCount)))`, {}, fetcher);
  const tabs = (meta.sheets || []).map(s => s.properties || {});
  // 탭 이름으로 찾는 원장(돌봄이력)은 다른 탭으로 대신하지 않는다.
  const tab = ledger.tabTitle ? tabs.find(t => t.title === ledger.tabTitle) : tabs.find(t => Number(t.sheetId) === Number(ledger.gid)) || tabs.sort((a, b) => (a.index || 0) - (b.index || 0))[0];
  if (ledger.tabTitle && !tab) return { tab: null, header: [], at: Object.fromEntries(ledger.columns.map(c => [c, -1])), rows: [], width: ledger.columns.length };
  if (!tab?.title) throw Object.assign(new Error('SHEET_LEDGER_TAB_MISSING'), { code: 'SHEET_LEDGER_TAB_MISSING', status: 404 });
  const data = await sheetsApi(access, `/${ledger.sheetId}/values/${encodeURIComponent(a1(tab.title, `A1:Z${MAX_ROWS + 1}`))}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, {}, fetcher);
  const values = data.values || [];
  const header = (values[0] || []).map(cellText);
  const at = Object.fromEntries(ledger.columns.map(c => [c, header.indexOf(c)]));
  const missing = ledger.columns.filter(c => at[c] < 0 && !ledger.autoColumns?.includes(c));
  if (missing.length) throw Object.assign(new Error(`원장 머리줄에 ${missing.join(', ')} 열이 없습니다.`), { code: 'SHEET_LEDGER_HEADER_INVALID', status: 409 });
  const rows = [];
  values.slice(1).forEach((raw, i) => {
    const cells = (raw || []).map(cellText);
    if (!cells.some(Boolean)) return;
    rows.push({ row: i + 2, raw: cells, values: Object.fromEntries(ledger.columns.map(c => [c, cells[at[c]] || ''])) });
  });
  return { tab, header, at, rows, width: Math.max(header.length, ledger.columns.length) };
}

// 쓰기 전에 자동 열·탭을 갖춘다: 탭이 없으면 만들고, 머리줄에 없는 자동 열은 오른쪽 끝에 더한다. 기존 열과 값은 건드리지 않는다.
async function readLedgerForWrite(access, ledger, fetcher) {
  let sheet = await readLedger(access, ledger, fetcher);
  if (!ledger.autoColumns) return sheet;
  if (!sheet.tab) {
    await sheetsApi(access, `/${ledger.sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: ledger.tabTitle, gridProperties: { rowCount: 1000, columnCount: 26, frozenRowCount: 1 } } } }] }) }, fetcher);
    sheet = await readLedger(access, ledger, fetcher);
  }
  const add = ledger.autoColumns.filter(c => sheet.at[c] < 0);
  if (!add.length) return sheet;
  // 머리줄 없이 값만 있는 열을 덮지 않도록 자료가 있는 마지막 열 다음부터 더한다.
  const start = Math.max(sheet.header.length, ...sheet.rows.map(r => r.raw.length));
  const need = start + add.length, have = Number(sheet.tab.gridProperties?.columnCount || 26);
  if (need > 26) throw Object.assign(new Error('원장 문서에 새 항목을 더할 열이 부족합니다. 쓰지 않는 오른쪽 열을 정리해 주세요.'), { code: 'SHEET_LEDGER_COLUMNS_FULL', status: 409 });
  if (need > have) await sheetsApi(access, `/${ledger.sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{ appendDimension: { sheetId: sheet.tab.sheetId, dimension: 'COLUMNS', length: need - have } }] }) }, fetcher);
  await sheetsApi(access, `/${ledger.sheetId}/values/${encodeURIComponent(a1(sheet.tab.title, `${colLetter(start)}1:${colLetter(need - 1)}1`))}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [add] }) }, fetcher);
  return readLedger(access, ledger, fetcher);
}

// 원래 행의 다른 열(머리줄에 사용자가 더한 열)은 그대로 두고 원장 열만 바꾼 행 배열
function composeRow(sheet, values, base = []) {
  const out = Array.from({ length: sheet.width }, (_, i) => base[i] ?? '');
  for (const [col, idx] of Object.entries(sheet.at)) if (idx >= 0) out[idx] = values[col] ?? '';
  return out;
}
const sameRow = (ledger, a = {}, b = {}) => ledger.columns.every(c => cellText(a[c]) === cellText(b[c]));
const colLetter = n => { let s = ''; n += 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

export async function createLedgerRow(access, ledger, values, fetcher = fetch) {
  const sheet = await readLedgerForWrite(access, ledger, fetcher);
  if (sheet.rows.length >= MAX_ROWS) throw Object.assign(new Error('원장 행 수 한도를 넘었습니다.'), { code: 'SHEET_LEDGER_FULL', status: 409 });
  const target = (sheet.rows.at(-1)?.row || 1) + 1;
  await sheetsApi(access, `/${ledger.sheetId}/values/${encodeURIComponent(a1(sheet.tab.title, `A${target}:${colLetter(sheet.width - 1)}${target}`))}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [composeRow(sheet, values)] }) }, fetcher);
  return { row: target };
}
export async function updateLedgerRow(access, ledger, rowNumber, values, expect, fetcher = fetch) {
  const sheet = await readLedgerForWrite(access, ledger, fetcher);
  const current = sheet.rows.find(r => r.row === rowNumber);
  if (!current || !sameRow(ledger, current.values, expect)) throw Object.assign(new Error('원장이 그사이 바뀌었습니다. 새로 불러온 뒤 다시 저장해 주세요.'), { code: 'SHEET_LEDGER_CONFLICT', status: 409 });
  await sheetsApi(access, `/${ledger.sheetId}/values/${encodeURIComponent(a1(sheet.tab.title, `A${rowNumber}:${colLetter(sheet.width - 1)}${rowNumber}`))}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [composeRow(sheet, values, current.raw)] }) }, fetcher);
  return { row: rowNumber };
}
export async function deleteLedgerRow(access, ledger, rowNumber, expect, fetcher = fetch) {
  const sheet = await readLedger(access, ledger, fetcher);
  const current = sheet.rows.find(r => r.row === rowNumber);
  if (!current || !sameRow(ledger, current.values, expect)) throw Object.assign(new Error('원장이 그사이 바뀌었습니다. 새로 불러온 뒤 다시 삭제해 주세요.'), { code: 'SHEET_LEDGER_CONFLICT', status: 409 });
  await sheetsApi(access, `/${ledger.sheetId}:batchUpdate`, { method: 'POST', body: JSON.stringify({ requests: [{ deleteDimension: { range: { sheetId: sheet.tab.sheetId, dimension: 'ROWS', startIndex: rowNumber - 1, endIndex: rowNumber } } }] }) }, fetcher);
  return { row: rowNumber, deleted: current.values };
}

// 사이트 관리자 확인: 에코디 통합 로그인(Supabase) 토큰 → 해당 기관 운영공간의 관리자 역할(최고관리자 포함)
export async function sheetLedgerSession(request, ledger, deps, { careOnly = false } = {}) {
  const auth = String(request.headers.get('authorization') || '');
  const token = /^Bearer\s+(.+)$/i.exec(auth)?.[1]?.trim() || '';
  if (!token || token.split('.').length !== 3) return { error: { status: 401, code: 'SHEET_LEDGER_LOGIN_REQUIRED', message: '로그인이 필요합니다.' } };
  try {
    const [user, contexts] = await Promise.all([
      deps.supabaseJson('/auth/v1/user', token),
      deps.supabaseJson('/rest/v1/rpc/current_site_activity_contexts', token, { method: 'POST', body: '{}' }),
    ]);
    const list = Array.isArray(contexts) ? contexts : [];
    const context = list.find(c => ledger.tenants.includes(String(c?.tenant || '').toLowerCase()) || ledger.tenants.includes(String(c?.site || '').toLowerCase()));
    const role = String(context?.authorization_role || '').toLowerCase();
    const full = SHEET_LEDGER_ADMIN_ROLES.has(role), care = Boolean(ledger.care) && canManageCare(role);
    if (!user?.email || !context || !(full || (careOnly && care))) return { error: { status: 403, code: 'SHEET_LEDGER_FORBIDDEN', message: `${ledger.org} 사이트관리 권한이 필요합니다.` } };
    return { session: { email: String(user.email).toLowerCase(), role, full, care } };
  } catch (error) {
    const status = Number(error?.status || 0);
    if (status === 401 || status === 403) return { error: { status: 401, code: 'SHEET_LEDGER_LOGIN_EXPIRED', message: '로그인이 만료되었습니다. 다시 로그인해 주세요.' } };
    return { error: { status: 503, code: 'SHEET_LEDGER_AUTH_UNAVAILABLE', message: '권한을 확인할 수 없습니다. 잠시 뒤 다시 시도해 주세요.' } };
  }
}

const jsonReply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-ekodi-route': 'sheet-ledger-admin' } });
const publicLedger = (key, ledger) => ({ key, title: ledger.title, org: ledger.org, visibility: ledger.visibility, columns: ledger.columns, required: ledger.required, numeric: ledger.numeric, dates: ledger.dates, choices: ledger.choices || {}, maskColumn: ledger.mask || '', phones: ledger.phones || [], strict: ledger.strict || [], stats: ledger.stats || [], idColumn: ledger.idColumn || '', evidenceColumn: ledger.evidenceColumn || '', sheetUrl: sheetLedgerUrl(key) });

const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const checked = (ledger, input, options) => { const out = validateLedgerRow(ledger, input, options); if (out.error) throw fail(422, 'VALIDATION_FAILED', out.error); return out.row; };
// 돌봄 담당(명부 관리 권한 없음)에게는 돌볼 교인을 찾는 데 필요한 항목만 보낸다.
const CARE_VIEW_COLUMNS = ['이름', '구분', '상태', ROSTER_ID_COLUMN];

// 화면에 보낼 원장 전체. 교회 교인명부는 돌봄 이력을 함께 보낸다(교세통계는 별도 메뉴).
async function ledgerView(access, key, ledger, session, fetcher, evidenceStore) {
  const [sheet, care, evidence] = await Promise.all([readLedger(access, ledger, fetcher), session.care ? readLedger(access, CARE_LEDGER, fetcher) : null,
    // 증빙 목록을 못 읽어도 원장은 보인다(evidence: null → 화면에서 증빙 버튼만 쉰다).
    ledger.evidenceColumn && evidenceStore ? listEvidence(evidenceStore, key).catch(error => { console.error('Ledger evidence list unavailable', error?.message || error); return null; }) : null]);
  const view = { ledger: publicLedger(key, ledger), rows: sheet.rows.map(r => ({ row: r.row, values: r.values })), syncedAt: new Date().toISOString() };
  if (ledger.evidenceColumn) view.evidence = evidence;
  if (!ledger.care) return view;
  if (!session.full) {
    view.rows = view.rows.map(r => ({ row: r.row, values: Object.fromEntries(CARE_VIEW_COLUMNS.map(c => [c, r.values[c]])) }));
    view.ledger = { ...view.ledger, columns: CARE_VIEW_COLUMNS, readOnly: true, sheetUrl: '' };
  }
  if (care) view.care = { types: CARE_TYPES, statuses: CARE_STATUSES, records: care.rows.map(r => r.values) };
  return view;
}

// 교세통계 메뉴: 명부 자동 집계 + 연도별 직접 입력값 + 총회 제출본 + 수입지출 원장 참고 합계
const parsedCell = text => { try { const v = JSON.parse(text || 'null'); return v && typeof v === 'object' ? v : null; } catch { return null; } };
function reportEntry(row) {
  if (!row) return { input: null, detail: {}, submission: null };
  const { 세부입력, 총회제출본, ...input } = row.values;
  const detail = parsedCell(세부입력) || {};
  // 세부 칸이 생기기 전에 저장한 결산 항목은 그대로 이어서 보여 준다.
  if (!hasFinance(detail)) for (const [key, col] of Object.entries(FINANCE_COLUMNS)) if (input[col]) detail[key] = input[col];
  return { input, detail, submission: parsedCell(총회제출본) };
}
async function statisticsView(access, ledger, year, fetcher) {
  const [roster, saved, giving] = await Promise.all([readLedger(access, ledger, fetcher), readLedger(access, REPORT_LEDGER, fetcher),
    readLedger(access, SHEET_LEDGERS['giving/ekodichurch'], fetcher).catch(() => null)]);
  const of = y => reportEntry(saved.rows.find(r => r.values.연도 === String(y))), now = of(year), before = of(year - 1);
  return { report: churchReport(roster.rows.map(r => r.values), year), fields: REPORT_FIELDS, money: REPORT_MONEY, verifiedForm: VERIFIED_FORM, guide: REPORT_GUIDES[year] || null,
    input: now.input, detail: now.detail, submission: now.submission, previous: before.input, previousDetail: before.detail, previousSubmission: before.submission,
    ledgerTotals: giving ? ledgerTotals(giving.rows.map(r => r.values), year) : null, syncedAt: new Date().toISOString() };
}
const forbiddenText = (value, phone) => FORBIDDEN.some((re, i) => !(i && phone) && re.test(value.replace(MOBILE, '')));
const formValues = (input, counts) => { const out = cleanFormValues(input, { counts, forbidden: forbiddenText }); if (out.error) throw fail(422, 'VALIDATION_FAILED', out.error); return out.values; };
async function saveStatistics(access, year, body, session, fetcher) {
  const current = (await readLedger(access, REPORT_LEDGER, fetcher)).rows.find(r => r.values.연도 === String(year));
  const saved = reportEntry(current);
  const submitting = body.submission && typeof body.submission === 'object';
  let input = body.values || {}, detail = body.detail ? formValues(body.detail, false) : saved.detail, submission = saved.submission;
  if (submitting) {
    // 총회에 낸 집계표를 그대로 보관한다. 직접 입력한 값이 이미 있으면 바꾸지 않고 빈 항목만 채운다.
    if (Number(body.submission.year) !== year) throw fail(422, 'VALIDATION_FAILED', '집계표의 기준연도가 고른 연도와 다릅니다.');
    const official = formValues(body.submission.values, true);
    const date = /^20\d{2}-\d{2}-\d{2}$/.test(body.submission.submittedOn || '') ? body.submission.submittedOn : '';
    submission = { 기준일: `${year}-12-31`, 제출일: date, 값: official };
    const columns = body.submission.columns || {};
    input = Object.fromEntries(REPORT_INPUTS.map(c => [c, saved.input?.[c] || columns[c] || '']));
    detail = { ...formValues(body.submission.values, false), ...saved.detail };
  }
  const values = checked(REPORT_LEDGER, { ...Object.fromEntries(REPORT_INPUTS.map(c => [c, input[c] ?? ''])), 연도: String(year) });
  if (hasFinance(detail)) {
    for (const [key, col] of Object.entries(FINANCE_COLUMNS)) values[col] = detail[key] || '';
    Object.assign(values, { 경상수입: String(financeSum(detail, '경상수입')), 경상지출: String(financeSum(detail, '경상지출')), 선교비: String(Number(detail['재정.국내선교비'] || 0) + Number(detail['재정.국외선교비'] || 0)) });
  }
  Object.assign(values, { 수정자: session.email, 최종수정: kstStamp(), 세부입력: Object.keys(detail).length ? JSON.stringify(detail) : '', 총회제출본: submission ? JSON.stringify(submission) : '' });
  // 다른 사람이 그사이 저장했으면 덮어쓰지 않는다.
  if (cellText(current?.values.최종수정) !== cellText(body.expect?.최종수정) || Boolean(current) !== Boolean(body.expect)) throw fail(409, 'SHEET_LEDGER_CONFLICT', '교세통계 입력값이 그사이 바뀌었습니다. 새로 불러온 뒤 다시 저장해 주세요.');
  if (current) return updateLedgerRow(access, REPORT_LEDGER, current.row, values, current.values, fetcher);
  return createLedgerRow(access, REPORT_LEDGER, values, fetcher);
}

// 돌봄 이력 등록·수정·삭제. 교인번호가 아직 없는 교인은 첫 기록 때 번호를 받는다.
async function mutateCare(access, ledger, route, method, body, session, fetcher) {
  if (method === 'POST') {
    const input = checked(CARE_LEDGER, body.values || {});
    const roster = await readLedgerForWrite(access, ledger, fetcher);
    const member = roster.rows.find(r => r.row === Number(body.member?.row));
    if (!member || member.values.이름 !== cellText(body.member?.name) || member.values[ROSTER_ID_COLUMN] !== cellText(body.member?.id)) throw fail(409, 'SHEET_LEDGER_CONFLICT', '교인명부가 그사이 바뀌었습니다. 새로 불러온 뒤 다시 저장해 주세요.');
    let id = member.values[ROSTER_ID_COLUMN];
    if (!id) {
      id = newMemberId();
      await updateLedgerRow(access, ledger, member.row, { ...member.values, [ROSTER_ID_COLUMN]: id }, member.values, fetcher);
    }
    const record = composeCareRecord(Object.fromEntries(CARE_INPUT_COLUMNS.map(c => [c, input[c]])), { member: { id, name: member.values.이름 }, actor: session.email });
    await createLedgerRow(access, CARE_LEDGER, record, fetcher);
    return { id: record.기록번호 };
  }
  const care = await readLedger(access, CARE_LEDGER, fetcher);
  const current = care.rows.find(r => r.values.기록번호 === route.careId);
  if (!current || !CARE_INPUT_COLUMNS.every(c => cellText(current.values[c]) === cellText(body.expect?.[c]))) throw fail(409, 'SHEET_LEDGER_CONFLICT', '돌봄 이력이 그사이 바뀌었습니다. 새로 불러온 뒤 다시 시도해 주세요.');
  if (method === 'DELETE') { await deleteLedgerRow(access, CARE_LEDGER, current.row, current.values, fetcher); return { id: route.careId, deleted: true }; }
  // 보내지 않은 항목은 지금 값을 유지한다(「완료 처리」는 상태만 보낸다).
  const merged = Object.fromEntries(CARE_INPUT_COLUMNS.map(c => [c, body.values?.[c] ?? current.values[c]]));
  const input = checked(CARE_LEDGER, merged);
  const record = composeCareRecord(Object.fromEntries(CARE_INPUT_COLUMNS.map(c => [c, input[c]])), { current: current.values, actor: session.email });
  await updateLedgerRow(access, CARE_LEDGER, current.row, record, current.values, fetcher);
  return { id: route.careId };
}

// 에코디 주소록 「교인명부·회원명부」 탭(CONTACTS-ROSTER-BIRTHDAY-001): 생년월일 확인에 필요한 칸만 보내고, 생년월일 한 칸만 고친다.
// 권한은 명부 관리와 같다(해당 기관 사이트관리자). 주소·비고·돌봄이력은 보내지 않는다.
const BIRTHDAY_COLUMNS = ['이름', '구분', '상태', '연락처', '생년월일'];
async function birthdayView(access, key, ledger, fetcher) {
  const sheet = await readLedger(access, ledger, fetcher);
  return { ledger: { key, title: ledger.title, org: ledger.org }, syncedAt: new Date().toISOString(),
    rows: sheet.rows.map(r => ({ row: r.row, values: Object.fromEntries(BIRTHDAY_COLUMNS.map(c => [c, r.values[c] || ''])) })) };
}
export function checkBirthDate(value, today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10)) {
  const v = cellText(value);
  if (!v) return '';
  const d = normalizeLedgerDate(v), parsed = d ? new Date(`${d}T00:00:00Z`) : null;
  if (!d || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== d || d < '1900-01-01' || d > today) throw fail(422, 'VALIDATION_FAILED', '생년월일을 1977-10-19 형식의 실제 날짜로 입력해 주세요.');
  return d;
}
async function saveBirthday(access, ledger, rowNumber, body, fetcher) {
  const birth = checkBirthDate(body.birth);
  const current = (await readLedger(access, ledger, fetcher)).rows.find(r => r.row === rowNumber);
  if (!current || current.values.이름 !== cellText(body.expect?.이름) || current.values.생년월일 !== cellText(body.expect?.생년월일)) throw fail(409, 'SHEET_LEDGER_CONFLICT', '명부가 그사이 바뀌었습니다. 새로 불러온 뒤 다시 저장해 주세요.');
  return updateLedgerRow(access, ledger, rowNumber, { ...current.values, 생년월일: birth }, current.values, fetcher);
}

const errorReply = error => {
  const status = [401, 403, 404, 409, 422].includes(Number(error?.status)) ? (Number(error.status) === 401 ? 503 : Number(error.status)) : Number(error?.status) === 503 && error?.code ? 503 : 502;
  const message = error?.code === 'SHEET_LEDGER_ACCESS_DENIED' ? '에코디 기본 Google 연결 계정이 이 원장을 편집할 수 없습니다. 원장 공유 설정을 확인해 주세요.'
    : error?.code === 'GOOGLE_REAUTH_REQUIRED' ? '에코디 기본 Google 연결을 다시 승인해야 합니다.' : String(error?.message || '원장 동기화에 실패했습니다.');
  return jsonReply({ ok: false, code: error?.code || 'SHEET_LEDGER_FAILED', error: message }, status);
};

// 내역별 증빙 이미지: 올리기(rows/{n}/evidence, multipart file+expect) · 보기 · 삭제. 그 기관 원장의 관리자만 쓴다.
async function handleLedgerEvidence(request, match, deps) {
  const [, key, row, id] = match, ledger = SHEET_LEDGERS[key], method = request.method.toUpperCase();
  if (!(row ? ['POST'] : ['GET', 'DELETE']).includes(method)) return jsonReply({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
  const auth = await sheetLedgerSession(request, ledger, deps);
  if (auth.error) return jsonReply({ ok: false, code: auth.error.code, error: auth.error.message }, auth.error.status);
  const actor = auth.session.email, store = deps.evidence;
  try {
    if (method === 'GET') return await evidenceImageResponse(store, { scope: key, id });
    if (method === 'DELETE') {
      const { entryId } = await removeEvidence(store, { scope: key, id, actor });
      return jsonReply({ ok: true, evidenceId: entryId, items: (await listEvidence(store, key, entryId))[entryId] || [] });
    }
    const form = await request.formData().catch(() => null), file = form?.get('file');
    let expect = null;
    try { expect = JSON.parse(String(form?.get('expect') || '')); } catch {}
    if (!file || typeof file.arrayBuffer !== 'function' || !expect || typeof expect !== 'object') return jsonReply({ ok: false, code: 'BAD_REQUEST', error: '입력 형식이 올바르지 않습니다.' }, 400);
    const bytes = await file.arrayBuffer();
    checkEvidenceImage(bytes);
    const fetcher = deps.fetch || fetch, access = await deps.sheetsAccess(), rowNumber = Number(row);
    const current = (await readLedger(access, ledger, fetcher)).rows.find(r => r.row === rowNumber);
    if (!current || !sameRow(ledger, current.values, expect)) throw fail(409, 'SHEET_LEDGER_CONFLICT', '원장이 그사이 바뀌었습니다. 새로 불러온 뒤 증빙을 다시 올려 주세요.');
    let evidenceId = cellText(current.values[ledger.evidenceColumn]);
    if (evidenceId && !EVIDENCE_ID.test(evidenceId)) throw fail(409, 'EVIDENCE_ID_INVALID', `원장 ${rowNumber}행의 「${ledger.evidenceColumn}」 칸이 직접 고쳐져 있습니다. 원장 문서에서 그 칸을 비운 뒤 다시 올려 주세요.`);
    await assertEvidenceRoom(store, key, evidenceId);
    if (!evidenceId) {
      evidenceId = newEvidenceId();
      await updateLedgerRow(access, ledger, rowNumber, { ...current.values, [ledger.evidenceColumn]: evidenceId }, current.values, fetcher);
    }
    await addEvidence(store, { scope: key, entryId: evidenceId, bytes, actor });
    return jsonReply({ ok: true, evidenceId, items: (await listEvidence(store, key, evidenceId))[evidenceId] || [] }, 201);
  } catch (error) { return errorReply(error); }
}

// deps: { supabaseJson(path, token, init), sheetsAccess(), fetch?, audit?(event), evidence?: { db, bucket } }
export async function handleSheetLedgerAdmin(request, subpath, deps) {
  const evidenceMatch = EVIDENCE_ROUTE.exec(String(subpath || ''));
  if (evidenceMatch) return handleLedgerEvidence(request, evidenceMatch, deps);
  const route = parseSheetLedgerRoute(subpath);
  if (!route) return null;
  const { key, ledger } = route;
  const method = request.method.toUpperCase();
  const allowed = route.birthdays ? [route.birthRow ? 'PUT' : 'GET'] : route.statistics ? ['GET', 'PUT'] : route.row || route.careId ? ['PUT', 'DELETE'] : route.rowsPath || route.care ? ['POST'] : ['GET'];
  if (!allowed.includes(method)) return jsonReply({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
  const auth = await sheetLedgerSession(request, ledger, deps, { careOnly: (method === 'GET' && !route.statistics && !route.birthdays) || route.care });
  if (auth.error) return jsonReply({ ok: false, code: auth.error.code, error: auth.error.message }, auth.error.status);
  const session = auth.session;
  if (route.care && !session.care) return jsonReply({ ok: false, code: 'SHEET_LEDGER_FORBIDDEN', error: '돌봄 이력은 돌봄 권한이 있는 담당자만 기록할 수 있습니다.' }, 403);
  const fetcher = deps.fetch || fetch;
  const params = new URL(request.url).searchParams;
  const statYear = /^20\d{2}$/.test(params.get('year') || '') ? Number(params.get('year')) : defaultStatYear();
  try {
    if (method === 'GET' && route.statistics) return jsonReply({ ok: true, ...(await statisticsView(await deps.sheetsAccess(), ledger, statYear, fetcher)) });
    if (method === 'GET' && route.birthdays) return jsonReply({ ok: true, ...(await birthdayView(await deps.sheetsAccess(), key, ledger, fetcher)) });
    if (method === 'GET') {
      return jsonReply({ ok: true, ...(await ledgerView(await deps.sheetsAccess(), key, ledger, session, fetcher, deps.evidence)), editor: session.email });
    }
    let body = await request.json().catch(() => null);
    // 예전 화면은 삭제 확인 값을 주소로 보낸다(개인정보가 주소에 남지 않도록 새 화면은 본문으로 보낸다).
    if (method === 'DELETE' && !body) body = { expect: JSON.parse(params.get('expect') || '{}') };
    if (!body || typeof body !== 'object') return jsonReply({ ok: false, code: 'BAD_REQUEST', error: '입력 형식이 올바르지 않습니다.' }, 400);
    const expect = body.expect || {};
    const access = await deps.sheetsAccess();
    let result;
    if (route.birthdays) {
      result = await saveBirthday(access, ledger, route.birthRow, body, fetcher);
      await deps.audit?.({ ledger: `${key}/birthdays`, action: 'update', row: result.row, actor: session.email })?.catch?.(() => {});
      return jsonReply({ ok: true, result, ...(await birthdayView(access, key, ledger, fetcher)) });
    }
    if (route.statistics) {
      result = await saveStatistics(access, statYear, body, session, fetcher);
      await deps.audit?.({ ledger: `${key}/statistics`, action: 'update', row: result.row, actor: session.email })?.catch?.(() => {});
      return jsonReply({ ok: true, result, ...(await statisticsView(access, ledger, statYear, fetcher)) });
    }
    if (route.care) result = await mutateCare(access, ledger, route, method, body, session, fetcher);
    else if (method === 'DELETE') {
      const id = ledger.care ? cellText(expect[ROSTER_ID_COLUMN]) : '';
      if (id && (await readLedger(access, CARE_LEDGER, fetcher)).rows.some(r => r.values.교인번호 === id)) throw fail(409, 'ROSTER_HAS_CARE_HISTORY', '돌봄 이력이 있는 교인은 삭제할 수 없습니다. 상태를 이명·별세 등으로 바꾸거나 돌봄 이력을 먼저 정리해 주세요.');
      result = await deleteLedgerRow(access, ledger, route.row, expect, fetcher);
    } else {
      const values = checked(ledger, ledger.evidenceColumn ? { ...body.values, [ledger.evidenceColumn]: '' } : body.values || {}, { maskName: Boolean(body.maskName) });
      // 교인번호는 화면에서 바꾸지 못한다: 기존 번호를 유지하고, 없으면 새로 매긴다.
      if (ledger.idColumn) values[ledger.idColumn] = (method === 'PUT' && cellText(expect[ledger.idColumn])) || newMemberId();
      // 증빙번호도 화면에서 바꾸지 못한다: 증빙을 올릴 때만 매긴다.
      if (ledger.evidenceColumn) values[ledger.evidenceColumn] = method === 'PUT' ? cellText(expect[ledger.evidenceColumn]) : '';
      result = method === 'POST' ? await createLedgerRow(access, ledger, values, fetcher) : await updateLedgerRow(access, ledger, route.row, values, expect, fetcher);
    }
    await deps.audit?.({ ledger: route.care ? `${key}/care` : key, action: method === 'POST' ? 'create' : method === 'PUT' ? 'update' : 'delete', row: result.row || result.id, actor: session.email })?.catch?.(() => {});
    return jsonReply({ ok: true, result, ...(await ledgerView(access, key, ledger, session, fetcher, deps.evidence)) });
  } catch (error) { return errorReply(error); }
}
