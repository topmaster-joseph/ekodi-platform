// EKODI-ACCESS-MATRIX-001 (2026-12-23 소유자 지시): 사이트별 접근권한 표의 공통 판정.
// 역할이 이미 가진 권한을 사이트·메뉴·사람별로 좁힌다. 규칙이 없으면 지금 권한 그대로이고, 규칙으로 역할보다
// 넓은 권한을 만들 수는 없다(권한 확대는 역할 변경으로만). 최고관리자에게는 적용하지 않는다(호출부가 먼저 통과시킨다).
// enforced 항목만 표에서 바꿀 수 있다: 서버 API가 이 모듈로 다시 확인하는 메뉴라는 뜻이다.
export const ACCESS_MATRIX_POLICY = 'EKODI-ACCESS-MATRIX-001';
export const ACCESS_ACTIONS = Object.freeze(['read', 'write', 'delete', 'pay']);
export const ACCESS_ACTION_LABELS = Object.freeze({ read: '읽기', write: '수정', delete: '삭제', pay: '결제' });
export const ACCESS_EVERYONE = '*';

const entry = (label, actions, note = '', only = '') => Object.freeze({ label, actions: Object.freeze(actions), note, only });
export const ACCESS_ITEMS = Object.freeze({
  members: entry('사용자 · 권한', ['read', 'write', 'delete'], '삭제 = 접근권한 회수'),
  documents: entry('문서함', ['read', 'write', 'delete'], '삭제 = 보관 처리'),
  edocs: entry('전자문서 · 서명', ['read', 'write', 'delete'], '삭제 = 취소·보관'),
  minutes: entry('회의록', ['read', 'write', 'delete'], '삭제 = 보관 처리'),
  confirmations: entry('지급 · 수령 확인', ['read', 'write', 'delete'], '삭제 = 확인서 취소'),
  finance: entry('재무(계좌·거래)', ['read', 'write', 'pay'], '결제 = 이체 승인·실행'),
  booths: entry('축제 참여부스', ['read', 'write'], '', 'cgmurrc'),
  opinions: entry('주민 의견', ['read', 'write', 'delete'], '수정 = 공개·답변', 'cgmurrc'),
  festival: entry('모터페스티벌 신청', ['read'], '', 'cgma'),
});
// 사이트마다 이름이 다른 같은 메뉴.
const ITEM_ALIASES = Object.freeze({ access: 'members', banking: 'finance', 'meeting-minutes': 'minutes' });
const SITE_ALIASES = Object.freeze({
  ekodichurch: 'ekodi-church', church: 'ekodi-church', ekodibiz: 'ekodi-biz', biz: 'ekodi-biz', ekodilab: 'ekodi-lab',
  mission: 'ekodimission', cheonggye: 'cgma', 'cheonggye-merchants': 'cgma', 'cheonggye-merchant-association': 'cgma', yogurtpurple: 'yogurt',
});

export function canonicalAccessSite(value = '') {
  const key = String(value ?? '').trim().toLowerCase();
  return Object.hasOwn(SITE_ALIASES, key) ? SITE_ALIASES[key] : key;
}
export function canonicalAccessItem(value = '') {
  const key = String(value ?? '').trim().toLowerCase();
  const item = Object.hasOwn(ITEM_ALIASES, key) ? ITEM_ALIASES[key] : key;
  return Object.hasOwn(ACCESS_ITEMS, item) ? item : '';
}
export function accessItemsForSite(site = '') {
  const key = canonicalAccessSite(site);
  return Object.keys(ACCESS_ITEMS).filter((id) => !ACCESS_ITEMS[id].only || ACCESS_ITEMS[id].only === key);
}
// 수정·삭제·결제에는 읽기가 따라간다. 그 메뉴에 없는 동작은 버린다.
export function normalizeAccessActions(item, actions = []) {
  const spec = ACCESS_ITEMS[canonicalAccessItem(item)];
  if (!spec) return [];
  const wanted = new Set((Array.isArray(actions) ? actions : String(actions || '').split(',')).map((a) => String(a).trim()));
  const picked = spec.actions.filter((a) => wanted.has(a));
  if (picked.length && !picked.includes('read')) picked.unshift('read');
  return picked;
}
// 사람 규칙이 있으면 그것만, 없으면 관리자 전체 규칙, 둘 다 없으면 null(= 역할 그대로).
export function effectiveAccessActions(rules = [], { item = '', email = '' } = {}) {
  const key = canonicalAccessItem(item);
  if (!key) return null;
  const who = String(email || '').trim().toLowerCase();
  const rows = (Array.isArray(rules) ? rules : []).filter((r) => r.item === key);
  const row = (who && rows.find((r) => r.principal === who)) || rows.find((r) => r.principal === ACCESS_EVERYONE);
  return row ? normalizeAccessActions(key, row.actions) : null;
}

const missingTable = (error) => /no such table/i.test(String(error?.message || error || ''));
export async function readAccessRules(env, site) {
  try {
    const rows = await env.DB.prepare('SELECT item, principal, actions FROM access_matrix_rules WHERE site=?').bind(canonicalAccessSite(site)).all();
    return (rows?.results || []).map((r) => ({ item: String(r.item), principal: String(r.principal), actions: normalizeAccessActions(r.item, r.actions) }));
  } catch (error) {
    if (missingTable(error)) return []; // 이전 배포와 같은 상태: 규칙이 아직 없다.
    throw error;
  }
}
// 서버 관문. 규칙을 읽지 못하면 열지 않는다.
export async function accessMatrixDecision(env, { site = '', item = '', action = 'read', email = '' } = {}) {
  if (!canonicalAccessItem(item)) return Object.freeze({ allowed: false, status: 403, code: 'ACCESS_ITEM_UNKNOWN' });
  let actions;
  try { actions = effectiveAccessActions(await readAccessRules(env, site), { item, email }); }
  catch (error) {
    console.error('[access-matrix] rule read failed', error?.name || 'Error');
    return Object.freeze({ allowed: false, status: 503, code: 'ACCESS_MATRIX_UNAVAILABLE' });
  }
  if (actions === null || actions.includes(action)) return Object.freeze({ allowed: true, status: 200, code: 'ALLOWED' });
  return Object.freeze({ allowed: false, status: 403, code: 'ACCESS_MATRIX_DENIED' });
}
export function accessActionForMethod(method = 'GET') { return ['GET', 'HEAD', 'OPTIONS'].includes(String(method).toUpperCase()) ? 'read' : 'write'; }

// 메뉴 표시: 읽기가 없으면 숨기고, 읽기만 있으면 이름 뒤에 (읽기)를 붙인다. 실제 차단은 서버 관문이 한다.
export function applyAccessToMenu(menu, rules = [], email = '') {
  if (!menu || !Array.isArray(menu.groups) || !rules.length) return menu;
  const groups = menu.groups.map((g) => ({ ...g, items: (g.items || []).flatMap((i) => {
    const actions = effectiveAccessActions(rules, { item: i.key, email });
    if (actions === null) return [i];
    if (!actions.includes('read')) return [];
    const canChange = actions.some((a) => a !== 'read') || ACCESS_ITEMS[canonicalAccessItem(i.key)].actions.length === 1;
    return [canChange ? i : { ...i, label: `${i.label} (읽기)`, readOnly: true }];
  }) })).filter((g) => g.items.length);
  return Object.freeze({ ...menu, groups });
}
