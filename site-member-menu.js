// SITE-MY-DEDICATED-MENU-001 (2026-12-12 소유자 지시)
// 사이트 관리자 화면의 「전용메뉴」(그 사이트에만 있는 업무: 교적·돌봄·예배·재정 등)는 관리자 화면이 아니라
// 그 사이트의 마이페이지에서 로그인한 계정의 권한에 맞게 보인다. 관리자 화면에는 「공통메뉴」(사이트 운영)만 남는다.
// 최고관리자도 사용자 사이트에 로그인하면 같은 마이페이지 메뉴를 쓰고, 플랫폼 전체를 다루는 최고관리자 전용 메뉴는
// 마이페이지에 섞지 않고 최고관리자 전용 페이지(ekodi.kr/admin)로만 연결한다.
//
// 이 모듈은 메뉴 모양만 정한다(권한을 주지 않는다). 각 목적지 화면·API가 서버에서 권한을 다시 확인한다.
import { commonSiteAdmin, commonSiteAdminGroup } from './common-site-admin.js';
import { CHURCH_ADMIN_MENU } from './church-admin-navigation.js';
import { TENANT_ADMIN_CAPABILITIES, tenantAdminCan, normalizeTenantAdminRole } from './tenant-admin-policy.js';
import { CHECKIN_SITES, CHECKIN_SUBJECT_SITE } from './checkin-route.js';
import { ORGANIZATION_ADMIN_TENANTS, ORGANIZATION_ADMIN_MENU } from './organization-admin-page.js';
import { newsletterAdminHref } from './ekodi-newsletter-module.js';

export const SITE_MEMBER_MENU_VERSION = '2026-12-12.v1';
export const PLATFORM_ADMIN_HOME = '/admin/';
export const SITE_MEMBER_MENU_ANCHOR = 'site-member-menu';

const item = (key, label, capability, href) => Object.freeze({ key, label, capability, href });
const group = (id, label, items) => Object.freeze({ id, label, items: Object.freeze(items) });

const churchGroups = CHURCH_ADMIN_MENU.filter((g) => g.scope === 'dedicated').map((g) => group(g.id, g.label,
  g.tabs.map((t) => item(t.key, t.label, t.capability, t.href || `/ekodichurch/admin/${t.key}`))));

// myPath: 그 사이트 마이페이지. 자체 마이페이지가 없는 사이트는 통합 마이페이지(/my/)에서 사이트를 지정해 연다.
export const SITE_MEMBER_MENUS = Object.freeze({
  'ekodi-church': Object.freeze({ label: '에코디교회', myPath: '/ekodichurch/my/', adminPath: '/ekodichurch/admin', groups: Object.freeze(churchGroups) }),
  ekodimission: Object.freeze({ label: '에코디선교회', myPath: '/ekodimission/my/', adminPath: '/ekodimission/admin', groups: Object.freeze([
    group('mission', '선교회 사역', [item('saturday', '토요모임', 'activities', '/ekodimission/admin/saturday'), item('activities', '행사 · 신청자', 'activities', '/ekodimission/admin/activities')]),
    // SITE-MY-CHANNEL-MENU-001 (2026-12-13 소유자 지시): 선교회 채널·자동게시 설정은 선교회 마이페이지 전용메뉴로 연다.
    group('mission-channels', '채널관리', [item('publishing', '채널 관리', 'marketing', '/ekodimission/admin/publishing'), item('marketing', '마케팅 AI', 'marketing', '/ekodimission/admin/marketing')]),
  ]) }),
  // 2026-12-13 회장 결정: 상인회 업무 메뉴는 모두 상인회 사이트 안의 마이페이지(/cgma/my/)에서 탭으로 연다. 관리자 화면에는 공통메뉴만.
  cgma: Object.freeze({ label: '청계면상인회', myPath: '/cgma/my/', adminPath: '/cgma/admin', groups: Object.freeze([
    // 2026-12-20 회장 지시: 흩어진 상인회 메뉴를 일의 종류로 다시 묶는다 — 회원·상가 / 행사·참여 / 회계·문서
    // (사이트 운영: 서비스 설정·소식지 관리·운영 홈·관리자·권한은 마이페이지 사이트관리 첫 줄, cgma-my.js).
    group('cgma-members', '상가 · 회원 명단', [
      // 2026-12-28 회장 지시: 임원이 두 명단을 각각의 탭에서 보고 고친다(정회원명단에는 가입신청 승인이 함께 있다).
      item('stores', '전체 상가상인명단', 'memberRoster', '/cgma/admin/stores'), item('member', '정회원명단', 'memberRoster', '/cgma/admin/member'),
    ]),
    group('cgma-events', '행사 · 참여', [
      item('checkin', '행사 출석체크(QR)', 'memberRoster', '/cgma/checkin/admin/'),
      item('booths', '축제 참여부스 선정', 'access', '/cgma/admin/booths'), item('festival', '모터페스티벌 신청', 'access', '/cgma/admin/festival'),
      item('education-survey', 'AI 교육 신청현황', 'operations', '/cgma/admin/education-survey'),
    ]),
    group('cgma-docs', '회계 · 문서', [
      item('accounting', '수입·지출 관리', 'finance', '/cgma/admin/accounting'), item('edocs', '전자문서 · 서명', 'access', '/cgma/admin/edocs'),
      item('bylaws', '상인회 정관', 'memberRoster', '/cgma/admin/bylaws'), item('ip-archive', '지식재산권 자료실', 'access', '/cgma/admin/ip-archive'),
    ]),
  ]) }),
  // EKODI-PARTICIPATION-001: 경영동문회도 통합 마이페이지(/my/?site=mnubiz)에서 참여현황·참여관리를 쓴다.
  mnubiz: Object.freeze({ label: '경영동문회', myPath: '/my/?site=mnubiz', adminPath: '/mnubiz/admin', groups: Object.freeze([]) }),
  jubilee: Object.freeze({ label: '희년세상협동조합', myPath: '/my/?site=jubilee', adminPath: '/jubilee/admin', groups: Object.freeze([]) }),
  open: Object.freeze({ label: '열린유통협동조합', myPath: '/my/?site=open', adminPath: '/open/admin', groups: Object.freeze([]) }),
  'ekodi-biz': Object.freeze({ label: '에코디비즈', myPath: '/my/?site=ekodi-biz', adminPath: '/ekodibiz/admin', groups: Object.freeze([
    group('biz', '비즈 업무', [item('business-center', '비즈 통합업무센터', 'operations', '/ekodibiz/admin/business-center'), item('finance', '재무', 'finance', '/ekodibiz/admin/finance'), item('tax-filing', '세금신고', 'access', '/ekodibiz/admin/tax-filing'), item('mall', '에코디몰', 'dashboard', '/ekodibiz/admin/mall')]),
  ]) }),
});

// 관리자 화면 주소의 첫 경로(예: ekodichurch)와 사이트 구분값(site-chrome subject)을 잇는다.
const PATH_SUBJECT = Object.freeze({ ekodichurch: 'ekodi-church', church: 'ekodi-church', ekodimission: 'ekodimission', mission: 'ekodimission', cgma: 'cgma', ekodibiz: 'ekodi-biz', biz: 'ekodi-biz', mnubiz: 'mnubiz', jubilee: 'jubilee', open: 'open' });
export function siteMemberSubjectForPath(pathname = '') {
  const first = String(pathname || '').split('/').filter(Boolean)[0]?.toLowerCase() || '';
  return PATH_SUBJECT[first] || '';
}
export function siteMemberSubject(value = '') {
  const key = String(value || '').trim().toLowerCase();
  if (SITE_MEMBER_MENUS[key]) return key;
  return PATH_SUBJECT[key] || '';
}
export function siteMyPath(subject) {
  const site = SITE_MEMBER_MENUS[siteMemberSubject(subject)];
  return site ? site.myPath : '/my/';
}
// 마이페이지에서 이 사이트의 전용메뉴가 있는 곳.
export function siteMyMenuHref(subject) {
  return `${siteMyPath(subject)}#${SITE_MEMBER_MENU_ANCHOR}`;
}
// 관리자 화면에서 「전용메뉴」로 분류되는 화면 키(사이트 관리자 화면 탐색이 마이페이지로 넘기는 대상).
export function siteDedicatedKeys(subject) {
  const site = SITE_MEMBER_MENUS[siteMemberSubject(subject)];
  return Object.freeze(site ? site.groups.flatMap((g) => g.items.map((i) => i.key)) : []);
}

// 권한에 맞는 전용메뉴. 기본 거부: 역할이 없거나 모르는 역할이면 빈 메뉴.
// 최고관리자(platformAdmin)는 2026-11-29 원칙대로 모든 사이트에서 모든 권한이므로 전용메뉴 전체를 본다.
// 최고관리자 전용(플랫폼) 메뉴는 사이트 메뉴에 넣지 않고 platformAdminHref 하나로만 연결한다.
export function siteMemberMenu(subject, { role = '', platformAdmin = false } = {}) {
  const key = siteMemberSubject(subject);
  const site = SITE_MEMBER_MENUS[key];
  const effectiveRole = platformAdmin ? 'super_admin' : normalizeTenantAdminRole(role);
  const empty = Object.freeze({ version: SITE_MEMBER_MENU_VERSION, subject: key, label: site?.label || '', role: effectiveRole, myPath: siteMyPath(key), groups: [], platformAdminHref: platformAdmin ? PLATFORM_ADMIN_HOME : null });
  if (!site || !effectiveRole) return empty;
  const groups = site.groups.map((g) => ({ id: g.id, label: g.label, items: g.items
    .filter((i) => { const capability = TENANT_ADMIN_CAPABILITIES[i.capability]; return Boolean(capability) && tenantAdminCan(effectiveRole, capability); })
    .map((i) => ({ key: i.key, label: i.label, href: i.href })) })).filter((g) => g.items.length);
  return Object.freeze({ ...empty, groups });
}

// SITE-ADMIN-HUB-001 (2026-12-13 소유자 지시): 헤더 「사이트관리」를 누르면 그 사이트 마이페이지의 「관리」 탭에서
// 그 사이트 전용 관리 메뉴를 권한별로 연다(공통메뉴는 commonHref 링크 하나). 사이트 머리글·바닥글은 마이페이지 그대로 유지하고,
// 각 관리 화면은 같은 출처 프레임(?embed=my)으로 본문만 보인다. 권한은 목적지 화면·API가 다시 확인한다.
export const SITE_ADMIN_HUB_PATHS = Object.freeze({ 'ekodi-church': '/ekodichurch/my/?tab=admin', ekodimission: '/ekodimission/my/?tab=admin' });
const hubItem = (key, label, capability, base, href = '') => Object.freeze({ key, label, capability, href: href || `${base}/${key}?embed=my`, top: Boolean(href && !href.includes('embed=my')) });
const CHURCH_ADMIN_BASE = '/ekodichurch/admin';
const MISSION_ADMIN_BASE = '/ekodimission/admin';
// SITE-MY-DEDICATED-ONLY-001 (2026-12-14 소유자 지시): 마이페이지 사이트관리 탭에는 그 사이트 전용메뉴만 둔다.
// 공통메뉴(서비스설정·운영·문서·사이트 설정·사용자·권한)는 관리자 화면(commonHref)·전체관리에서 연다.
// SITE-NEWSLETTER-WEEKLY-001 (2026-12-19 회장 지시): 모든 사이트 「사이트관리」에 같은 「소식지 관리」(사이트 맞춤 주간 소식지).
const newsletterHubGroup = (subject, label = '소식') => group('newsletter', label, [hubItem('sosik', '소식지 관리', 'marketing', '', newsletterAdminHref(subject))]);
// SITE-LEDGER-HUB-001 (2026-12-20 소유자 지시): 수입지출 원장·교인/회원명부(원본 구글시트)는 헤더가 아니라
// 마이페이지 「사이트관리」 안에 둔다. 화면은 같은 출처 프레임(?embed=my)으로 본문만 연다.
const ledgerHubItems = (home, rosterLabel, rosterAlso = '') => [hubItem('ledger', '수입지출 원장', 'financeManage', '', `${home}/ledger?embed=my`),
  Object.freeze({ ...hubItem('roster', rosterLabel, 'memberRoster', '', `${home}/roster?embed=my`), also: rosterAlso })];
// CHURCH-MY-ADMIN-CLEANUP-001 (2026-12-20 소유자 지시): 「예배 · 말씀」은 교회 마이페이지 사이트관리의 「예배설정」 탭과 같은 화면이므로
// 사이트관리 버튼 줄에는 넣지 않는다(교회 관리자 화면 탐색에는 그대로 남는다).
const CHURCH_HUB_DUPLICATES = new Set(['worship', 'care']);
const churchHubGroups = [...CHURCH_ADMIN_MENU.filter((g) => g.scope === 'dedicated')
  .map((g) => group(g.id, g.label, g.tabs.filter((t) => !CHURCH_HUB_DUPLICATES.has(t.key)).map((t) => hubItem(t.key, t.label, t.capability, CHURCH_ADMIN_BASE, t.href)))).filter((g) => g.items.length),
  group('ledgers', '원장', [...ledgerHubItems('/ekodichurch', '교인명부', 'care'), hubItem('statistics', '교세통계', 'memberRoster', '', '/ekodichurch/roster/statistics?embed=my')]),
  // SITE-HISTORY-MANAGE-001 (2026-12-27 소유자 지시): 연혁관리는 각 사이트 마이페이지 옆 「사이트관리」 안에 둔다.
  group('history', '연혁', [hubItem('history', '연혁관리', 'history', CHURCH_ADMIN_BASE)]), newsletterHubGroup('ekodi-church')];
const missionHubGroups = [
  // SITE-ADMIN-HUB-FLAT-002 (2026-12-20 소유자 지시): 「운영 홈」처럼 누르면 다시 세부 메뉴(업무·운영 지표·빠른 실행)가 나오는
  // 메뉴는 두지 않고, 그 세부 메뉴를 같은 줄 버튼으로 바로 둔다. 「토요모임」은 바로 아래 프레임에 토요모임 준비 내용만 연다.
  group('mission', '선교회 운영', [
    hubItem('saturday', '토요모임', 'activities', '', '/ekodimission/prep/?embed=my'),
    hubItem('yearend', '성탄·송년 토요모임', 'activities', '', '/ekodimission/saturday/2026-12-26/manage?embed=my'),
    hubItem('christmas', '성탄 신청현황', 'activities', '', `${MISSION_ADMIN_BASE}/activities?activity=261225-christmas-open-table&embed=my`),
    hubItem('activities', '행사 · 신청자', 'activities', MISSION_ADMIN_BASE),
    hubItem('edocs', '전자문서 · 서명', 'access', MISSION_ADMIN_BASE),
    hubItem('work', '업무', 'operations', MISSION_ADMIN_BASE),
  ]),
  // SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23 소유자 지시): 사이트관리 세부 메뉴는 분류명 → 세부 탭 → 아래 내용. 같은 성격의 메뉴는
  // 공통 분류(소통 · 홍보, 재무 · 문서)와 같은 이름으로 묶어 completeRegisteredHub 가 한 분류로 합친다.
  group('channels', '소통 · 홍보', [hubItem('publishing', '채널 관리', 'marketing', MISSION_ADMIN_BASE), hubItem('marketing', '마케팅 AI', 'marketing', MISSION_ADMIN_BASE)]),
  newsletterHubGroup('ekodimission', '소통 · 홍보'),
  group('ledgers', '재무 · 문서', [...ledgerHubItems('/ekodimission', '회원명부'), hubItem('member-requests', '회원 등록 신청', 'memberRoster', '', '/ekodimission/members/requests?embed=my')]),
  group('history', '연혁', [hubItem('history', '연혁관리', 'history', MISSION_ADMIN_BASE)]),
];
export const SITE_ADMIN_HUB_MENUS = Object.freeze({
  'ekodi-church': Object.freeze({ label: '에코디교회', commonHref: CHURCH_ADMIN_BASE + '/services', groups: Object.freeze(churchHubGroups) }),
  ekodimission: Object.freeze({ label: '에코디선교회', commonHref: MISSION_ADMIN_BASE + '/services', groups: Object.freeze(missionHubGroups) }),
});
// 공통메뉴 중 이 역할이 열 수 있는 것이 있는지(있으면 마이페이지에 「공통 관리 화면」 링크 하나만 보인다).
const COMMON_HUB_CAPABILITIES = ['site', 'operations', 'access', 'connections', 'language', 'logs', 'reports'];
export function siteAdminHubPath(subject) { return SITE_ADMIN_HUB_PATHS[siteMemberSubject(subject)] || ''; }
// 권한에 맞는 사이트관리 메뉴(기본 거부). 최고관리자는 전체. 최고관리자 전용(플랫폼) 메뉴는 넣지 않는다.
export function siteAdminHubMenu(subject, { role = '', platformAdmin = false } = {}) {
  const key = siteMemberSubject(subject);
  const site = SITE_ADMIN_HUB_MENUS[key];
  const effectiveRole = platformAdmin ? 'super_admin' : normalizeTenantAdminRole(role);
  if (!site || !effectiveRole) return null;
  const groups = site.groups.map((g) => ({ id: g.id, label: g.label, items: g.items
    // also: 둘 중 하나의 권한이면 보인다(교회 교인명부는 명부 관리 또는 돌봄 권한 — 보이는 항목은 서버가 다시 가린다).
    .filter((i) => [i.capability, i.also].some((name) => { const capability = TENANT_ADMIN_CAPABILITIES[name]; return Boolean(capability) && tenantAdminCan(effectiveRole, capability); }))
    .map((i) => ({ key: i.key, label: i.label, href: i.href, top: i.top })) })).filter((g) => g.items.length);
  const commonHref = COMMON_HUB_CAPABILITIES.some((c) => TENANT_ADMIN_CAPABILITIES[c] && tenantAdminCan(effectiveRole, TENANT_ADMIN_CAPABILITIES[c])) ? site.commonHref : null;
  return groups.length || commonHref ? Object.freeze({ version: SITE_MEMBER_MENU_VERSION, subject: key, label: site.label, role: effectiveRole, commonHref, groups }) : null;
}

// SITE-PRAISE-TAB-001 (2026-12-27 소유자 지시): 「찬양설정」 — 교회는 주일모임, 선교회는 토요모임. 두 사이트의 담당자 명단은 서로 독립이다.
const PRAISE_SITES = Object.freeze({
  'ekodi-church': Object.freeze({ service: 'sunday', href: '/church/praise?embed=my' }),
  ekodimission: Object.freeze({ service: 'saturday', href: '/mission/praise?embed=my' }),
});
const praiseSite = (subject) => { const key = siteMemberSubject(subject); return Object.hasOwn(PRAISE_SITES, key) ? PRAISE_SITES[key] : null; };
export function praiseService(subject) { return praiseSite(subject)?.service || ''; }
// 권한이 확인된 뒤에만 부른다. 다른 관리 권한이 없는 담당자에게는 이 메뉴 하나만 있는 사이트관리가 된다.
export function withPraiseMenu(hub, subject) {
  const site = praiseSite(subject);
  if (!site) return hub;
  const key = siteMemberSubject(subject);
  const item = { key: 'praise', label: '찬양설정', href: site.href, top: false };
  const groups = [...(hub?.groups || [])];
  // 배치표가 있는 사이트(선교회)는 교회와 같이 「모임」 묶음의 「모임자료」 다음에 둔다.
  const home = groups.findIndex((g) => g.id === 'gathering');
  if (home >= 0) {
    const items = [...groups[home].items];
    items.splice(items.findIndex((i) => i.key === 'saturday') + 1 || items.length, 0, { ...item, set: { id: 'praise', label: item.label } });
    groups[home] = { ...groups[home], items };
    return Object.freeze({ ...hub, groups });
  }
  groups.splice(Math.min(1, groups.length), 0, { id: 'praise', label: '찬양설정', items: [item] });
  return Object.freeze({ ...(hub || { version: SITE_MEMBER_MENU_VERSION, subject: key, label: SITE_ADMIN_HUB_MENUS[key].label, role: '', commonHref: null }), groups });
}

// ─────────────────────────────────────────────────────────────────────────────
// SITE-MYPAGE-TABS-001 (2026-12-19 소유자 지시)
// 에코디의 모든 사이트는 로그인하면 그 사이트의 마이페이지를 쓴다. 사이트 고정 메뉴 밖의 메뉴는 모두
// 로그인 계정의 권한에 따라 마이페이지 안의 구분 탭으로 들어간다:
//   [{사이트} 마이페이지 · 등급]  [전체관리(최고관리자)]  [사이트관리(사이트 관리 권한)]
// 탭을 누르면 바로 아래에 내용이 열리고, 사이트 머리글·바닥글은 그대로 유지한다.
// 전용 마이페이지가 없는 사이트는 그 사이트 주소에 ?view=my 를 붙여 같은 머리글·바닥글 안에서 연다.
// 이 모듈은 메뉴 모양만 정한다. 권한은 각 목적지 화면·API가 서버에서 다시 확인한다.
// ─────────────────────────────────────────────────────────────────────────────
export const SITE_MYPAGE_VERSION = '2026-12-19.v1';
export const SITE_MYPAGE_VIEW_PARAM = 'view';
export const SITE_MYPAGE_VIEW_VALUE = 'my';
// 자체 마이페이지 화면이 있는 사이트(그 화면에 탭을 붙인다). 나머지는 {사이트 경로}/?view=my.
// (2026-12-19 실주소 확인: 200 응답의 각 사이트 마이페이지 화면)
const OWN_MY_PAGES = Object.freeze({ 'ekodi-church': '/ekodichurch/my/', ekodimission: '/ekodimission/my/', cgma: '/cgma/my/', invest: '/invest/my/', singles: '/singles/my/', gongbang: '/gongbang/my/', mokdaehumun: '/mokdaehumun/my' });
export const NO_TRAILING_SLASH = new Set(['stats', 'trend', 'history', 'hub', 'trade', 'promotion']);
const RESERVED_FIRST = new Set(['', 'my', 'auth', 'admin', 'api', 'shell', 'workspace-api', 'privacy', 'terms', 'checkin']);

// SITE-MYPAGE-EVERY-SITE-001 (2026-12-25 소유자 지시): 마이페이지가 없던 허브·통합·모듈·전문기능 사이트도 모두 자기 마이페이지를
// 갖는다(2026-12-19 「허브·모듈에는 두지 않는다」 대체). 아래 목록은 사이트가 아닌 주소뿐이다 — 이름은 통합 계정 화면(/my/)으로 간다.
// 화면 사본: shell/site-mypage.js·shell/unified-user-auth.js·site-member-menu-guarantee.js — 같은 목록인지 테스트가 확인한다.
// 처음 보는 사이트(새 고객 사이트)는 기본으로 마이페이지가 있다.
export const SITE_MYPAGE_EXCLUDED = Object.freeze({
  // 통합 계정 화면 자신과, 다른 주소로 넘어가는 옛 주소·별칭(space→/my/, stores→/cmpmyi, pay→/ekodipay/, ekodibooks→/books/)
  my: 'hub', space: 'alias', stores: 'alias', pay: 'alias', ekodibooks: 'alias',
  // 공개된 사이트 화면이 없는 곳(비공개·404, meet 첫 화면은 관리자 화면으로 이동) — 2026-12-25 실주소 확인
  cheonggye: 'closed', cgconnect: 'closed', org: 'closed', media: 'closed', marketing: 'closed', meet: 'closed',
  // 여러 매장의 운영 작업 화면(열 때마다 고른 매장이 달라진다) — 각 매장 사이트에 마이페이지가 있다.
  shop: 'operator',
});
const EXCLUDED_SUBJECT_ALIASES = Object.freeze({ 'cheonggye-local': 'cheonggye' });
export function siteHasMyPage(value = '') {
  const key = String(value || '').trim().toLowerCase();
  if (!key) return false;
  return !Object.hasOwn(SITE_MYPAGE_EXCLUDED, EXCLUDED_SUBJECT_ALIASES[key] || key);
}

export function siteMyPageUrl(subject, canonicalPath = '') {
  const raw = String(subject || '').trim().toLowerCase();
  const own = OWN_MY_PAGES[siteMemberSubject(raw) || raw];
  if (own) return own;
  const path = String(canonicalPath || '').trim();
  const first = path.split('/').filter(Boolean)[0]?.toLowerCase() || '';
  if (!siteHasMyPage(raw) || (first && !siteHasMyPage(first))) return '/my/';
  if (!path.startsWith('/') || path.startsWith('//') || RESERVED_FIRST.has(first) || !/^\/[a-z0-9][a-z0-9/_-]*$/i.test(path)) return '/my/';
  const base = path.replace(/\/+$/, '');
  // 끝에 / 없는 주소가 정식인 사이트는 그대로 쓴다(/promotion/ 은 이동하며 ?view=my 를 잃는다 — 2026-12-19 실주소 확인).
  return NO_TRAILING_SLASH.has(first) ? `${base}?${SITE_MYPAGE_VIEW_PARAM}=${SITE_MYPAGE_VIEW_VALUE}` : `${base}/?${SITE_MYPAGE_VIEW_PARAM}=${SITE_MYPAGE_VIEW_VALUE}`;
}

// 사이트 등급(역할) 표시 이름. 모르는 역할은 '회원'.
const ROLE_LABELS = Object.freeze({
  super_admin: '최고관리자', platform_admin: '최고관리자', tenant_admin: '사이트관리자', workspace_admin: '사이트관리자', admin: '사이트관리자',
  owner: '대표', store_owner: '점주', client_admin: '사이트관리자', senior_pastor: '담임목사', pastor: '목회자', church_treasurer: '재정 담당',
  church_finance: '재정 담당', care_staff: '돌봄 담당', hq_manager: '본부 관리자', manager: '운영 관리자', marketing_manager: '마케팅 담당',
  marketer: '마케팅 담당', client_editor: '편집 담당', accounting_manager: '회계 담당', accountant: '회계 담당', store_staff: '매장 직원', staff: '스태프',
  media_staff: '미디어 담당', education_staff: '교육 담당', mission_staff: '선교봉사 담당', member: '회원',
});
export function siteRoleLabel(role = '', { platformAdmin = false } = {}) {
  if (platformAdmin) return ROLE_LABELS.super_admin;
  return ROLE_LABELS[normalizeTenantAdminRole(role)] || ROLE_LABELS.member;
}

// 전용 관리 탭이 등록되지 않은 사이트의 사이트관리: 그 사이트 관리자 화면(공통메뉴)을 탭 바로 아래 같은 출처 프레임으로 연다.
// 상인회·비즈처럼 전용메뉴가 등록된 사이트는 그 전용메뉴도 탭으로 보인다.
// SITE-MYPAGE-PERSONAL-001 (2026-12-19 소유자 지시): 「사이트관리」를 누르면 바로 아래에 그 사이트의 실제 관리 메뉴 이름이
// 탭으로 보이고, 탭을 누르면 그 아래에 화면이 열린다(관리자 화면 하나만 두던 방식 대체).
// 공통 사이트 관리자 화면(/{사이트}/admin/{메뉴}, workspace-admin-page.js)의 메뉴·필요 권한과 같다 — 테스트가 그 화면의
// SECTION_CAPABILITY 와 어긋나지 않는지 확인한다. 각 화면은 같은 출처 프레임(?embed=my)에서 본문만 열린다.
const ws = (key, label, capability) => Object.freeze({ key, label, capability });
export const WORKSPACE_ADMIN_MY_GROUPS = Object.freeze([
  Object.freeze({ id: 'operations', label: '운영', items: Object.freeze([ws('overview', '운영 홈', 'dashboard'), ws('work', '업무', 'operations'), ws('confirmations', '지급 · 수령 확인', 'confirmations')]) }),
  Object.freeze({ id: 'communication', label: '소통 · 홍보', items: Object.freeze([ws('publishing', '채널관리', 'marketing'), ws('marketing', '마케팅 AI', 'marketing'), ws('mail', '메일', 'connections'), ws('languages', '다국어 번역 · 게시', 'language')]) }),
  Object.freeze({ id: 'management', label: '재무 · 문서', items: Object.freeze([ws('finance', '재무', 'finance'), ws('edocs', '전자문서 · 서명', 'access'), ws('documents', '문서함', 'access')]) }),
  Object.freeze({ id: 'settings', label: '사이트 설정', items: Object.freeze([ws('services', '서비스설정', 'site'), ws('chrome', '헤더 · 푸터', 'site'), ws('design', '사이트 디자인', 'site'), ws('members', '사용자 · 권한', 'access'), ws('status', '운영 상태', 'logs'), ws('records', '변경 · 감사 기록', 'reports')]) }),
]);
// SITE-MYPAGE-MEMBERS-001 (2026-12-19 소유자 지시): 사이트의 「회원 공간」을 마이페이지 안 탭으로 넣는다. 마이페이지 첫 탭 아래에
// [내 정보] [회원 정보·공개 설정] [동문 명단] … 탭이 생기고, 누르면 바로 아래에 그 내용이 보인다. 회원 공간 화면(src)은 같은 출처
// 프레임에서 본문만 열리고(?embed=my), 영역마다 data-ekodi-member-pane="키"를 단다. 권한에 따라 회원 공간 화면이 숨긴 영역은 탭도 숨는다.
export const SITE_MEMBER_SPACES = Object.freeze({
  mnubiz: Object.freeze({
    label: '회원 공간', src: '/mnubiz/members?embed=my',
    sections: Object.freeze([
      Object.freeze({ key: 'profile', label: '회원 정보 · 공개 설정' }),
      Object.freeze({ key: 'register', label: '회원 등록' }),
      Object.freeze({ key: 'directory', label: '동문 명단' }),
      Object.freeze({ key: 'admin', label: '회원 관리' }),
      Object.freeze({ key: 'guide', label: '회원 안내' }),
    ]),
  }),
});
export function siteMemberSpace(subject = '') {
  return SITE_MEMBER_SPACES[siteMemberSubject(subject) || String(subject || '').trim().toLowerCase()] || null;
}
// 참여(QR 출석) 모듈을 쓰는 사이트: 마이페이지 첫 화면에 내 참여 기록, 사이트관리에 참여관리(QR·승인) 탭.
export function siteParticipation(subject = '') {
  const key = CHECKIN_SUBJECT_SITE[siteMemberSubject(subject)] || '';
  const site = key ? CHECKIN_SITES[key] : null;
  return site ? Object.freeze({ site: key, tenant: site.tenant, name: site.name }) : null;
}
const capable = (role, capabilityKey) => { const capability = TENANT_ADMIN_CAPABILITIES[capabilityKey]; return Boolean(capability) && tenantAdminCan(role, capability); };
const SINGLE_ADMIN_ROOT = /^\/[a-z0-9][a-z0-9-]{0,60}\/admin$/i;
const ORGANIZATION_ADMIN_CAPABILITY = Object.freeze({ overview: 'dashboard', officers: 'access', notices: 'operations', finance: 'finance', budget: 'finance', attendance: 'attendance' });
// 전용 관리 탭이 등록되지 않은 사이트의 사이트관리. workspaceAdmin: 그 사이트 관리자 화면이 공통 사이트 관리자 화면일 때
// (site-chrome 의 활성 테넌트) 메뉴별 탭을 만든다. 아니면 그 사이트 관리자 화면 하나를 연다.
// 사이트 소식지 관리 탭(등록된 사이트만). 상인회는 자체 마이페이지(/cgma/my/)에 이미 있다.
function newsletterGroups(subject, role, platformAdmin) {
  const href = newsletterAdminHref(subject);
  if (!href || siteMemberSubject(subject) === 'cgma' || !(platformAdmin || capable(role, 'marketing'))) return [];
  return [{ id: 'newsletter', label: '소식', items: [{ key: 'sosik', label: '소식지 관리', href, top: false }] }];
}
// Keep legacy member consumers unchanged. Only view=my expands the local controls.
const MALL_MY_ITEMS = Object.freeze([
  ws('overview', '운영 홈', 'dashboard'), ws('products', '상품', 'catalog'),
  ws('suppliers', '공급처별 상품', 'supplyNetwork'), ws('sourcing', '판매채널 · 공급망', 'supplyNetwork'),
  ws('analytics', '주문 · 성과', 'sales'), ws('channels', '게시채널', 'marketing'),
  ws('growth', 'AI 자동영업', 'marketing'), ws('confirmations', '지급 · 수령', 'confirmations'),
  ws('design', '몰 설정', 'site')
]);
// 버튼 줄에는 두지 않지만 주소로 바로 열 수 있는 몰 화면(SITE-CHROME-UNIFY-002). 주소로 열 때만 그 이름의 버튼이 나온다.
const MALL_EXTRA_ITEMS = Object.freeze([
  ws('services', '서비스설정', 'site'), ws('languages', '다국어 번역 · 게시', 'language'), ws('sales', '매출', 'sales'),
  ws('marketing', '마케팅 AI', 'marketing'), ws('automation', '자동화', 'marketing'),
]);
const STORE_MY_ITEMS = Object.freeze([
  ws('overview', '운영 홈', 'dashboard'),
  ws('pos', 'POS 통합화면', 'orders'),
  ws('mobile', '모바일 주문', 'orders'),
  ws('delivery', '배달플랫폼', 'orders'),
  ws('orders', '주문 · 채널', 'orders'),
  ws('sales', '매출', 'sales'),
  ws('menu', '메뉴 · 가격', 'catalog'),
  ws('inventory', '재고', 'inventory'),
  ws('customers', '고객', 'customers'),
  ws('reviews', '리뷰', 'reviews'),
  ws('marketing', '마케팅 AI', 'marketing'),
  ws('publishing', '채널관리', 'marketing'),
  ws('work', '매장업무', 'operations'),
  ws('site', '사용자 사이트', 'site'),
  ws('connections', '연결관리', 'connections'),
  ws('finance', '비용 · 정산', 'finance'),
  ws('members', '사용자 · 권한', 'access'),
  ws('chrome', '헤더 · 푸터', 'site')
]);
// STORE-STAFF-PAYROLL-001: 비비큐 무안청계점·피자마루 목포대점 공동 「직원 · 급여」. 비용 · 정산 바로 다음에 둔다.
const STORE_STAFF_MY_ITEMS = Object.freeze(STORE_MY_ITEMS.flatMap((i) => (i.key === 'finance' ? [i, ws('staff', '직원 · 급여', 'access')] : [i])));
// TAX-FILING-001 (2026-12-29 소유자 지시): 자담치킨·피자마루 공통 「세금신고」. 자담치킨은 닫은 매장이라 피자마루 사이트관리에서 연다.
const PIZZAMARU_MY_ITEMS = Object.freeze(STORE_STAFF_MY_ITEMS.flatMap((i) => (i.key === 'finance' ? [i, ws('tax-filing', '세금신고', 'access')] : [i])));
// BBQCG-ADMIN-TABS-001 (2026-12-28 소유자 지시): 비비큐 무안청계점은 20개 탭을 7개 분류로 묶고, 분류를 누르면 첫 화면이 바로 열린다.
// 이어진 원장이 없어 늘 비어 있던 고객·리뷰·재고·비용정산, 운영 홈과 겹치는 매출, 배달앱과 겹치는 연결관리, 홈페이지에 반영되지 않는 헤더·푸터는 메뉴에서 뺐다(화면은 남아 있다).
const BBQCG_MY_GROUPS = Object.freeze([
  { id: 'home', label: '홈', items: [ws('overview', '운영 홈', 'dashboard')] },
  { id: 'orders', label: '주문', items: [ws('orders', '주문 현황', 'orders'), ws('mobile', '휴대폰 주문 · 결제', 'orders'), ws('pos', '매장 PC 프로그램', 'orders'), ws('delivery', '배달앱', 'orders')] },
  { id: 'menu', label: '메뉴', items: [ws('menu', '메뉴 · 가격', 'catalog')] },
  { id: 'marketing', label: '마케팅 AI', items: [ws('marketing', '이번 주 홍보', 'marketing'), ws('publishing', '채널관리', 'marketing')] },
  { id: 'staff', label: '직원 · 급여', items: [ws('staff', '직원 · 급여', 'access')] },
  { id: 'tax-filing', label: '세금신고', items: [ws('tax-filing', '세금신고', 'access')] },
  { id: 'work', label: '매장업무', items: [ws('work', '매장업무', 'operations')] },
  { id: 'settings', label: '설정', items: [ws('site', '매장 정보', 'site'), ws('members', '사용자 · 권한', 'access')] }
]);
function completeRegisteredHub(hub) {
  const seen = new Set(hub.groups.flatMap(g => g.items.map(item => item.key)));
  const church = hub.subject === 'ekodi-church';
  const base = church ? CHURCH_ADMIN_BASE : MISSION_ADMIN_BASE;
  const source = church
    ? CHURCH_ADMIN_MENU.filter(g => g.scope === 'common').map(g => ({ ...g, items: g.tabs }))
    : WORKSPACE_ADMIN_MY_GROUPS;
  const extra = [];
  for (const group of source) {
    const items = [];
    for (const item of group.items) {
      if (seen.has(item.key) || !capable(hub.role, item.capability)) continue;
      seen.add(item.key);
      items.push({ key: item.key, label: item.label, href: base + '/' + item.key + '?embed=my', top: false });
    }
    if (items.length) extra.push({ id: 'common-' + group.id, label: group.label, items });
  }
  // SITE-ADMIN-HUB-CATEGORY-001: 같은 분류명은 한 분류로 합친다(분류명 → 세부 탭).
  const merged = [];
  for (const g of [...hub.groups, ...extra]) {
    const same = merged.find((m) => m.label === g.label);
    if (same) same.items = [...same.items, ...g.items]; else merged.push({ ...g, items: [...g.items] });
  }
  return Object.freeze({ ...hub, groups: merged });
}

export const HOMEPAGE_SITE_MANAGE_ITEMS = Object.freeze([
  Object.freeze({ key: 'requests', label: '구독 신청', href: '/homepage/admin?embed=my&view=requests' }),
  Object.freeze({ key: 'waiting', label: '공개 대기', href: '/homepage/admin?embed=my&view=requests&f=waiting' }),
  Object.freeze({ key: 'sales', label: '영업 대기', href: '/homepage/admin?embed=my&view=requests&f=sales' }),
  Object.freeze({ key: 'churches', label: '교회 사전 구축', href: '/homepage/admin?embed=my&view=churches' }),
]);
export function siteAdminHubMenuForSite(subject, { role = '', platformAdmin = false, canManage = false, adminRoot = '', label = '', workspaceAdmin = false } = {}) {
  const registered = siteAdminHubMenu(subject, { role, platformAdmin });
  if (registered) return completeRegisteredHub(registered);
  const key = siteMemberSubject(subject) || String(subject || '').trim().toLowerCase();
  const root = String(adminRoot || '');
  const effectiveRole = platformAdmin ? 'super_admin' : normalizeTenantAdminRole(role);
  if (!(platformAdmin || canManage) || !root.startsWith('/') || root.startsWith('//') || !/\/admin\/?$/.test(root)) return null;
  const site = SITE_MEMBER_MENUS[siteMemberSubject(subject)];
  const roleForMenu = effectiveRole || 'tenant_admin';
  const base = root.replace(/\/+$/, '');
  const mall = ['mall', 'ekodimall'].includes(key) && base === '/ekodimall/admin';
  const store = ['bbqcg', 'pizzamaru', 'yogurt'].includes(key) && base === '/' + key + '/admin';
  if (store && key === 'bbqcg') {
    const groups = BBQCG_MY_GROUPS.map((g) => ({ id: g.id, label: g.label, items: g.items.filter((i) => capable(effectiveRole, i.capability))
      .map((i) => ({ key: i.key, label: i.label, href: `${base}/${i.key}?embed=my`, top: false })) })).filter((g) => g.items.length);
    if (groups.length) return Object.freeze({ version: SITE_MYPAGE_VERSION, subject: key, label, role: effectiveRole, commonHref: null,
      groups: [...groups, ...newsletterGroups(subject, effectiveRole, platformAdmin)] });
  }
  // HOMEPAGE-SITE-MANAGE-001 (2026-12-28 소유자 지시): 최고관리자 /admin 「홈페이지 구독 신청」을 이 사이트 「사이트관리」로 이관.
  // 같은 /homepage/admin 화면을 탭별로 연다. 처리 권한은 DB 함수(is_platform_admin)가 다시 확인한다.
  if (key === 'homepage' && base === '/homepage/admin') {
    return Object.freeze({ version: SITE_MYPAGE_VERSION, subject: key, label: label || '에코디 홈페이지', role: effectiveRole || 'super_admin', commonHref: null,
      groups: [{ id: 'homepage-ops', label: '구독 운영', items: HOMEPAGE_SITE_MANAGE_ITEMS.map((i) => ({ ...i, top: false })) }, ...newsletterGroups(subject, roleForMenu, platformAdmin)] });
  }
  if (mall || store) {
    const items = (mall ? MALL_MY_ITEMS : key === 'pizzamaru' ? PIZZAMARU_MY_ITEMS : key === 'bbqcg' ? STORE_STAFF_MY_ITEMS : STORE_MY_ITEMS).filter(i => capable(effectiveRole, i.capability))
      .map(i => ({ key: i.key, label: i.label, href: base + '/' + i.key + '?embed=my', top: false }));
    // EKODI-MALL-ORDER-OPS-MANUAL-RETRY-001 (2026-12-30): 주문·발주 관리. 2026-12-30 소유자 지시로 메뉴를 유지한 채 아래에 본문만 연다(?embed=my). 최종 권한은 몰 API가 확인한다.
    if (mall && platformAdmin) items.splice(1, 0, { key: 'order-ops', label: '주문 · 발주', href: '/ekodimall/order-ops?embed=my', top: false });
    if (items.length) return Object.freeze({ version: SITE_MYPAGE_VERSION, subject: key, label, role: effectiveRole,
      commonHref: null, groups: [{ id: mall ? 'mall' : 'store', label: mall ? '몰 관리' : '매장관리', items }, ...newsletterGroups(subject, effectiveRole, platformAdmin)],
      ...(mall ? { extras: MALL_EXTRA_ITEMS.filter(i => capable(effectiveRole, i.capability)).map(i => ({ key: i.key, label: i.label, href: `${base}/${i.key}?embed=my`, top: false })) } : {}) });
  }
  // SITE-COMMON-ADMIN-001: 공통 관리 화면을 쓰는 에코디 서비스 사이트는 자체 관리 화면 + 실제로 동작하는 공통 메뉴.
  const commonGroup = commonSiteAdminGroup(key, base, (capability) => capable(roleForMenu, capability));
  const sections = workspaceAdmin && SINGLE_ADMIN_ROOT.test(base) && !commonGroup;
  const embedHref = (href) => (sections && href.startsWith(base + '/') && !href.includes('?') ? `${href}?embed=my` : href);
  // 자체 마이페이지가 전용 업무 탭을 이미 가진 사이트(상인회)는 중복하지 않고 관리자 화면만 둔다.
  const dedicated = (OWN_MY_PAGES[siteMemberSubject(subject)] ? [] : (site?.groups || [])).map((g) => ({ id: g.id, label: g.label, items: g.items
    .filter((i) => capable(roleForMenu, i.capability))
    .map((i) => ({ key: i.key, label: i.label, href: embedHref(i.href), top: false })) })).filter((g) => g.items.length);
  const taken = new Set(dedicated.flatMap((g) => g.items.map((i) => i.key)));
  // 단체 관리자 화면(목포노회·함무시찰회, organization-admin-page.js)은 그 화면의 메뉴(임원 승계·공지사항·회계보고·예산·출석체크)로.
  const org = SINGLE_ADMIN_ROOT.test(base) ? ORGANIZATION_ADMIN_TENANTS.find((o) => `${o.base}/admin` === base) : null;
  if (org) {
    const items = ORGANIZATION_ADMIN_MENU.filter((i) => capable(roleForMenu, ORGANIZATION_ADMIN_CAPABILITY[i.key]))
      .map((i) => ({ key: i.key, label: i.label, href: i.key === 'overview' ? `${base}?embed=my` : `${base}/${i.key}?embed=my`, top: false }));
    const settings = sections ? WORKSPACE_ADMIN_MY_GROUPS.filter((g) => g.id === 'settings').map((g) => ({ id: g.id, label: g.label, items: g.items
      .filter((i) => capable(roleForMenu, i.capability)).map((i) => ({ key: i.key, label: i.label, href: `${base}/${i.key}?embed=my`, top: false })) })).filter((g) => g.items.length) : [];
    const groups = [...(items.length ? [{ id: 'organization', label: '운영관리', items }] : []), ...settings, ...newsletterGroups(subject, roleForMenu, platformAdmin)];
    return groups.length ? Object.freeze({ version: SITE_MYPAGE_VERSION, subject: key, label: label || org.name, role: roleForMenu, commonHref: null, groups }) : null;
  }
  const common = sections
    ? WORKSPACE_ADMIN_MY_GROUPS.map((g) => ({ id: g.id, label: g.label, items: g.items
      .filter((i) => !taken.has(i.key) && capable(roleForMenu, i.capability))
      .map((i) => ({ key: i.key, label: i.label, href: `${base}/${i.key}?embed=my`, top: false })) })).filter((g) => g.items.length)
    : [...(commonGroup && (!commonSiteAdmin(key).own || key === 'gongbang') ? [] : [{ id: 'site-admin', label: '사이트관리', items: [{ key: 'home', label: '관리자 화면', href: base, top: false }] }]),
      ...(commonGroup ? [commonGroup] : [])];
  const participation = OWN_MY_PAGES[siteMemberSubject(subject)] ? null : siteParticipation(subject);
  const checkin = participation && (platformAdmin || capable(roleForMenu, 'attendance') || capable(roleForMenu, 'memberRoster'))
    ? [{ id: 'participation', label: '참여관리', items: [{ key: 'checkin', label: '참여관리 · QR출석', href: `/checkin/manage?site=${participation.site}&embed=1`, top: false }] }]
    : [];
  const [first, ...rest] = common;
  const groups = [...(first ? [first] : []), ...dedicated, ...checkin, ...rest, ...newsletterGroups(subject, roleForMenu, platformAdmin)];
  return Object.freeze({ version: SITE_MYPAGE_VERSION, subject: key, label: label || site?.label || '', role: roleForMenu, commonHref: null, groups });
}

// 「전체관리」 탭(최고관리자만). 플랫폼 관리자 화면(ekodi.kr/admin)의 1차 그룹·2차 메뉴와 같은 이름·주소를 쓴다
// (test/site-mypage-tabs.test.mjs 가 admin-menu-registry.js 와 어긋나지 않는지 확인한다).
// 최고관리자 화면은 별도 인증(site=admin)을 거쳐 열리므로, 탭 아래에는 메뉴를 보이고 누르면 그 화면으로 이어진다.
const pm = (id, label, group, section) => Object.freeze({ id, label, href: `/admin/${group}/${section}` });
export const PLATFORM_ADMIN_MY_MENU = Object.freeze([
  Object.freeze({ id: 'home', label: '홈', items: Object.freeze([pm('dashboard', '플랫폼 현황', 'home', 'platform-overview'), pm('governance-policy', '헌법·운영정책', 'home', 'governance-policy')]) }),
  Object.freeze({ id: 'ai', label: 'AI 운영', items: Object.freeze([pm('control', 'AI 운영센터', 'ai', 'aiops'), pm('growth-intelligence', '검색노출·홍보 현황', 'ai', 'search-visibility'), pm('automation-policy', 'AI 정책·사용 등급', 'ai', 'ai-settings')]) }),
  Object.freeze({ id: 'services', label: '서비스·엔진', items: Object.freeze([pm('engines', '공통모듈 AI', 'services', 'engine-all'), pm('platform-content', '플랫폼 콘텐츠 서비스', 'services', 'books'), pm('activity-points', '활동포인트 운영', 'services', 'points'), pm('participation', '참여관리', 'services', 'participation')]) }),
  Object.freeze({ id: 'finance', label: '재무', items: Object.freeze([pm('revenue', '결제·정산', 'finance', 'finance'), pm('usage', '사용량·비용', 'finance', 'api-cost'), pm('infrastructure-costs', '비용·인프라 관리', 'finance', 'infra-costs')]) }),
  Object.freeze({ id: 'ops', label: '운영·안정성', items: Object.freeze([pm('health', '운영상태', 'ops', 'site-health'), pm('domain-watch', '도메인', 'ops', 'domain-control'), pm('releases', '배포·장애', 'ops', 'deployments'), pm('system', '시스템 구조', 'ops', 'architecture'), pm('infra', '실행 인프라', 'ops', 'devices')]) }),
  Object.freeze({ id: 'settings', label: '설정·연동', items: Object.freeze([pm('design', '디자인·언어', 'settings', 'public-site-controls'), pm('integrations', '연동·저장소', 'settings', 'ai-module-spec')]) }),
  Object.freeze({ id: 'accounts', label: '계정·보안', items: Object.freeze([pm('identity', '계정·권한', 'accounts', 'users-access'), pm('security', '보안·감사', 'accounts', 'security'), pm('social-accounts', '외부 채널 계정', 'accounts', 'social-accounts')]) }),
  // ADMIN-SITE-FUNCTION-HUB-001 (2026-12-21): 플랫폼 공통 메뉴 다음에 「사이트별 기능」.
  Object.freeze({ id: 'sites', label: '사이트별 기능', items: Object.freeze([
    pm('site-fn-all', '사이트별 전체', 'sites', 'site-fn-all'), pm('site-fn-settings', '설정·운영', 'sites', 'site-fn-settings'),
    pm('site-fn-members', '회원·권한', 'sites', 'site-fn-members'), pm('site-fn-events', '행사·참여', 'sites', 'site-fn-events'),
    pm('site-fn-channels', '채널·소식', 'sites', 'site-fn-channels'), pm('site-fn-ai', 'AI 기능', 'sites', 'site-fn-ai'),
    pm('site-fn-finance', '재무·문서', 'sites', 'site-fn-finance'), pm('site-fn-commerce', '매장·몰', 'sites', 'site-fn-commerce'),
    pm('site-fn-etc', '기타 전용', 'sites', 'site-fn-etc'), pm('site-fn-compare', '기능 비교표', 'sites', 'site-fn-compare'),
    pm('site-class-all', '전체 사이트 목록', 'sites', 'sites-all'), pm('menu-templates', '관리자 메뉴 템플릿', 'sites', 'menu-templates'),
  ]) }),
]);
export function platformAdminMyMenu({ platformAdmin = false } = {}) { return platformAdmin === true ? PLATFORM_ADMIN_MY_MENU : null; }
