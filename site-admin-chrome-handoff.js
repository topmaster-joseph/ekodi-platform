// SITE-CHROME-UNIFY-001 (2026-12-31 소유자 지시): "에코디로 시작하는 모든 사이트의 마이페이지와 문서함이나 전자문서 같은
// 사이트관리 세부 메뉴들은 모두 해당 사이트의 헤더와 푸터를 동일하게 사용해"
//
// 관리 화면은 그 사이트 마이페이지의 「사이트관리」 탭 안에서 본문만 열린다. 그래서 헤더·푸터는 언제나 그 사이트의 것이다.
// 사람이 브라우저로 관리 주소(/{사이트}/admin/{메뉴})를 직접 열면 그 탭의 같은 메뉴로 옮긴다. 화면 이동일 뿐 권한이 아니다.
//  - 옮기지 않는 경우: 등록 메뉴에 없는 화면, 브라우저 화면 이동이 아닌 요청.
//  - 질문값(?)이 붙은 주소(외부 연결 복귀·특정 행사 등)는 그 값을 aq 로 넘겨 같은 내용이 열린다(SITE-CHROME-UNIFY-002).
//  - 관리자 로그인에서 돌아올 때 붙는 인증표(#ekodi_admin_token)는 이 탭에만 저장하고 주소에서 지운 뒤 옮긴다.
//  - ?direct=1 은 자체점검 브라우저가 관리 화면 본체를 직접 확인할 때 쓴다.
//  - 프레임이 embed 없이 세부 메뉴로 이동하면 본문만 보이는 모양(?embed=my)으로 바로잡는다(헤더가 겹치지 않게).
import { siteAdminHubMenuForSite, siteMyPageUrl } from './site-member-menu.js';
import { COMMON_SITE_ADMINS, commonSiteAdmin } from './common-site-admin.js';

const WORKSPACES = Object.freeze({
  ekodichurch: 'ekodi-church', ekodimission: 'ekodimission', mission: 'ekodimission', ekodibiz: 'ekodi-biz', 'ekodibiz/trade': 'ekodi-trade',
  ekodicafe: 'ekodi-cafe', cafe: 'ekodi-cafe', ekodilab: 'ekodi-lab', ekodimall: 'ekodimall',
});
// 자체 관리 화면에 그 사이트 헤더가 없던 곳만 첫 화면도 옮긴다. 동행·출판·인쇄·공방·메일은 이미 자기 사이트 헤더를 쓴다.
const OWN_ROOTS = new Set(['invest', 'edu', 'books', 'live', 'work', 'ekodipay']);
export const SITE_CHROME_HANDOFF_ROOTS = Object.freeze([...Object.keys(WORKSPACES), ...Object.keys(COMMON_SITE_ADMINS).filter((k) => !WORKSPACES[k]), 'live', 'work', 'ekodipay']);
const STANDALONE = new Set(['live', 'work', 'ekodipay']);
const PATH = /^\/((?:ekodibiz\/trade)|[a-z0-9][a-z0-9-]{0,60})\/admin(?:\/([a-z][a-z0-9-]{0,40}))?\/?$/;

function hubKeys(root, subject) {
  const hub = siteAdminHubMenuForSite(subject, { platformAdmin: true, canManage: true, adminRoot: `/${root === 'cafe' ? 'ekodicafe' : root}/admin`, workspaceAdmin: Boolean(WORKSPACES[root]) && root !== 'ekodibiz/trade' });
  return { keys: new Set([...(hub?.groups || []).flatMap((g) => g.items.map((i) => i.key)), ...(hub?.extras || []).map((i) => i.key)]), aliases: hub?.aliases || {} };
}
/** 관리 주소에 해당하는 그 사이트 마이페이지 「사이트관리」 주소. 옮길 곳이 없으면 ''. */
export function siteAdminChromeTarget(pathname = '') {
  const m = PATH.exec(String(pathname || '').toLowerCase());
  if (!m || !SITE_CHROME_HANDOFF_ROOTS.includes(m[1])) return '';
  const root = m[1], section = m[2] || '', subject = WORKSPACES[root] || root, common = commonSiteAdmin(root);
  const own = Boolean(common?.own) || STANDALONE.has(root);
  let key = '';
  if (!section) {
    if (own) { if (!OWN_ROOTS.has(root)) return ''; key = 'home'; }
  } else if (root === 'ekodibiz/trade') key = 'home'; // 거래 업무 메뉴는 그 화면 안의 왼쪽 메뉴에서 고른다.
  else if (STANDALONE.has(root)) return '';
  else {
    const { keys, aliases } = hubKeys(root, subject);
    key = keys.has(section) ? section : (keys.has(aliases[section]) ? aliases[section] : '');
    if (!key && own && section === 'overview' && common) key = 'home';
    if (!key || (key === 'home' && root === 'gongbang')) return root === 'gongbang' && section === 'overview' ? '/gongbang/my/' : '';
  }
  const my = siteMyPageUrl(subject, `/${root === 'mission' ? 'ekodimission' : root === 'ekodicafe' ? 'cafe' : root}`);
  if (my === '/my/') return '';
  return `${my}${my.includes('?') ? '&' : '?'}tab=site${key ? `&admin=${key}` : ''}`;
}
// 옮기는 길목. 주소의 # 부분은 서버가 볼 수 없어 작은 화면이 처리한다: 관리자 인증표는 이 탭 저장소에 넣고(관리 화면들이 쓰는 같은 자리)
// 주소·기록에 남기지 않으며, 일반 통합 로그인 조각은 그대로 넘겨 마이페이지가 받는다.
function chromeDoor(location, method) {
  const nonce = crypto.randomUUID().replace(/-/g, ''), to = JSON.stringify(location).replace(/</g, '\\u003c'), attr = location.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>여는 중 · EKODI</title><script nonce="${nonce}">(()=>{const to=${to},h=new URLSearchParams(location.hash.slice(1)),t=h.get('ekodi_admin_token');if(t){try{sessionStorage.setItem('ekodi-auth-token',t)}catch{}h.delete('ekodi_admin_token');h.delete('ekodi_admin_route')}const rest=t?h.toString():location.hash.slice(1);location.replace(to+(rest?'#'+rest:''))})()</script><noscript><meta http-equiv="refresh" content="0;url=${attr}"></noscript></head><body></body></html>`;
  return new Response(method === 'HEAD' ? null : html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', vary: 'Sec-Fetch-Dest', 'x-robots-tag': 'noindex, nofollow',
    'referrer-policy': 'no-referrer', 'x-ekodi-route': 'site-admin-chrome-handoff', 'x-ekodi-handoff-to': location,
    'content-security-policy': `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` } });
}
export function siteAdminChromeHandoff(request) {
  if (!['GET', 'HEAD'].includes(request.method)) return null;
  const url = new URL(request.url);
  if (url.hostname !== 'ekodi.kr' || url.searchParams.get('direct') === '1' || !url.pathname.toLowerCase().includes('/admin')) return null;
  const dest = String(request.headers.get('sec-fetch-dest') || '').toLowerCase();
  let location = '';
  if (dest === 'document') {
    location = siteAdminChromeTarget(url.pathname);
    url.searchParams.delete('embed');
    const rest = url.searchParams.toString();
    // 자체 관리 화면(투자·라이브 등)의 질문값은 그 화면 고유 기능이므로 그대로 직접 연다.
    if (location && rest) { if (location.endsWith('admin=home') || rest.length > 1200) return null; location += `&aq=${encodeURIComponent(rest)}`; }
    if (location) return chromeDoor(location, request.method);
  }
  else if (dest === 'iframe' && !url.search && request.headers.get('sec-fetch-site') === 'same-origin') {
    const m = PATH.exec(url.pathname.toLowerCase());
    if (m?.[2] && m[1] !== 'ekodibiz/trade' && siteAdminChromeTarget(url.pathname)) location = `${url.pathname}?embed=my`;
  }
  if (!location) return null;
  return new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store', vary: 'Sec-Fetch-Dest', 'x-ekodi-route': 'site-admin-chrome-handoff', 'x-robots-tag': 'noindex, nofollow' } });
}
