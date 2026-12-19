// 에코디교회·에코디선교회 원장(구글시트) ↔ 웹 관리 양방향 동기화.
// - 원본은 언제나 구글시트다. 웹 저장은 시트에 바로 쓰고, 시트에서 직접 고친 내용은 다음 조회 때 그대로 웹에 보인다.
// - 덮어쓰기 방지: 수정·삭제 때 화면이 읽었던 그 행의 값(expect)과 시트의 현재 값이 다르면 저장하지 않고 새로 불러오게 한다.
// - 두 기관의 원장은 서로 섞지 않는다(기관별 시트·기관별 권한).
// - 후원·재정 원장은 공개원장(개인 이름은 가운데 글자 가림), 교인·회원명부는 비공개(사이트 관리자만 열람).
// - 주민등록번호·계좌번호는 어떤 원장에도 받지 않는다.
export const SHEET_LEDGER_PATH = '/sheet-ledger';
const GIVING_COLUMNS = Object.freeze(['일자', '구분', '계정', '후원자·항목', '금액', '유형', '주기', '상태', '비고']);
export const SHEET_LEDGERS = Object.freeze({
  'giving/ekodichurch': { title: '에코디교회 후원·재정 공개원장', org: '에코디교회', sheetId: '1_Sxt9W0l6TJJCqK7fCsOYuqlyglZqbMBYPYNRGqql-k', gid: 0, visibility: 'public',
    tenants: ['ekodi-church', 'ekodichurch'], columns: GIVING_COLUMNS, required: ['구분', '후원자·항목', '금액'], numeric: ['금액'], dates: ['일자'],
    choices: { 구분: ['수입', '지출'], 유형: ['거래', '약정', '예상', '결산', '예산'] }, mask: '후원자·항목' },
  'giving/ekodimission': { title: '에코디선교회 후원·재정 공개원장', org: '에코디선교회', sheetId: '1760B2X9k3LWXWGMeHPGF8zqQw-5COQeNZhWyqa2iGAc', gid: 0, visibility: 'public',
    tenants: ['ekodimission', 'mission'], columns: GIVING_COLUMNS, required: ['구분', '후원자·항목', '금액'], numeric: ['금액'], dates: ['일자'],
    choices: { 구분: ['수입', '지출'], 유형: ['거래', '약정', '예상', '결산', '예산'] }, mask: '후원자·항목' },
  'roster/ekodichurch': { title: '에코디교회 교인명부 원장', org: '에코디교회', sheetId: '1hyAmTzhRKC1j5-Npcq8R4aDyPOj7mpv_fmL3sNSVJcg', gid: 0, visibility: 'private',
    tenants: ['ekodi-church', 'ekodichurch'], columns: ['이름', '구분', '상태', '등록일', '연락처', '생년월일', '주소', '직분·역할', '비고'], required: ['이름'], numeric: [], dates: ['등록일', '생년월일'],
    choices: { 구분: ['교인', '새가족', '출석인'], 상태: ['재적', '휴면', '이명', '별세'] } },
  'roster/ekodimission': { title: '에코디선교회 회원명부 원장', org: '에코디선교회', sheetId: '1qLdiFoywj--st31RfQQKT269S_J07p9I2ifcGsYFhww', gid: 0, visibility: 'private',
    tenants: ['ekodimission', 'mission'], columns: ['이름', '구분', '상태', '가입일', '연락처', '이메일', '소속', '역할', '비고'], required: ['이름'], numeric: [], dates: ['가입일'],
    choices: { 구분: ['정회원', '후원회원', '협력교회', '협력단체'], 상태: ['활동', '휴면', '탈퇴'] } },
});
export const SHEET_LEDGER_ADMIN_ROLES = new Set(['platform_admin', 'tenant_admin', 'workspace_admin', 'owner', 'admin', 'manager', 'client_admin']);
const ROUTE = /^\/sheet-ledger\/(giving|roster)\/(ekodichurch|ekodimission)(?:\/rows(?:\/(\d{1,5}))?)?\/?$/;
const MAX_ROWS = 3000;
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
// 주민등록번호(######-#######)·긴 계좌번호 형태는 받지 않는다.
const FORBIDDEN = [/\d{6}\s*-\s*[1-4]\d{6}/, /\d{3,6}-\d{2,6}-\d{4,8}(?:-\d{1,4})?/];

export function parseSheetLedgerRoute(subpath) {
  const m = ROUTE.exec(String(subpath || ''));
  if (!m) return null;
  const key = `${m[1]}/${m[2]}`;
  return { key, ledger: SHEET_LEDGERS[key], row: m[3] ? Number(m[3]) : null, rowsPath: /\/rows(\/|$)/.test(subpath) };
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
    if (v.length > (col === '주소' || col === '비고' ? 300 : 120)) return { error: `${col} 항목이 너무 깁니다.` };
    if (FORBIDDEN.some(re => re.test(v))) return { error: `${col}에 주민등록번호·계좌번호 형태는 넣을 수 없습니다.` };
    if (ledger.numeric.includes(col) && v) {
      const digits = v.replace(/[,\s원₩]/g, '');
      if (!/^\d{1,12}$/.test(digits)) return { error: `${col}은 숫자(원)만 입력합니다.` };
      v = String(Number(digits));
    }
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
  const meta = await sheetsApi(access, `/${ledger.sheetId}?fields=sheets(properties(sheetId,title,index))`, {}, fetcher);
  const tabs = (meta.sheets || []).map(s => s.properties || {});
  const tab = tabs.find(t => Number(t.sheetId) === Number(ledger.gid)) || tabs.sort((a, b) => (a.index || 0) - (b.index || 0))[0];
  if (!tab?.title) throw Object.assign(new Error('SHEET_LEDGER_TAB_MISSING'), { code: 'SHEET_LEDGER_TAB_MISSING', status: 404 });
  const data = await sheetsApi(access, `/${ledger.sheetId}/values/${encodeURIComponent(a1(tab.title, `A1:Z${MAX_ROWS + 1}`))}?majorDimension=ROWS&valueRenderOption=FORMATTED_VALUE`, {}, fetcher);
  const values = data.values || [];
  const header = (values[0] || []).map(cellText);
  const at = Object.fromEntries(ledger.columns.map(c => [c, header.indexOf(c)]));
  const missing = ledger.columns.filter(c => at[c] < 0);
  if (missing.length) throw Object.assign(new Error(`원장 머리줄에 ${missing.join(', ')} 열이 없습니다.`), { code: 'SHEET_LEDGER_HEADER_INVALID', status: 409 });
  const rows = [];
  values.slice(1).forEach((raw, i) => {
    const cells = (raw || []).map(cellText);
    if (!cells.some(Boolean)) return;
    rows.push({ row: i + 2, raw: cells, values: Object.fromEntries(ledger.columns.map(c => [c, cells[at[c]] || ''])) });
  });
  return { tab, header, at, rows, width: Math.max(header.length, ledger.columns.length) };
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
  const sheet = await readLedger(access, ledger, fetcher);
  if (sheet.rows.length >= MAX_ROWS) throw Object.assign(new Error('원장 행 수 한도를 넘었습니다.'), { code: 'SHEET_LEDGER_FULL', status: 409 });
  const target = (sheet.rows.at(-1)?.row || 1) + 1;
  await sheetsApi(access, `/${ledger.sheetId}/values/${encodeURIComponent(a1(sheet.tab.title, `A${target}:${colLetter(sheet.width - 1)}${target}`))}?valueInputOption=RAW`, { method: 'PUT', body: JSON.stringify({ values: [composeRow(sheet, values)] }) }, fetcher);
  return { row: target };
}
export async function updateLedgerRow(access, ledger, rowNumber, values, expect, fetcher = fetch) {
  const sheet = await readLedger(access, ledger, fetcher);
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
export async function sheetLedgerSession(request, ledger, deps) {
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
    if (!user?.email || !context || !SHEET_LEDGER_ADMIN_ROLES.has(role)) return { error: { status: 403, code: 'SHEET_LEDGER_FORBIDDEN', message: `${ledger.org} 사이트관리 권한이 필요합니다.` } };
    return { session: { email: String(user.email).toLowerCase(), role } };
  } catch (error) {
    const status = Number(error?.status || 0);
    if (status === 401 || status === 403) return { error: { status: 401, code: 'SHEET_LEDGER_LOGIN_EXPIRED', message: '로그인이 만료되었습니다. 다시 로그인해 주세요.' } };
    return { error: { status: 503, code: 'SHEET_LEDGER_AUTH_UNAVAILABLE', message: '권한을 확인할 수 없습니다. 잠시 뒤 다시 시도해 주세요.' } };
  }
}

const jsonReply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-ekodi-route': 'sheet-ledger-admin' } });
const publicLedger = (key, ledger) => ({ key, title: ledger.title, org: ledger.org, visibility: ledger.visibility, columns: ledger.columns, required: ledger.required, numeric: ledger.numeric, dates: ledger.dates, choices: ledger.choices || {}, maskColumn: ledger.mask || '', sheetUrl: sheetLedgerUrl(key) });

// deps: { supabaseJson(path, token, init), sheetsAccess(), fetch?, audit?(event) }
export async function handleSheetLedgerAdmin(request, subpath, deps) {
  const route = parseSheetLedgerRoute(subpath);
  if (!route) return null;
  const { key, ledger } = route;
  const method = request.method.toUpperCase();
  const allowed = route.row ? ['PUT', 'DELETE'] : route.rowsPath ? ['POST'] : ['GET'];
  if (!allowed.includes(method)) return jsonReply({ ok: false, code: 'METHOD_NOT_ALLOWED' }, 405);
  const auth = await sheetLedgerSession(request, ledger, deps);
  if (auth.error) return jsonReply({ ok: false, code: auth.error.code, error: auth.error.message }, auth.error.status);
  const fetcher = deps.fetch || fetch;
  try {
    const access = await deps.sheetsAccess();
    if (method === 'GET') {
      const sheet = await readLedger(access, ledger, fetcher);
      return jsonReply({ ok: true, ledger: publicLedger(key, ledger), rows: sheet.rows.map(r => ({ row: r.row, values: r.values })), syncedAt: new Date().toISOString(), editor: auth.session.email });
    }
    const body = method === 'DELETE' ? {} : await request.json().catch(() => null);
    if (method !== 'DELETE' && (!body || typeof body !== 'object')) return jsonReply({ ok: false, code: 'BAD_REQUEST', error: '입력 형식이 올바르지 않습니다.' }, 400);
    let result;
    if (method === 'DELETE') {
      const expect = JSON.parse(new URL(request.url).searchParams.get('expect') || '{}');
      result = await deleteLedgerRow(access, ledger, route.row, expect, fetcher);
    } else {
      const checked = validateLedgerRow(ledger, body.values || {}, { maskName: Boolean(body.maskName) });
      if (checked.error) return jsonReply({ ok: false, code: 'VALIDATION_FAILED', error: checked.error }, 422);
      result = method === 'POST' ? await createLedgerRow(access, ledger, checked.row, fetcher) : await updateLedgerRow(access, ledger, route.row, checked.row, body.expect || {}, fetcher);
    }
    await deps.audit?.({ ledger: key, action: method === 'POST' ? 'create' : method === 'PUT' ? 'update' : 'delete', row: result.row, actor: auth.session.email }).catch?.(() => {});
    const sheet = await readLedger(access, ledger, fetcher);
    return jsonReply({ ok: true, result, ledger: publicLedger(key, ledger), rows: sheet.rows.map(r => ({ row: r.row, values: r.values })), syncedAt: new Date().toISOString() });
  } catch (error) {
    const status = [401, 403, 404, 409, 422].includes(Number(error?.status)) ? (Number(error.status) === 401 ? 503 : Number(error.status)) : 502;
    const message = error?.code === 'SHEET_LEDGER_ACCESS_DENIED' ? '에코디 기본 Google 연결 계정이 이 원장을 편집할 수 없습니다. 원장 공유 설정을 확인해 주세요.'
      : error?.code === 'GOOGLE_REAUTH_REQUIRED' ? '에코디 기본 Google 연결을 다시 승인해야 합니다.' : String(error?.message || '원장 동기화에 실패했습니다.');
    return jsonReply({ ok: false, code: error?.code || 'SHEET_LEDGER_FAILED', error: message }, status);
  }
}
