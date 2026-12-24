// SITE-MY-DEDICATED-MENU-001 (2026-12-12): 사이트 마이페이지에 「내 전용메뉴」 스크립트를 한 번 붙인다.
// 사이트가 어느 저장소·어느 워커에서 오든 공유 사이트 입구를 지나가므로 여기 한 곳에서 보장한다(소식지 연결과 같은 방식).
// 붙는 곳: /{사이트}/my, /{사이트}/mypage (등록된 사이트만), 통합 마이페이지 /my/?site=… — 관리자·인증·API 화면에는 붙이지 않는다.
import { siteMemberSubjectForPath, siteMemberSubject, siteHasMyPage } from './site-member-menu.js';

const SCRIPT_SRC = '/shell/site-member-menu.js';
// SITE-MYPAGE-TABS-001 (2026-12-19): 모든 사이트 마이페이지에 구분 탭 스크립트를 붙인다.
const MYPAGE_SRC = '/shell/site-mypage.js';
const MYPAGE_RESERVED = new Set(['my', 'auth', 'admin', 'api', 'shell', 'workspace-api', 'privacy', 'terms', 'checkin']);
// /{사이트}/my, /{사이트}/mypage, 또는 사이트 주소 + ?view=my (관리자·인증·API·통합 화면 제외).
export function siteMyPageTabsForUrl(href) {
  let url; try { url = new URL(href); } catch { return false; }
  if (url.hostname !== 'ekodi.kr') return false;
  const parts = url.pathname.split('/').filter(Boolean).map((p) => p.toLowerCase());
  if (!parts.length || MYPAGE_RESERVED.has(parts[0]) || !/^[a-z0-9][a-z0-9-]{0,60}$/.test(parts[0])) return false;
  if (parts.includes('admin')) return false;
  // SITE-MYPAGE-PERSONAL-001: 허브·통합·모듈·전문기능 사이트에는 사이트 마이페이지 탭을 붙이지 않는다.
  if (!siteHasMyPage(parts[0])) {
    // A management deep link does not enable a general member page on a module.
    return url.searchParams.get('tab') === 'site' && ((parts.length === 1 && url.searchParams.get('view') === 'my') ||
      (parts.length === 2 && ['gongbang', 'invest'].includes(parts[0]) && parts[1] === 'my'));
  }
  if (parts.length === 2 && (parts[1] === 'my' || parts[1] === 'mypage')) return true;
  return url.searchParams.get('view') === 'my';
}

export function siteMemberMenuPageForUrl(href) {
  let url; try { url = new URL(href); } catch { return false; }
  if (url.hostname !== 'ekodi.kr') return false;
  const parts = url.pathname.split('/').filter(Boolean).map((p) => p.toLowerCase());
  if (parts.length === 1 && parts[0] === 'my') return Boolean(siteMemberSubject(url.searchParams.get('site')));
  return parts.length === 2 && (parts[1] === 'my' || parts[1] === 'mypage') && Boolean(siteMemberSubjectForPath(url.pathname));
}

function allowScriptInCsp(csp, src = SCRIPT_SRC) {
  if (!csp) return csp;
  return csp.split(';').map((part) => {
    const d = part.trim(); const name = d.split(/\s+/)[0]?.toLowerCase();
    if (name !== 'script-src' && name !== 'script-src-elem') return part;
    // 토큰 단위로 본다: 'self'·* ·출처 전체(https://ekodi.kr[/])·이미 넣은 그 스크립트면 그대로 둔다.
    const tokens = d.split(/\s+/).slice(1);
    if (tokens.some((t) => t === "'self'" || t === '*' || t === "'strict-dynamic'" || t === 'https://ekodi.kr' || t === 'https://ekodi.kr/' || t === `https://ekodi.kr${src}`)) return part;
    return ` ${d} https://ekodi.kr${src}`;
  }).join(';');
}

class ScriptAppender {
  constructor({ member = true, tabs = false } = {}) { this.member = member; this.tabs = tabs; }
  element(element) {
    if (this.member) element.append(`<script src="${SCRIPT_SRC}" defer data-ekodi-site-member-menu-script="v1"></script>`, { html: true });
    if (this.tabs) element.append(`<script src="${MYPAGE_SRC}" defer data-ekodi-site-mypage-script="v1"></script>`, { html: true });
  }
}

export function ensureSiteMemberMenu(response, request) {
  if (!response || typeof HTMLRewriter !== 'function') return response;
  if (request?.method !== 'GET' || response.status !== 200) return response;
  const member = siteMemberMenuPageForUrl(request.url);
  const tabs = siteMyPageTabsForUrl(request.url);
  if (!member && !tabs) return response;
  if (!String(response.headers.get('content-type') || '').toLowerCase().includes('text/html')) return response;
  if (response.headers.get('x-ekodi-site-member-menu') === 'v1') return response;
  const headers = new Headers(response.headers);
  headers.set('x-ekodi-site-member-menu', 'v1');
  for (const key of ['content-security-policy', 'content-security-policy-report-only']) {
    const csp = headers.get(key); if (csp) headers.set(key, allowScriptInCsp(allowScriptInCsp(csp), MYPAGE_SRC));
  }
  return new HTMLRewriter().on('body', new ScriptAppender({ member, tabs }))
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}

export function withSiteMemberMenu(worker) {
  if (!worker || typeof worker.fetch !== 'function' || worker.__ekodiSiteMemberMenu) return worker;
  const wrapped = Object.assign(Object.create(Object.getPrototypeOf(worker)), worker);
  wrapped.fetch = async function fetchWithSiteMemberMenu(request, env, ctx) {
    const response = await worker.fetch.call(worker, request, env, ctx);
    try { return ensureSiteMemberMenu(response, request); } catch (error) { console.error('site member menu skipped', error); return response; }
  };
  Object.defineProperty(wrapped, '__ekodiSiteMemberMenu', { value: true });
  return wrapped;
}
export { allowScriptInCsp };
