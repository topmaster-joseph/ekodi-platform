// SITE-COMMON-ADMIN-001 (2026-12-31 소유자 지시): "공통 관리화면이 없는 에코디 관련 사이트는 만들어서 해. 에코디동행, 투자, 학습 등"
//
// 공통 사이트 관리 화면(workspace-admin-page.js)을 쓰는 에코디 서비스 사이트 등록부. 주소 · 메뉴 · 이름 · 자체점검이 모두 이 목록을 읽는다.
//  own       그 사이트가 원래 가진 관리 화면. /{사이트}/admin 은 그대로 두고 공통 화면은 /{사이트}/admin/{메뉴} 에만 연다.
//            없으면 /{사이트}/admin 도 공통 화면이다.
//  sections  이 사이트들에서 실제로 동작하는 공통 메뉴만 연다. 'all' 은 고객 테넌트까지 갖춘 사이트(에코디연구소).
// 이 목록은 권한을 주지 않는다. 화면과 각 API 가 테넌트 권한을 서버에서 다시 확인한다.
// 자체 관리 화면이 이미 충분한 사이트(보험·홈페이지·몰·메일·라이브·워크·소식)와 다른 워커가 주소를 통째로 맡는
// 결제·펀딩(/ekodipay, /funding)은 넣지 않는다.
export const COMMON_SITE_ADMIN_SECTIONS = Object.freeze(['overview', 'edocs', 'documents', 'services']);
const row = (name, own = '', extra = {}) => Object.freeze({ name, tenant: '', own, sections: COMMON_SITE_ADMIN_SECTIONS, ...extra });
export const COMMON_SITE_ADMINS = Object.freeze({
  singles: row('에코디 동행', '/singles/admin'),
  invest: row('에코디투자', '/invest/admin'),
  learn: row('에코디학습'),
  edu: row('에코디교육', '/edu/admin'),
  books: row('에코디서점', '/books/admin'),
  publishing: row('에코디출판', '/publishing/admin/'),
  print: row('에코디인쇄', '/print/admin'),
  gongbang: row('에코디공방', '/gongbang/my/'),
  ekodilab: row('에코디연구소', '', { tenant: 'ekodi-lab', sections: 'all' }),
  photos: row('에코디사진'),
  bible: row('에코디성경읽기'),
  admission: row('에코디입시'),
  policy: row('에코디정책'),
  village: row('에코디 마을공동체'),
  messenger: row('에코디메신저'),
  video: row('에코디 영상서재'),
  music: row('에코디뮤직'),
});
const LABELS = Object.freeze({ overview: '운영 홈', edocs: '전자문서 · 서명', documents: '문서함', services: '서비스설정' });
const CAPABILITY = Object.freeze({ overview: 'dashboard', edocs: 'access', documents: 'access', services: 'site' });

export function commonSiteAdmin(value = '') {
  const key = String(value || '').trim().toLowerCase();
  return Object.hasOwn(COMMON_SITE_ADMINS, key) ? COMMON_SITE_ADMINS[key] : null;
}
/** 공통 화면이 맡는 주소인가. 자체 관리 화면의 주소(/X/admin, 등록하지 않은 하위 주소)는 건드리지 않는다. */
export function isCommonSiteAdminPath(pathname = '') {
  const match = /^\/([a-z0-9-]+)\/admin(?:\/([a-z][a-z-]{0,40}))?\/?$/.exec(String(pathname || ''));
  const site = match && commonSiteAdmin(match[1]);
  if (!site) return false;
  if (!match[2]) return !site.own;
  return site.sections === 'all' || site.sections.includes(match[2]);
}
/** 「사이트관리」 메뉴에 붙는 공통 관리 묶음. can(권한이름) 이 허용한 것만. 전체 메뉴를 쓰는 사이트는 null(기존 계산을 따른다). */
export function commonSiteAdminGroup(value, base, can) {
  const site = commonSiteAdmin(value);
  if (!site || site.sections === 'all' || base !== `/${String(value).toLowerCase()}/admin`) return null;
  const items = site.sections.filter(key => !(site.own && key === 'overview') && can(CAPABILITY[key]))
    .map(key => ({ key, label: LABELS[key], href: `${base}/${key}?embed=my`, top: false }));
  return items.length ? { id: 'common-admin', label: '공통 관리', items } : null;
}
/** 자체 관리 화면이 없던 사이트의 관리 주소(공통 화면). */
export const COMMON_SITE_ADMIN_PATHS = Object.freeze(Object.fromEntries(Object.entries(COMMON_SITE_ADMINS)
  .filter(([, site]) => !site.own && !site.tenant).map(([key]) => [key, `/${key}/admin`])));
export const COMMON_SITE_LABELS = Object.freeze(Object.fromEntries(Object.entries(COMMON_SITE_ADMINS).map(([key, site]) => [key, site.name])));
