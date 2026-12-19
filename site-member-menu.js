// SITE-MY-DEDICATED-MENU-001 (2026-12-12 소유자 지시)
// 사이트 관리자 화면의 「전용메뉴」(그 사이트에만 있는 업무: 교적·돌봄·예배·재정 등)는 관리자 화면이 아니라
// 그 사이트의 마이페이지에서 로그인한 계정의 권한에 맞게 보인다. 관리자 화면에는 「공통메뉴」(사이트 운영)만 남는다.
// 최고관리자도 사용자 사이트에 로그인하면 같은 마이페이지 메뉴를 쓰고, 플랫폼 전체를 다루는 최고관리자 전용 메뉴는
// 마이페이지에 섞지 않고 최고관리자 전용 페이지(ekodi.kr/admin)로만 연결한다.
//
// 이 모듈은 메뉴 모양만 정한다(권한을 주지 않는다). 각 목적지 화면·API가 서버에서 권한을 다시 확인한다.
import { CHURCH_ADMIN_MENU } from './church-admin-navigation.js';
import { TENANT_ADMIN_CAPABILITIES, tenantAdminCan, normalizeTenantAdminRole } from './tenant-admin-policy.js';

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
    group('cgma-review', '상인회 · 심사', [
      item('checkin', '행사 출석체크(QR)', 'memberRoster', '/cgma/checkin/admin/'),
      item('edocs', '전자문서 · 서명', 'access', '/cgma/admin/edocs'), item('member', '상인회 명단관리', 'memberRoster', '/cgma/admin/member'),
      item('stores', '상가 전체명부', 'memberRoster', '/cgma/admin/stores'), item('bylaws', '상인회 정관', 'memberRoster', '/cgma/admin/bylaws'),
      item('booths', '축제 참여부스 선정', 'access', '/cgma/admin/booths'), item('festival', '모터페스티벌 신청', 'access', '/cgma/admin/festival'),
    ]),
    group('cgma-operations', '상인회 · 운영', [
      item('accounting', '수입·지출 관리', 'finance', '/cgma/admin/accounting'), item('market-oversight', '상권 운영 현황', 'operations', '/cgma/admin/market-oversight'),
      item('petitions', '민원·동의 접수', 'access', '/cgma/admin/petitions'), item('ip-archive', '지식재산권 자료실', 'access', '/cgma/admin/ip-archive'),
      item('education-survey', 'AI 교육 신청현황', 'operations', '/cgma/admin/education-survey'),
    ]),
  ]) }),
  // EKODI-PARTICIPATION-001: 경영동문회도 통합 마이페이지(/my/?site=mnubiz)에서 참여현황·참여관리를 쓴다.
  mnubiz: Object.freeze({ label: '경영동문회', myPath: '/my/?site=mnubiz', adminPath: '/mnubiz/admin', groups: Object.freeze([]) }),
  jubilee: Object.freeze({ label: '희년세상협동조합', myPath: '/my/?site=jubilee', adminPath: '/jubilee/admin', groups: Object.freeze([]) }),
  open: Object.freeze({ label: '열린유통협동조합', myPath: '/my/?site=open', adminPath: '/open/admin', groups: Object.freeze([]) }),
  'ekodi-biz': Object.freeze({ label: '에코디비즈', myPath: '/my/?site=ekodi-biz', adminPath: '/ekodibiz/admin', groups: Object.freeze([
    group('biz', '비즈 업무', [item('business-center', '비즈 통합업무센터', 'operations', '/ekodibiz/admin/business-center'), item('finance', '재무', 'finance', '/ekodibiz/admin/finance'), item('mall', '에코디몰', 'dashboard', '/ekodibiz/admin/mall')]),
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
const churchHubGroups = CHURCH_ADMIN_MENU.filter((g) => g.scope === 'dedicated')
  .map((g) => group(g.id, g.label, g.tabs.map((t) => hubItem(t.key, t.label, t.capability, CHURCH_ADMIN_BASE, t.href))));
const missionHubGroups = [
  group('mission', '선교회 운영', [hubItem('overview', '운영 홈', 'dashboard', MISSION_ADMIN_BASE), hubItem('saturday', '토요모임 · 모임준비실', 'activities', MISSION_ADMIN_BASE, '/ekodimission/prep/'), hubItem('activities', '행사 · 신청자', 'activities', MISSION_ADMIN_BASE)]),
  group('channels', '채널관리', [hubItem('publishing', '채널 관리', 'marketing', MISSION_ADMIN_BASE), hubItem('marketing', '마케팅 AI', 'marketing', MISSION_ADMIN_BASE)]),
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
    .filter((i) => { const capability = TENANT_ADMIN_CAPABILITIES[i.capability]; return Boolean(capability) && tenantAdminCan(effectiveRole, capability); })
    .map((i) => ({ key: i.key, label: i.label, href: i.href, top: i.top })) })).filter((g) => g.items.length);
  const commonHref = COMMON_HUB_CAPABILITIES.some((c) => TENANT_ADMIN_CAPABILITIES[c] && tenantAdminCan(effectiveRole, TENANT_ADMIN_CAPABILITIES[c])) ? site.commonHref : null;
  return groups.length || commonHref ? Object.freeze({ version: SITE_MEMBER_MENU_VERSION, subject: key, label: site.label, role: effectiveRole, commonHref, groups }) : null;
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
const OWN_MY_PAGES = Object.freeze({ 'ekodi-church': '/ekodichurch/my/', ekodimission: '/ekodimission/my/', cgma: '/cgma/my/', invest: '/invest/my/', singles: '/singles/my/', gongbang: '/gongbang/my/' });
export const NO_TRAILING_SLASH = new Set(['stats', 'trend', 'history', 'hub', 'trade', 'promotion']);
const RESERVED_FIRST = new Set(['', 'my', 'auth', 'admin', 'api', 'shell', 'workspace-api', 'privacy', 'terms', 'checkin']);

export function siteMyPageUrl(subject, canonicalPath = '') {
  const raw = String(subject || '').trim().toLowerCase();
  const own = OWN_MY_PAGES[siteMemberSubject(raw) || raw];
  if (own) return own;
  const path = String(canonicalPath || '').trim();
  const first = path.split('/').filter(Boolean)[0]?.toLowerCase() || '';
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
export function siteAdminHubMenuForSite(subject, { role = '', platformAdmin = false, canManage = false, adminRoot = '', label = '' } = {}) {
  const registered = siteAdminHubMenu(subject, { role, platformAdmin });
  if (registered) return registered;
  const key = siteMemberSubject(subject) || String(subject || '').trim().toLowerCase();
  const root = String(adminRoot || '');
  const effectiveRole = platformAdmin ? 'super_admin' : normalizeTenantAdminRole(role);
  if (!(platformAdmin || canManage) || !root.startsWith('/') || root.startsWith('//') || !/\/admin\/?$/.test(root)) return null;
  const site = SITE_MEMBER_MENUS[siteMemberSubject(subject)];
  const roleForMenu = effectiveRole || 'tenant_admin';
  // 자체 마이페이지가 전용 업무 탭을 이미 가진 사이트(상인회)는 중복하지 않고 관리자 화면만 둔다.
  const dedicated = (OWN_MY_PAGES[siteMemberSubject(subject)] ? [] : (site?.groups || [])).map((g) => ({ id: g.id, label: g.label, items: g.items
    .filter((i) => { const capability = TENANT_ADMIN_CAPABILITIES[i.capability]; return Boolean(capability) && tenantAdminCan(roleForMenu, capability); })
    .map((i) => ({ key: i.key, label: i.label, href: i.href, top: false })) })).filter((g) => g.items.length);
  const base = root.replace(/\/+$/, '');
  const groups = [{ id: 'site-admin', label: '사이트관리', items: [{ key: 'home', label: '관리자 화면', href: base, top: false }] }, ...dedicated];
  return Object.freeze({ version: SITE_MYPAGE_VERSION, subject: key, label: label || site?.label || '', role: roleForMenu, commonHref: null, groups });
}

// 「전체관리」 탭(최고관리자만). 플랫폼 관리자 화면(ekodi.kr/admin)의 1차 그룹·2차 메뉴와 같은 이름·주소를 쓴다
// (test/site-mypage-tabs.test.mjs 가 admin-menu-registry.js 와 어긋나지 않는지 확인한다).
// 최고관리자 화면은 별도 인증(site=admin)을 거쳐 열리므로, 탭 아래에는 메뉴를 보이고 누르면 그 화면으로 이어진다.
const pm = (id, label, group, section) => Object.freeze({ id, label, href: `/admin/${group}/${section}` });
export const PLATFORM_ADMIN_MY_MENU = Object.freeze([
  Object.freeze({ id: 'home', label: '홈', items: Object.freeze([pm('dashboard', '플랫폼 현황', 'home', 'platform-overview'), pm('governance-policy', '헌법·운영정책', 'home', 'governance-policy')]) }),
  Object.freeze({ id: 'sites', label: '사이트관리', items: Object.freeze([pm('site-class-all', '전체 사이트', 'sites', 'sites-all'), pm('menu-templates', '관리자 메뉴 템플릿', 'sites', 'menu-templates')]) }),
  Object.freeze({ id: 'ai', label: 'AI 운영', items: Object.freeze([pm('control', 'AI 운영센터', 'ai', 'aiops'), pm('growth-intelligence', '검색노출·홍보 현황', 'ai', 'search-visibility'), pm('automation-policy', 'AI 정책·사용 등급', 'ai', 'ai-settings')]) }),
  Object.freeze({ id: 'services', label: '서비스·엔진', items: Object.freeze([pm('engines', '서비스 엔진', 'services', 'engine-all'), pm('platform-content', '플랫폼 콘텐츠 서비스', 'services', 'books'), pm('activity-points', '활동포인트 운영', 'services', 'points'), pm('homepage-subscriptions', '홈페이지 구독 신청', 'services', 'homepage-subscriptions'), pm('participation', '참여관리', 'services', 'participation')]) }),
  Object.freeze({ id: 'finance', label: '재무', items: Object.freeze([pm('revenue', '결제·정산', 'finance', 'finance'), pm('usage', '사용량·비용', 'finance', 'api-cost'), pm('infrastructure-costs', '비용·인프라 관리', 'finance', 'infra-costs')]) }),
  Object.freeze({ id: 'ops', label: '운영·안정성', items: Object.freeze([pm('health', '운영상태', 'ops', 'site-health'), pm('domain-watch', '도메인', 'ops', 'domain-control'), pm('releases', '배포·장애', 'ops', 'deployments'), pm('system', '시스템 구조', 'ops', 'architecture'), pm('infra', '실행 인프라', 'ops', 'devices')]) }),
  Object.freeze({ id: 'settings', label: '설정·연동', items: Object.freeze([pm('design', '디자인·언어', 'settings', 'public-site-controls'), pm('integrations', '연동·저장소', 'settings', 'ai-module-spec')]) }),
  Object.freeze({ id: 'accounts', label: '계정·보안', items: Object.freeze([pm('identity', '계정·권한', 'accounts', 'users-access'), pm('security', '보안·감사', 'accounts', 'security'), pm('social-accounts', '외부 채널 계정', 'accounts', 'social-accounts')]) }),
]);
export function platformAdminMyMenu({ platformAdmin = false } = {}) { return platformAdmin === true ? PLATFORM_ADMIN_MY_MENU : null; }
