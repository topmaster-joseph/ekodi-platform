// SITE-CHROME-UNIFY-002 (2026-12-31 소유자 지시: 마이페이지도 그 사이트 푸터와 동일하게)
// 사이트 자체 마이페이지(/{사이트}/my)의 푸터에도 공개 화면과 같은 방문 통계 줄을 보인다.
//  - 공개 집계를 읽어 보여 주기만 한다. 개인 화면이므로 방문 기록(beacon)은 넣지 않는다.
//  - footer-traffic-guarantee.js 를 고치지 않고 따로 둔 이유: 그 파일은 결제 창구 등 12개 서비스가 함께 쓰므로 이 기능 때문에 다시 배포되지 않게 한다.
import { FOOTER_TRAFFIC_FOOTER_SRC, extendFooterTrafficCsp } from './footer-traffic-guarantee.js';

const EXCLUDED = new Set(['admin', 'auth', 'api', 'my', 'shell', 'workspace-api', 'checkin', 'finance', 'verify', 'control']);
const FOOTER_SCRIPT = /\/shell\/(?:user-ui-footer|shell)\.js(?:[?#]|$)/;

export function isSiteOwnMyPagePath(pathname) {
  const match = /^\/([a-z0-9][a-z0-9-]*)\/(?:my|mypage)\/?$/i.exec(String(pathname || ''));
  return Boolean(match) && !EXCLUDED.has(match[1].toLowerCase());
}
export function siteMyFooterStats(response, request) {
  const url = new URL(request.url);
  if (request.method !== 'GET' || response.status !== 200 || url.origin !== 'https://ekodi.kr' || !isSiteOwnMyPagePath(url.pathname)) return response;
  if (!/^text\/html(?:;|$)/i.test(response.headers.get('content-type') || '') || typeof HTMLRewriter === 'undefined') return response;
  const headers = new Headers(response.headers), csp = headers.get('content-security-policy');
  const nonce = /'nonce-([^']+)'/.exec(csp || '')?.[1] || '';
  if (csp) headers.set('content-security-policy', extendFooterTrafficCsp(csp, { sameOrigin: true }));
  let present = false, added = false;
  return new HTMLRewriter()
    .on('html', { element(el) { if (!el.getAttribute('data-ekodi-shell-surface') && !el.getAttribute('data-ekodi-user-surface')) el.setAttribute('data-ekodi-shell-surface', 'public'); } })
    .on('script[src]', { element(el) { if (FOOTER_SCRIPT.test(el.getAttribute('src') || '')) present = true; } })
    .on('body', { element(el) { el.onEndTag((end) => {
      if (present || added) return;
      added = true;
      end.before(`<script src="${FOOTER_TRAFFIC_FOOTER_SRC}" defer${nonce ? ` nonce="${nonce}"` : ''}></script>`, { html: true });
    }); } })
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}
export function withSiteMyFooterStats(worker) {
  return Object.assign(Object.create(Object.getPrototypeOf(worker)), worker, { async fetch(request, env, ctx) {
    const response = await worker.fetch(request, env, ctx);
    try { return siteMyFooterStats(response, request); } catch (error) { console.error('my page footer stats skipped', error); return response; }
  } });
}
