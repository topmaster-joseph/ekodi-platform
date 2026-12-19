// 에코디 소식지 모듈 연결 보장 (EKODI-NEWSLETTER-MODULE-001, 2026-12-12)
// 소식지 등록부(ekodi-newsletter-module.js)에 있는 사이트의 HTML 페이지에 연결 스크립트(/sosik/embed.js)를 한 번 붙인다.
// 그 스크립트가 사이트 머리글에 '소식지', 마이페이지에 '내 소식지 설정', 관리자 화면에 '소식지 관리' 링크를 단다.
// 사이트가 어느 저장소·어느 워커에서 오든 공유 사이트 입구를 지나가므로 여기 한 곳에서 보장한다.
import { NEWSLETTER_SITES } from './ekodi-newsletter-module.js';

const EMBED_SRC = '/sosik/embed.js';
const TENANTS = new Set(Object.values(NEWSLETTER_SITES).filter(s => s.publicLink !== false).map(s => s.tenant).filter(Boolean));

export function newsletterTenantForPath(pathname) {
  const seg = String(pathname || '').split('/')[1]?.toLowerCase() || '';
  return TENANTS.has(seg) ? seg : '';
}

function allowEmbedInCsp(csp) {
  if (!csp) return csp;
  return csp.split(';').map(part => {
    const d = part.trim(); const name = d.split(/\s+/)[0]?.toLowerCase();
    if (name !== 'script-src' && name !== 'script-src-elem') return part;
    if (/'self'|https:\/\/ekodi\.kr(\/|\s|$)|\s\*(\s|$)/.test(d) || /'strict-dynamic'/.test(d)) return part;
    return ` ${d} https://ekodi.kr${EMBED_SRC}`;
  }).join(';');
}

class EmbedAppender { element(element) { element.append(`<script src="${EMBED_SRC}" defer data-ekodi-newsletter-embed="v1"></script>`, { html: true }); } }

export function ensureNewsletterLink(response, request) {
  if (!response || typeof HTMLRewriter !== 'function') return response;
  if (request?.method !== 'GET' || response.status !== 200) return response;
  const url = new URL(request.url);
  if (url.hostname !== 'ekodi.kr' || !newsletterTenantForPath(url.pathname)) return response;
  if (!String(response.headers.get('content-type') || '').toLowerCase().includes('text/html')) return response;
  if (response.headers.get('x-ekodi-newsletter-embed') === 'v1') return response;
  const headers = new Headers(response.headers);
  headers.set('x-ekodi-newsletter-embed', 'v1');
  for (const key of ['content-security-policy', 'content-security-policy-report-only']) {
    const csp = headers.get(key); if (csp) headers.set(key, allowEmbedInCsp(csp));
  }
  return new HTMLRewriter().on('body', new EmbedAppender())
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}

export function withNewsletterLink(worker) {
  if (!worker || typeof worker.fetch !== 'function' || worker.__ekodiNewsletterLink) return worker;
  const wrapped = Object.assign(Object.create(Object.getPrototypeOf(worker)), worker);
  wrapped.fetch = async function fetchWithNewsletterLink(request, env, ctx) {
    const response = await worker.fetch.call(worker, request, env, ctx);
    try { return ensureNewsletterLink(response, request); } catch (error) { console.error('newsletter link skipped', error); return response; }
  };
  Object.defineProperty(wrapped, '__ekodiNewsletterLink', { value: true });
  return wrapped;
}
export { allowEmbedInCsp };
