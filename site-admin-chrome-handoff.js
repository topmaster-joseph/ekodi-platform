// SITE-CHROME-UNIFY-001 (2026-12-31 소유자 지시): "에코디로 시작하는 모든 사이트의 마이페이지와 문서함이나 전자문서 같은
// 사이트관리 세부 메뉴들은 모두 해당 사이트의 헤더와 푸터를 동일하게 사용해"
//
// 관리 화면은 그 사이트 마이페이지의 「사이트관리」 탭 안에서 본문만 열린다. 그래서 헤더·푸터는 언제나 그 사이트의 것이다.
// 사람이 브라우저로 관리 주소(/{사이트}/admin/{메뉴})를 직접 열면 그 탭의 같은 메뉴로 옮긴다. 화면 이동일 뿐 권한이 아니다.
//  - 옮기지 않는 경우: 질문값(?)이 붙은 주소(외부 연결 복귀·특정 행사 등), 등록 메뉴에 없는 화면, 브라우저 화면 이동이 아닌 요청.
//  - ?direct=1 은 자체점검 브라우저가 관리 화면 본체를 직접 확인할 때 쓴다.
//  - 프레임이 embed 없이 세부 메뉴로 이동하면 본문만 보이는 모양(?embed=my)으로 바로잡는다(헤더가 겹치지 않게).
import { siteAdminHubMenuForSite, siteMyPageUrl } from './site-member-menu.js';
import { COMMON_SITE_ADMINS, commonSiteAdmin } from './common-site-admin.js';

const WORKSPACES = Object.freeze({
  ekodichurch: 'ekodi-church', ekodimission: 'ekodimission', mission: 'ekodimission', ekodibiz: 'ekodi-biz', 'ekodibiz/trade': 'ekodi-trade',
  ekodicafe: 'ekodi-cafe', ekodilab: 'ekodi-lab', ekodimall: 'ekodimall',
});
// 자체 관리 화면에 그 사이트 헤더가 없던 곳만 첫 화면도 옮긴다. 동행·출판·인쇄·공방·메일은 이미 자기 사이트 헤더를 쓴다.
const OWN_ROOTS = new Set(['invest', 'edu', 'books', 'live', 'ekodipay']);
export const SITE_CHROME_HANDOFF_ROOTS = Object.freeze([...Object.keys(WORKSPACES), ...Object.keys(COMMON_SITE_ADMINS).filter((k) => !WORKSPACES[k]), 'live', 'ekodipay']);
const PATH = /^\/((?:ekodibiz\/trade)|[a-z0-9][a-z0-9-]{0,60})\/admin(?:\/([a-z][a-z0-9-]{0,40}))?\/?$/;

function hubKeys(root, subject) {
  const hub = siteAdminHubMenuForSite(subject, { platformAdmin: true, canManage: true, adminRoot: `/${root}/admin`, workspaceAdmin: Boolean(WORKSPACES[root]) && root !== 'ekodibiz/trade' });
  return { keys: new Set((hub?.groups || []).flatMap((g) => g.items.map((i) => i.key))), aliases: hub?.aliases || {} };
}
/** 관리 주소에 해당하는 그 사이트 마이페이지 「사이트관리」 주소. 옮길 곳이 없으면 ''. */
export function siteAdminChromeTarget(pathname = '') {
  const m = PATH.exec(String(pathname || '').toLowerCase());
  if (!m || !SITE_CHROME_HANDOFF_ROOTS.includes(m[1])) return '';
  const root = m[1], section = m[2] || '', subject = WORKSPACES[root] || root, common = commonSiteAdmin(root);
  const own = Boolean(common?.own) || root === 'live' || root === 'ekodipay';
  let key = '';
  if (!section) {
    if (own) { if (!OWN_ROOTS.has(root)) return ''; key = 'home'; }
  } else if (root === 'ekodibiz/trade') key = 'home'; // 거래 업무 메뉴는 그 화면 안의 왼쪽 메뉴에서 고른다.
  else if (root === 'live' || root === 'ekodipay') return '';
  else {
    const { keys, aliases } = hubKeys(root, subject);
    key = keys.has(section) ? section : (keys.has(aliases[section]) ? aliases[section] : '');
    if (!key && own && section === 'overview' && common) key = 'home';
    if (!key || (key === 'home' && root === 'gongbang')) return root === 'gongbang' && section === 'overview' ? '/gongbang/my/' : '';
  }
  const my = siteMyPageUrl(subject, `/${root === 'mission' ? 'ekodimission' : root}`);
  if (my === '/my/') return '';
  return `${my}${my.includes('?') ? '&' : '?'}tab=site${key ? `&admin=${key}` : ''}`;
}
export function siteAdminChromeHandoff(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const url = new URL(request.url);
  if (url.hostname !== 'ekodi.kr' || url.search || !url.pathname.toLowerCase().includes('/admin')) return null;
  const dest = String(request.headers.get('sec-fetch-dest') || '').toLowerCase();
  let location = '';
  if (dest === 'document') location = siteAdminChromeTarget(url.pathname);
  else if (dest === 'iframe' && request.headers.get('sec-fetch-site') === 'same-origin') {
    const m = PATH.exec(url.pathname.toLowerCase());
    if (m?.[2] && m[1] !== 'ekodibiz/trade' && siteAdminChromeTarget(url.pathname)) location = `${url.pathname}?embed=my`;
  }
  if (!location) return null;
  return new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store', vary: 'Sec-Fetch-Dest', 'x-ekodi-route': 'site-admin-chrome-handoff', 'x-robots-tag': 'noindex, nofollow' } });
}
