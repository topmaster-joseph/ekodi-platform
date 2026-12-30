// ADMIN-SITE-FUNCTION-HUB-001 (2026-12-21 소유자 지시)
// 최고관리자 왼쪽 메뉴: 플랫폼 공통 메뉴를 분류별로 먼저 두고, 그 아래 「사이트별 기능」 메뉴를 둔다.
// 기능 메뉴를 누르면 사이트 선택 상자로 사이트를 고르고, 그 사이트 마이페이지 「사이트관리」의 같은 메뉴·같은 화면
// (서버 site-chrome 이 계산한 adminHub 항목, ?embed=my 프레임)을 그대로 연다.
// AI-MODULE-COMMON-SITE-001 (2026-12-21 소유자 제안): 경영AI·마케팅AI 같은 AI 기능은 공통 모듈 설정을 최고관리자
// 메뉴(공통설정)에서, 사이트별 맞춤 설정을 사이트관리 메뉴(맞춤설정)에서 다룬다. 같은 기능은 두 곳에 짝으로 두고
// 서로 건너가는 링크(commonSection)를 단다.
// 이 모듈은 화면 분류만 정한다(권한을 주지 않는다). 권한은 각 화면·API가 서버에서 다시 확인한다.

export const SITE_FUNCTION_HUB_POLICY = 'ADMIN-SITE-FUNCTION-HUB-001';

// section: 최고관리자 메뉴 등록부(admin-menu-registry.js)의 화면 id. 순서 = 왼쪽 메뉴 순서.
export const SITE_FUNCTIONS = Object.freeze([
  Object.freeze({ id: 'settings', section: 'site-fn-settings', label: '설정·운영', title: '사이트 설정·운영', description: '운영 홈 · 서비스설정 · 헤더·푸터 · 디자인 · 다국어 · 운영 상태 · 변경 기록' }),
  Object.freeze({ id: 'members', section: 'site-fn-members', label: '회원·권한', title: '회원·명부·권한', description: '회원·교인 명부 · 상가 명부 · 사용자·권한 · 돌봄 · 고객' }),
  Object.freeze({ id: 'events', section: 'site-fn-events', label: '행사·참여', title: '행사·참여·사역', description: '행사·신청자 · QR 출석 · 일정 · 예배·사역 · 교육 신청' }),
  Object.freeze({ id: 'channels', section: 'site-fn-channels', label: '채널·소식', title: '채널·소식·홍보', description: '채널관리 · 소식지 · 메일 · 리뷰' }),
  Object.freeze({ id: 'ai', section: 'site-fn-ai', label: 'AI 기능', title: 'AI 기능 (사이트 맞춤설정)', description: '마케팅 AI · AI 자동영업 등 — 공통 모듈 설정은 플랫폼 메뉴, 사이트 맞춤은 여기' }),
  Object.freeze({ id: 'finance', section: 'site-fn-finance', label: '재무·문서', title: '재무·회계·문서', description: '재무 · 수입지출 원장 · 헌금·회계 · 기부금영수증 · 전자문서 · 문서함' }),
  Object.freeze({ id: 'commerce', section: 'site-fn-commerce', label: '매장·몰', title: '매장·몰·주문', description: '상품 · 주문 · POS · 매출 · 재고 · 공급처' }),
  Object.freeze({ id: 'etc', section: 'site-fn-etc', label: '기타 전용', title: '기타 사이트 전용 기능', description: '위 분류에 들지 않는 그 사이트만의 관리 메뉴' }),
]);
export const SITE_FUNCTION_ALL_SECTION = 'site-fn-all';
export const SITE_FUNCTION_COMPARE_SECTION = 'site-fn-compare';
export const SITE_FUNCTION_SECTIONS = Object.freeze([SITE_FUNCTION_ALL_SECTION, ...SITE_FUNCTIONS.map((f) => f.section), SITE_FUNCTION_COMPARE_SECTION]);

// 사이트관리 메뉴 키(site-member-menu.js: 교회·선교회·상인회·공통 사이트 관리자·몰·매장·단체 메뉴) → 기능 분류.
const KEY_FUNCTION = Object.freeze({
  // 설정·운영
  overview: 'settings', home: 'settings', services: 'settings', chrome: 'settings', design: 'settings', languages: 'settings',
  status: 'settings', records: 'settings', site: 'settings', connections: 'settings', work: 'settings', confirmations: 'settings',
  'business-center': 'settings',
  // 회원·권한
  members: 'members', access: 'members', people: 'members', member: 'members', stores: 'members', roster: 'members',
  customers: 'members', care: 'members', officers: 'members', register: 'members', directory: 'members',
  // 행사·참여·사역
  checkin: 'events', attendance: 'events', activities: 'events', saturday: 'events', christmas: 'events', booths: 'events',
  festival: 'events', yearend: 'events', live: 'events', 'education-survey': 'events', calendar: 'events', worship: 'events', ministry: 'events', reports: 'events',
  // 채널·소식
  publishing: 'channels', sosik: 'channels', mail: 'channels', reviews: 'channels', channels: 'channels', notices: 'channels',
  // AI 기능
  'ai-history': 'ai', marketing: 'ai', growth: 'ai', meet: 'ai', meetings: 'ai', minutes: 'ai', 'meeting-minutes': 'ai',
  // 재무·문서
  finance: 'finance', ledger: 'finance', accounting: 'finance', offerings: 'finance', banking: 'finance', receipts: 'finance', 'tax-filing': 'finance',
  budget: 'finance', edocs: 'finance', documents: 'finance', bylaws: 'finance', 'ip-archive': 'finance',
  // 매장·몰
  products: 'commerce', suppliers: 'commerce', sourcing: 'commerce', analytics: 'commerce', pos: 'commerce', mobile: 'commerce',
  delivery: 'commerce', orders: 'commerce', sales: 'commerce', menu: 'commerce', inventory: 'commerce', mall: 'commerce',
});

// 같은 기능의 최고관리자 공통설정 화면(admin-menu-registry.js 의 화면 id). 없으면 짝 링크를 달지 않는다.
const KEY_COMMON_SECTION = Object.freeze({
  meet: 'engine-common', meetings: 'engine-common', minutes: 'engine-common', 'meeting-minutes': 'engine-common',
  marketing: 'promotion-autopost', growth: 'promotion-autopost', publishing: 'promotion-channels', channels: 'promotion-channels',
  checkin: 'participation', attendance: 'participation', finance: 'finance', languages: 'language-status', design: 'public-site-controls',
  chrome: 'public-site-controls', status: 'site-health',
});
const FUNCTION_COMMON_SECTION = Object.freeze({ ai: 'ai-settings', channels: 'promotion-channels', events: 'participation', finance: 'finance', settings: 'public-site-controls' });

export function classifySiteAdminItem(item = {}) {
  const key = String(item?.key || '').trim().toLowerCase();
  if (Object.hasOwn(KEY_FUNCTION, key)) return KEY_FUNCTION[key];
  // 2차 메뉴 키(saturday-edit, publishing-live 등)는 원래 메뉴의 분류를 따른다.
  for (let k = key; k.includes('-');) { k = k.slice(0, k.lastIndexOf('-')); if (Object.hasOwn(KEY_FUNCTION, k)) return KEY_FUNCTION[k]; }
  const label = String(item?.label || '');
  if (/\bAI\b|인공지능/i.test(label)) return 'ai';
  if (/채널|소식|메일|홍보/.test(label)) return 'channels';
  if (/회계|재무|헌금|원장|영수증|문서|정산|예산/.test(label)) return 'finance';
  if (/명단|명부|회원|교인|권한|돌봄/.test(label)) return 'members';
  if (/행사|출석|참여|일정|예배|모임|신청/.test(label)) return 'events';
  if (/상품|주문|매출|재고|POS|메뉴/i.test(label)) return 'commerce';
  if (/설정|디자인|헤더|운영/.test(label)) return 'settings';
  return 'etc';
}
export function commonSectionForItem(item = {}, fn = '') {
  const key = String(item?.key || '').trim().toLowerCase();
  return KEY_COMMON_SECTION[key] || (fn === 'ai' ? FUNCTION_COMMON_SECTION.ai : '') || '';
}
export function commonSectionForFunction(fn = '') { return FUNCTION_COMMON_SECTION[fn] || ''; }
export function siteFunctionBySection(section = '') { return SITE_FUNCTIONS.find((f) => f.section === section) || null; }

const safeHref = (href) => typeof href === 'string' && href.startsWith('/') && !href.startsWith('//');

// 서버 adminHub.groups → 평면 항목(같은 키는 한 번만). 사이트관리 탭과 같은 순서를 지킨다.
export function flattenSiteAdminHub(groups = []) {
  const seen = new Set();
  const out = [];
  for (const g of Array.isArray(groups) ? groups : []) {
    for (const i of Array.isArray(g?.items) ? g.items : []) {
      if (!i || !safeHref(i.href)) continue;
      const key = String(i.key || '').trim();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const fn = classifySiteAdminItem(i);
      out.push(Object.freeze({ key, label: String(i.label || g.label || key), href: i.href, top: i.top === true, group: String(g.id || ''), groupLabel: String(g.label || ''), fn, commonSection: commonSectionForItem(i, fn) }));
    }
  }
  return out;
}

// 한 사이트에서 그 기능의 메뉴. fn 이 없으면 전체(사이트 기준 보기).
// 사이트관리와 같은 부품에 넘길 메뉴: 1차·2차 묶음은 그대로 두고 그 기능의 항목만 남긴다.
export function siteFunctionGroups(site = {}, fn = '') {
  const keys = new Set(siteFunctionItems(site, fn).map((i) => i.key));
  return (Array.isArray(site?.groups) ? site.groups : []).map((g) => ({ ...g, items: (g.items || []).filter((i) => keys.has(String(i?.key || '').trim())) })).filter((g) => g.items.length);
}
export function siteFunctionItems(site = {}, fn = '') {
  const items = flattenSiteAdminHub(site?.groups);
  return fn ? items.filter((i) => i.fn === fn) : items;
}

// 기능별 사이트 목록: 그 기능 메뉴가 있는 사이트를 먼저, 없는 사이트는 available:false 로 뒤에(회색 표시).
export function sitesForFunction(sites = [], fn = '') {
  const rows = (Array.isArray(sites) ? sites : []).map((s) => ({ subject: s.subject, label: s.label || s.subject, count: siteFunctionItems(s, fn).length }));
  return [...rows.filter((r) => r.count > 0), ...rows.filter((r) => r.count === 0)].map((r) => Object.freeze({ ...r, available: r.count > 0 }));
}

// 전체 비교표: 사이트 × 기능 메뉴 수.
export function siteFunctionMatrix(sites = []) {
  return (Array.isArray(sites) ? sites : []).map((s) => {
    const items = siteFunctionItems(s);
    const counts = Object.fromEntries(SITE_FUNCTIONS.map((f) => [f.id, items.filter((i) => i.fn === f.id).length]));
    return Object.freeze({ subject: s.subject, label: s.label || s.subject, total: items.length, counts: Object.freeze(counts) });
  });
}

// 즐겨찾기·최근 사용 순으로 정렬(화면 편의만, 저장은 이 브라우저).
export function orderSitesByPreference(rows = [], { favorites = [], recent = [] } = {}) {
  const fav = new Set(favorites);
  const rank = new Map(recent.map((s, i) => [s, i]));
  return [...rows].sort((a, b) => (b.available === false ? -1 : 0) - (a.available === false ? -1 : 0)
    || Number(fav.has(b.subject)) - Number(fav.has(a.subject))
    || (rank.has(a.subject) ? rank.get(a.subject) : 999) - (rank.has(b.subject) ? rank.get(b.subject) : 999)
    || String(a.label).localeCompare(String(b.label), 'ko'));
}
