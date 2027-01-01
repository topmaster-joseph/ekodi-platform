// EKODI-LINK-PREVIEW-001: every public HTML page leaving the Shared Site carries link-preview
// (Open Graph / Twitter card) tags, so a link shared in KakaoTalk, Facebook, X or search results
// shows a title, description and image.
//
// The 2026-12-13 sweep of 81 public sites found 68 pages without og:title and/or og:image
// (the home page included). Pages keep every tag they already declare; only missing ones are
// added, built from the page's own <title>, meta description and canonical link, with the
// image of the site the page belongs to when a page has none (EKODI-LINK-PREVIEW-002,
// link-preview-sites.js) or, for a new space, a card drawn when its page is public
// (EKODI-LINK-PREVIEW-004, link-preview-card.js); only the platform home and shared pages use the EKODI card.
import { isFooterTrafficPublicPath } from './footer-traffic-guarantee.js';
import { isLinkPreviewSiteHome, linkPreviewAutoImageForUrl, linkPreviewSiteForUrl, linkPreviewSiteImage, mayShareNoindex } from './link-preview-sites.js';

export const LINK_PREVIEW_VERSION = 'EKODI-LINK-PREVIEW-001';
export const LINK_PREVIEW_HEADER = 'x-ekodi-link-preview';
export const LINK_PREVIEW_ORIGIN = 'https://ekodi.kr';
export const LINK_PREVIEW_DEFAULT_IMAGE = 'https://ekodi.kr/shell/assets/og/ekodi-default.png';
export const LINK_PREVIEW_SITE_NAME = 'EKODI';

const ATTR_ESCAPES = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' };
function attr(value, max = 300) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max).replace(/[&"<>]/g, c => ATTR_ESCAPES[c]);
}
function decodeEntities(value) {
  return String(value || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function isNoindexResponse(response) {
  return /\bnoindex\b/i.test(String(response.headers.get('x-robots-tag') || ''));
}

// KakaoTalk and Facebook do not render SVG previews, and an inner worker may still carry the platform
// default: both are replaced by the site's own image. Any other declared image belongs to the page.
export function replacementPreviewImage(declared, pageUrl) {
  const site = linkPreviewSiteForUrl(pageUrl);
  const own = site ? linkPreviewSiteImage(site) : linkPreviewAutoImageForUrl(pageUrl);
  if (!own) return '';
  const value = String(declared || '').trim();
  return value === LINK_PREVIEW_DEFAULT_IMAGE || /\.svg(?:[?#]|$)/i.test(value) ? own : '';
}

export function shouldGuaranteeLinkPreview(response, request) {
  if (!response || !request) return false;
  if (String(request.method || 'GET').toUpperCase() !== 'GET') return false;
  if (response.status !== 200) return false;
  if (!String(response.headers.get('content-type') || '').toLowerCase().includes('text/html')) return false;
  if (response.headers.has(LINK_PREVIEW_HEADER)) return false;
  const route = String(response.headers.get('x-ekodi-route') || '').toLowerCase();
  const canonical = String(response.headers.get('x-ekodi-canonical-surface') || '').toLowerCase();
  if (route === 'control-surface' || canonical === 'control' || canonical === 'admin') return false;
  let url;
  try { url = new URL(request.url); } catch { return false; }
  if (isNoindexResponse(response) && !(url.hostname === 'ekodi.kr' && mayShareNoindex(url.pathname))) return false;
  // A registered home such as /work is shared even though its inner pages are not public surfaces.
  return isFooterTrafficPublicPath(url.pathname) || (url.hostname === 'ekodi.kr' && isLinkPreviewSiteHome(url.pathname));
}

// Builds the tags to add, given what the page already declares.
export function linkPreviewTags(found, pageUrl) {
  const site = linkPreviewSiteForUrl(pageUrl);
  const has = found.properties;
  const title = decodeEntities(found.title).replace(/\s+/g, ' ').trim();
  const description = decodeEntities(found.description).replace(/\s+/g, ' ').trim();
  let url = '';
  try { url = new URL(found.canonical || pageUrl, LINK_PREVIEW_ORIGIN).toString(); } catch { url = ''; }
  if (url) { const u = new URL(url); u.search = ''; u.hash = ''; url = u.toString(); }
  const tags = [];
  const meta = (key, name, value, max) => {
    if (has.has(name) || !value) return;
    tags.push(`<meta ${key}="${name}" content="${attr(value, max)}">`);
  };
  meta('property', 'og:type', 'website');
  meta('property', 'og:site_name', site?.name || LINK_PREVIEW_SITE_NAME);
  meta('property', 'og:title', title, 120);
  meta('property', 'og:description', description, 300);
  meta('property', 'og:url', url, 500);
  meta('property', 'og:image', site ? linkPreviewSiteImage(site) : linkPreviewAutoImageForUrl(pageUrl) || LINK_PREVIEW_DEFAULT_IMAGE, 500);
  if (!has.has('og:image')) {
    meta('property', 'og:image:width', '1200');
    meta('property', 'og:image:height', '630');
    if (site) meta('property', 'og:image:alt', site.name, 120);
  }
  meta('property', 'og:locale', 'ko_KR');
  meta('name', 'twitter:card', 'summary_large_image');
  // A page without a canonical link gets one for its own clean URL (query and hash dropped), so search
  // engines do not index ?utm=... variants separately. A declared canonical is never replaced.
  if (!found.canonical && !found.noindex && url) tags.push(`<link rel="canonical" href="${attr(url, 500)}">`);
  return tags.join('');
}

export function ensureLinkPreview(response, request) {
  if (!shouldGuaranteeLinkPreview(response, request)) return response;
  const headers = new Headers(response.headers);
  headers.set(LINK_PREVIEW_HEADER, LINK_PREVIEW_VERSION);
  if (typeof HTMLRewriter === 'undefined') {
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  }
  const found = { properties: new Set(), title: '', description: '', canonical: '', noindex: isNoindexResponse(response), appended: false };
  const record = element => {
    const key = String(element.getAttribute('property') || element.getAttribute('name') || '').trim().toLowerCase();
    if (!key) return;
    if (key.startsWith('og:') || key.startsWith('twitter:')) found.properties.add(key);
    if (key === 'og:image' || key === 'twitter:image') {
      const image = replacementPreviewImage(element.getAttribute('content'), request.url);
      if (image) element.setAttribute('content', image);
    }
    if (key === 'description' && !found.description) found.description = element.getAttribute('content') || '';
  };
  return new HTMLRewriter()
    .on('head title', { text(chunk) { if (found.title.length < 400) found.title += chunk.text; } })
    .on('head meta', { element: record })
    .on('head link[rel="canonical"]', { element(element) { if (!found.canonical) found.canonical = element.getAttribute('href') || ''; } })
    .on('head', { element(element) {
      element.onEndTag(end => {
        if (found.appended) return;
        found.appended = true;
        const tags = linkPreviewTags(found, request.url);
        if (tags) end.before(tags, { html: true });
      });
    } })
    .transform(new Response(response.body, { status: response.status, statusText: response.statusText, headers }));
}

// Outermost wrapper (like withFooterTraffic): routes that answer before the router's finalize step
// (church, funding, messenger, ministry news, delivery, pyeonggongmok, ...) get the same guarantee.
// ensureLinkPreview is idempotent through its response header.
export function withLinkPreview(worker) {
  if (!worker || typeof worker.fetch !== 'function') return worker;
  if (worker.__ekodiLinkPreview) return worker;
  const wrapped = Object.assign(Object.create(Object.getPrototypeOf(worker)), worker);
  wrapped.fetch = async function fetchWithLinkPreview(request, env, ctx) {
    const response = await worker.fetch.call(worker, request, env, ctx);
    try { return ensureLinkPreview(response, request); } catch (error) { console.error('link preview guarantee skipped', error); return response; }
  };
  Object.defineProperty(wrapped, '__ekodiLinkPreview', { value: true });
  return wrapped;
}
