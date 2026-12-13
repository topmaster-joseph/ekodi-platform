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
// 구체적인 사이트관리 메뉴(공통+전용)를 권한별로 연다. 사이트 머리글·바닥글은 마이페이지 그대로 유지하고,
// 각 관리 화면은 같은 출처 프레임(?embed=my)으로 본문만 보인다. 권한은 목적지 화면·API가 다시 확인한다.
export const SITE_ADMIN_HUB_PATHS = Object.freeze({ 'ekodi-church': '/ekodichurch/my/?tab=admin', ekodimission: '/ekodimission/my/?tab=admin' });
const hubItem = (key, label, capability, base, href = '') => Object.freeze({ key, label, capability, href: href || `${base}/${key}?embed=my`, top: Boolean(href && !href.includes('embed=my')) });
const CHURCH_ADMIN_BASE = '/ekodichurch/admin';
const MISSION_ADMIN_BASE = '/ekodimission/admin';
const churchHubGroups = (() => {
  const services = CHURCH_ADMIN_MENU.filter((g) => g.scope === 'common' && g.id === 'services');
  const rest = CHURCH_ADMIN_MENU.filter((g) => !(g.scope === 'common' && g.id === 'services'));
  return [...services, ...rest].map((g) => group(g.id, g.label, g.tabs.map((t) => hubItem(t.key, t.label, t.capability, CHURCH_ADMIN_BASE, t.href))));
})();
const missionHubGroups = [
  group('mission', '선교회 운영', [hubItem('overview', '운영 홈', 'dashboard', MISSION_ADMIN_BASE), hubItem('saturday', '토요모임 · 모임준비실', 'activities', MISSION_ADMIN_BASE, '/ekodimission/prep/'), hubItem('activities', '행사 · 신청자', 'activities', MISSION_ADMIN_BASE)]),
  group('services', '서비스설정', [hubItem('services', '서비스설정', 'site', MISSION_ADMIN_BASE)]),
  group('channels', '채널관리', [hubItem('publishing', '채널 관리', 'marketing', MISSION_ADMIN_BASE), hubItem('marketing', '마케팅 AI', 'marketing', MISSION_ADMIN_BASE)]),
  group('office', '운영 · 문서', [hubItem('work', '업무', 'operations', MISSION_ADMIN_BASE), hubItem('confirmations', '지급 · 수령 확인', 'confirmations', MISSION_ADMIN_BASE), hubItem('finance', '재무', 'finance', MISSION_ADMIN_BASE), hubItem('edocs', '전자문서 · 서명', 'access', MISSION_ADMIN_BASE), hubItem('documents', '문서함', 'access', MISSION_ADMIN_BASE), hubItem('mail', '메일', 'connections', MISSION_ADMIN_BASE)]),
  group('site', '사이트 설정', [hubItem('chrome', '헤더 · 푸터', 'site', MISSION_ADMIN_BASE), hubItem('design', '사이트 디자인', 'site', MISSION_ADMIN_BASE), hubItem('languages', '다국어', 'language', MISSION_ADMIN_BASE)]),
  group('authority', '사용자 · 권한', [hubItem('members', '사용자 · 권한', 'access', MISSION_ADMIN_BASE), hubItem('status', '운영 상태', 'logs', MISSION_ADMIN_BASE), hubItem('records', '변경 · 감사 기록', 'reports', MISSION_ADMIN_BASE)]),
];
export const SITE_ADMIN_HUB_MENUS = Object.freeze({
  'ekodi-church': Object.freeze({ label: '에코디교회', groups: Object.freeze(churchHubGroups) }),
  ekodimission: Object.freeze({ label: '에코디선교회', groups: Object.freeze(missionHubGroups) }),
});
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
  return groups.length ? Object.freeze({ version: SITE_MEMBER_MENU_VERSION, subject: key, label: site.label, role: effectiveRole, groups }) : null;
}
