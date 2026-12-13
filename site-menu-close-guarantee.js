// SITE-MENU-UX-001 (2026-12-13 소유자 지시): 모든 사이트의 메뉴 버튼을 줄 3개로, 메뉴 밖을 누르면 메뉴가 닫히게.
// 사이트가 어느 저장소·워커에서 오든 공유 사이트 입구를 지나가므로 여기 한 곳에서 공통 스크립트를 한 번 붙인다.
// API·인증 콜백·문서 파일 같은 HTML이 아닌 응답에는 붙이지 않는다.
const SCRIPT_SRC = '/shell/site-menu-close.js';
const MARK_HEADER = 'x-ekodi-site-menu-close';
const VERSION = 'v1';
const SKIP_PREFIXES = ['/api/', '/workspace-api/', '/auth/callback', '/shell/'];

export function siteMenuClosePageForUrl(href) {
  let url; try { url = new URL(href); } catch { return false; }
  const host = url.hostname.toLowerCase();
  if (host !== 'ekodi.kr' && !host.endsWith('.ekodi.kr')) return false;
  const path = url.pathname.toLowerCase();
  return !SKIP_PREFIXES.some((prefix) => path.startsWith(prefix));
}

export function allowMenuScriptInCsp(csp, host = 'ekodi.kr') {
  const selfIsEkodi = String(host || '').toLowerCase() === 'ekodi.kr';
  if (!csp) return csp;
  return csp.split(';').map((part) => {
    const d = part.trim(); const name = d.split(/\s+/)[0]?.toLowerCase();
    if (name !== 'script-src' && name !== 'script-src-elem') return part;
    if ((selfIsEkodi && /'self'/.test(d)) || /https:\/\/ekodi\.kr(\/|\s|$)|\s\*(\s|$)/.test(d) || /'strict-dynamic'/.test(d)) return part;
    return ` ${d} https://ekodi.kr${SCRIPT_SRC}`;
  }).join(';');
}

class ScriptAppender { element(element) { element.append(`<script src="https://ekodi.kr${SCRIPT_SRC}" defer data-ekodi-site-menu-close="${VERSION}"></script>`, { html: true }); } }

export function ensureSiteMenuClose(response, request) {
  if (!response || typeof HTMLRewriter !== 'function') return response;
  if (request?.method !== 'GET' || response.status !== 200) return response;
  if (!siteMenuClosePageForUrl(request.url)) return response;
  if (!String(response.headers.get('content-type') || '').toLowerCase().includes('text/html')) return response;
  if (response.headers.get(MARK_HEADER) === VERSION) return response;
  const headers = new Headers(response.headers);
  headers.set(MARK_HEADER, VERSION);
  for (const key of ['content-security-policy', 'content-security-policy-report-only']) {
    const csp = headers.get(key); if (csp) headers.set(key, allowMenuScriptInCsp(csp, new URL(request.url).hostname));
  }
  return new HTMLRewriter().on('body', new ScriptAppender())
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}

export function withSiteMenuClose(worker) {
  if (!worker || typeof worker.fetch !== 'function' || worker.__ekodiSiteMenuClose) return worker;
  const wrapped = Object.assign(Object.create(Object.getPrototypeOf(worker)), worker);
  wrapped.fetch = async function fetchWithSiteMenuClose(request, env, ctx) {
    const response = await worker.fetch.call(worker, request, env, ctx);
    try { return ensureSiteMenuClose(response, request); } catch (error) { console.error('site menu close skipped', error); return response; }
  };
  Object.defineProperty(wrapped, '__ekodiSiteMenuClose', { value: true });
  return wrapped;
}
