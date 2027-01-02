import {chapelPage} from './chapel-261224-page.js';
import {christmasWorshipPage} from './christmas-261225-page.js';
import { cgmaAdminHandoff } from './cgma-my-route.js';
import { injectEkodiShell } from './ekodi-shell-injector.js';
import { canonicalTrackingQueryRedirect } from './canonical-query-policy.js';
import { isWorkspaceAdminPath, workspaceAdminPage, workspaceAdminCss, workspaceAdminScript } from './workspace-admin-page.js';
import { businessCenterCss, businessCenterScript } from './ekodibiz-business-center.js';
import { legacyAdminAliasTarget } from './admin-address-policy.js';
import { isMissionPrepPath, missionPrepRedirect, missionPrepRoom } from './mission-prep-room.js';
import { isSitePraisePath, sitePraisePage } from './site-praise-page.js';
import { churchPastorAdminPage, churchPastorAdminScript, churchWorshipEditorRedirect, isChurchPastorAdminPath } from './church-pastor-admin-page.js';
import { siteAdminBootstrapPage, siteAdminBootstrapScript } from './site-admin-bootstrap-page.js';
import { personAuthorityPage, personAuthorityScript } from './person-authority-page.js';
import { dorajiOfficeResponse, isDorajiOfficePath } from './ekodibiz-doraji-office.js';
import { dorajiOperatorResponse, isDorajiOperatorPath } from './ekodibiz-doraji-operator-ui.js';
import { dorajiLedgerApiResponse, isDorajiLedgerApiPath } from './ekodibiz-doraji-ledger-api.js';
import { businessOsCommonResponse, isBusinessOsCommonPath } from './business-os-public-api.js';
import { tenantAdminCommandHomeScript, tenantAdminCommandHomeCss } from './tenant-admin-command-home.js';
import { decorateDiscoveryResponse } from './discovery-layer.js';
import { realtimeTenantAdminFromPath, realtimeTenantFromPath } from './realtime-tenant-registry.js';
import { tenantLivePage } from './tenant-live-page.js';
import { tenantLiveAdminCss, tenantLiveAdminPage, tenantLiveAdminScript } from './tenant-live-admin-page.js';
import { isMallPicksPath, mallPicksResponse } from './mall-weekly-picks-page.js';
import { decorateMallProductResponse, isMallProductPath } from './mall-product-jsonld.js';
import { o2oHubPage } from './o2o-hub-page.js';
import { isEkodibizAgencyPath, proxyEkodibizAgency, legacyAgencyAdminRedirect } from './ekodibiz-agency-route.js';
import { isO2OIssuedLinkPath, o2oIssuedLinkResponse } from './o2o-issued-links.js';
import { isPublicAccountingNoticePath, isLedgerRosterPath, publicAccountingNoticePage, publicAccountingSiteFromPath } from './public-accounting-notice-page.js';
import { isGivingLedgerWorkspace, givingLedgerResponse, givingLedgerKeyFromPath } from './giving-ledger.js';
import { isCgmaAccountingMemberPath, cgmaAccountingMemberPage } from './cgma-accounting-member-page.js';

// Static Assets canonicalizes *.html URLs to extensionless paths.
// Always request canonical asset paths internally so edge redirects never escape the Worker.
const PUBLIC_HOST = 'ekodi.kr';
const PUBLIC_ALIAS_HOSTS = new Set(['www.ekodi.kr']);
const MALL_PREFIX = '/ekodimall';
const MALL_ROOT_ALIAS_PREFIX = '/ekodibiz/ekodimall';
const FORMER_MALL_PREFIX = '/ekodibiz/mall';
const LEGACY_MALL_PREFIX = '/mall';
const LEGACY_EKODIBIZ_PREFIX = '/org/ekodibiz';
const MALL_ORIGIN_HOST = 'ekodi-mall.pages.dev';
const MALL_PROXY_HEADER = 'x-ekodi-canonical-proxy';
const O2O_PUBLIC_ASSETS = new Set([
  '/o2o-hub-client.js',
  '/o2o-link-core.js',
  '/o2o-hub.css',
  '/o2o-qr-vendor.js'
]);
const PUBLIC_ASSETS = new Set([
  '/promotion.css',
  '/promotion.js',
  '/promotion-core.js',
  '/homepage-ambient.css',
  '/homepage-ambient.js',
  '/homepage-auth-state.js',
  '/points-active-client.js',
  '/points-presence.js',
  '/points-presence-boot.js',
  '/o2o-hub-client.js',
  '/o2o-link-core.js',
  '/o2o-hub.css',
  '/o2o-qr-vendor.js',
  '/ekodi-message-ui.js',
  '/tenant-live.css',
  '/tenant-live.js',
  '/tenant-meet.css',
  '/tenant-meet.js',
  '/public-accounting-notice.css',
  '/public-accounting-notice.js',
  '/giving-ledger-view.css',
  '/giving-ledger-view.js',
  '/sheet-ledger-admin-ui.js',
  '/ledger-evidence-ui.js',
  '/member-consent-ui.js','/member-consent-admin-ui.js',
  '/site-member-central.js',
  '/church-statistics-ui.js','/church-statistics-form.js',
  '/mall.css',
  '/mall.js',
  '/pizzamaru-mokpodae.css',
  '/pizzamaru-mokpodae.js',
]);
const PUBLIC_ADMIN_ALIASES = new Set(['/admin', '/admin/']);
const CONTROL_ASSETS = new Set(['/control.css','/control.js']);
const WORKSPACE_ADMIN_ASSET_ALIASES = new Map([
  ['/cgma/admin/assets/cgma-member-admin.js','/cgma-member-admin.js'],
  ['/cgma/admin/assets/cgma-member-admin.css','/cgma-member-admin.css'],
  ['/cgma/admin/assets/cgma-motor-festival-admin.js','/cgma-motor-festival-admin.js'],
  ['/cgma/admin/assets/cgma-motor-festival-admin.css','/cgma-motor-festival-admin.css'],
  ['/cgma/admin/assets/cgma-edoc-admin.js','/cgma-edoc-admin.js'],
  ['/cgma/admin/assets/cgma-edoc-admin.css','/cgma-edoc-admin.css'],
  ['/cgma/admin/assets/cgma-accounting-ui.js','/cgma-accounting-ui.js'],
  ['/cgma/admin/assets/cgma-accounting.css','/cgma-accounting.css'],
  ['/cgma/admin/assets/cgma-accounting-member.js','/cgma-accounting-member.js'],
]);

const ADMIN_HOSTS = new Set([
  'admin.ekodi.kr',
  'admin.biz.ekodi.kr',
  'admin.church.ekodi.kr',
  'admin.lab.ekodi.kr',
  'admin.trade.ekodi.kr',
]);
const ADMIN_STORAGE_PREFIX = '/api/control/storage/';
const ADMIN_PERSONAL_FINANCE_PATH = '/api/control/personal-finance';
const ADMIN_MARKETING_PUBLISHING_PREFIX = '/api/control/marketing-publishing';
const ADMIN_COMMON_SERVICE_AI_PREFIX = '/api/control/common-services/ai/';

const HUB_HOSTS = new Set([
  'mail.ekodi.kr',
  'mail.biz.ekodi.kr',
  'mail.church.ekodi.kr',
  'live.ekodi.kr',
  'live.biz.ekodi.kr',
  'live.church.ekodi.kr',
  'live.lab.ekodi.kr',
  'cloud.ekodi.kr',
]);

const TRADE_CANONICAL_HOST = 'trade.biz.ekodi.kr';
const TRADE_LEGACY_HOSTS = new Set(['trade.ekodi.kr']);

const ADMIN_ALIASES = new Set([
  '/',
  '/admin',
  '/admin/',
  '/index.html',
  '/community',
  '/community/',
  '/books',
  '/books/',
  '/work',
  '/work/',
]);
const RETIRED_ADMIN_PATHS = new Set([
  '/admin.html',
  '/control-center',
  '/control-center/',
  '/control-center.html',
  '/legacy',
  '/legacy/',
  '/legacy.html',
  '/control-center.js',
  '/control-center-features.js',
  '/control-center-ops.css',
  '/control-center.css',
  '/control-center-finance.css',
  '/compact-control-center.css',
  '/compact-control-center.js',
]);
const ADMIN_ASSETS = new Set([
  '/ekodi-message-ui.js',
  '/admin-shell.css',
  '/admin-finance.css',
  '/infra-cost-admin.js',
  '/search-visibility-admin.js',
  '/site-channel-boards-admin.js',
  '/channel-status-board-ui.js',
  '/channel-center-tabs-ui.js',
  '/points-admin.js',
  '/points-governance-admin.js',
  '/infra-cost-admin.css',
  '/admin-canonical-routes.js',
  '/admin-surface-labels.js',
  '/admin-central-handoff.js',
  '/admin-authenticated-shell.js',
  '/admin-control-home.js',
  '/admin-journal-inbox.js',
  '/admin-site-ai-inbox.js',
  '/admin-control-home.css',
  '/admin-release-convergence.js',
  '/admin-public-site-controls.js',
  '/admin-language-status.js',
  '/admin-demand-loader.js',
  '/admin-perf-diagnostics.js',
  '/admin-lazy-features.js',
  '/admin-menu-layout.js',
  '/admin-menu-registry.js',
  '/admin-governance-policy.js',
  '/domain-control-admin.js',
  '/admin-service-handoffs.js',
  '/admin-service-catalog.js',
  '/admin-sidebar.js',
  '/admin-menu-runtime.js',
  '/ekodibiz-admin-registry.js',
  '/admin-design-engine.js',
  '/admin-design-engine.css',
  '/homepage-admin.js',
  '/finance-monitor.js',
  '/tenant-finance-admin.js',
  '/admin-compact.css',
  '/admin-compact.js',
  '/ekodi-device-bootstrap.cmd',
  '/campus-actions.css',
  '/campus-actions.js',
  '/device-control-admin.css',
  '/device-control-admin.js',
  '/tapo-device-admin.css',
  '/tapo-device-admin.js',
  '/device-browser-diagnostics.css',
  '/device-browser-diagnostics.js',
  '/ai-ops-admin.css',
  '/ai-ops-admin.js',
  '/ai-operations-center-admin.js',
  '/common-services-admin.css',
  '/common-services-admin.js',
  '/confirmation-admin.css',
  '/confirmation-admin.js',
  '/capability-center-admin.css',
  '/capability-center-admin.js',
  '/capability-sample-runtime.js',
  '/capability-foundry.json',
  '/life-ai-admin.css',
  '/life-ai-admin.js',
  '/personal-finance-admin.css',
  '/personal-finance-admin.js',
  '/mission-control-admin.css',
  '/mission-control-admin.js',
  '/work-admin.css',
  '/work-admin.js',
  '/communication-admin.css',
  '/communication-admin.js',
  '/client-access.css',
  '/client-access.js',
  '/site-admin-roster.js',
  '/community-admin.css',
  '/community-admin.js',
  '/marketing-funnel-admin.css',
  '/marketing-funnel-admin.js',
  '/cgma-member-admin.css',
  '/cgma-member-admin.js',
  '/cgma-accounting-ui.js',
  '/cgma-accounting.css',
  '/cgma-accounting-member.js',
  '/insurance-admin.css',
  '/insurance-admin.js',
  '/insurance-network-admin.css',
  '/insurance-network-admin.js',
  '/insurance-advisor-admin.css',
  '/insurance-advisor-admin.js',
  '/insurance-practice-admin.css',
  '/insurance-practice-admin.js',
  '/insurance-obligations-admin.css',
  '/insurance-obligations-admin.js',
  '/marketing-ai-admin.css',
  '/marketing-ai-admin.js',
  '/growth-os-admin.js',
  '/growth-os-admin.css',
  '/google-admin-auth.css',
  '/google-admin-auth.js',
  '/domains-hub.css',
  '/domains-hub.js',
  '/social-admin.css',
  '/social-admin.js',
  '/release-control-admin.css',
  '/release-control-admin.js',
  '/church-reports-admin.css',
  '/church-reports-admin.js',
  '/church-sign.woff2',
  '/church-sign-font-LICENSE.txt',
  '/church-pdf.min.mjs',
  '/church-pdf.worker.min.mjs',
  '/church-pdf-LICENSE.txt',
  '/books-admin.css',
  '/books-admin.js',
  '/books-finance-admin.css',
  '/books-finance-admin.js',
  '/author-billing-admin.css',
  '/author-billing-admin.js',
  '/system-health-admin.css',
  '/system-health-admin.js',
  '/site-health-admin.css',
  '/site-health-admin.js',
  '/pos-agent-admin.css',
  '/pos-agent-admin.js',
  '/storage-admin.css',
  '/storage-admin.js',
]);

const PUBLIC_CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "img-src 'self' data:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

// OFFICE-HUB-001: static launcher has no account session, API or file-writing surface.
// Do not broaden PUBLIC_CSP or inject credentials into this no-JS-network hub.
const OFFICE_HUB_CSP = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data:",
  "connect-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

const LIVE_CSP = PUBLIC_CSP.replace("connect-src 'self'","connect-src 'self' https://renzehysxirjilvdxacv.supabase.co");
// Strictly scoped to the hosted age-verification page; other sites retain PUBLIC_CSP.
const AGE_VERIFY_CSP = [
  "default-src 'none'",
  "script-src 'self' https://cdn.portone.io",
  "style-src 'self'",
  "connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://*.portone.io",
  "frame-src https://*.portone.io https://*.inicis.com https://*.danal.co.kr",
  "img-src 'self' data: https:",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self' https://*.portone.io https://*.inicis.com https://*.danal.co.kr",
  "object-src 'none'",
  "upgrade-insecure-requests"
].join('; ');

const MALL_CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://js.tosspayments.com https://t1.daumcdn.net https://t1.kakaocdn.net",
  "connect-src 'self' https://ekodi.kr https://mall-api.ekodi.kr https://mall-api-staging.ekodi.kr https://renzehysxirjilvdxacv.supabase.co https://*.tosspayments.com https://*.toss.im",
  // EKODI-MALL-SITE-ADMIN-INLINE-001: 'self' = 몰 마이페이지 「사이트관리」가 같은 출처 관리 화면을 메뉴 아래에 연다(없으면 회색 오류 화면).
  "frame-src 'self' https://*.tosspayments.com https://*.toss.im https://postcode.map.daum.net https://postcode.map.kakao.com",
  "img-src 'self' data: blob: https:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://ekodibiz.kr https://*.tosspayments.com",
  "object-src 'none'",
].join('; ');

const MALL_MY_EMBED_CSP = MALL_CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'");
const MALL_ADMIN_EMBED_CSP = MALL_CSP.replace("frame-ancestors 'none'", 'frame-ancestors https://ekodi.kr');

const ADMIN_CSP = [
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "script-src 'self' https://accounts.google.com/gsi/client",
  "img-src 'self' data:",
  "connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://api.github.com https://accounts.google.com/gsi/",
  "frame-src https://accounts.google.com/gsi/ https://ekodi.kr",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const HUB_CSP = [
  "default-src 'none'",
  "style-src 'unsafe-inline'",
  "script-src 'unsafe-inline'",
  "img-src data:",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'none'",
  "object-src 'none'",
].join('; ');

function assetRequest(request, pathname) {
  const url = new URL(request.url);
  url.pathname = pathname;
  return new Request(url, request);
}

function applyBaseSecurityHeaders(headers) {
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), usb=()');
  headers.set('X-XSS-Protection', '0');
}

function ensureUtf8TextContentType(headers) {
  const type = String(headers.get('Content-Type') || '');
  if (!type || /;\s*charset=/i.test(type)) return;
  if (/^text\//i.test(type) || /^application\/(?:javascript|json|xml)(?:;|$)/i.test(type)) {
    headers.set('Content-Type', `${type}; charset=utf-8`);
  }
}
function withHostSecurity(response, csp, cacheControl, routeName = '') {
  const secured = new Response(response.body, response);
  applyBaseSecurityHeaders(secured.headers);
  ensureUtf8TextContentType(secured.headers);
  secured.headers.set('Content-Security-Policy', csp);
  secured.headers.set('Cache-Control', cacheControl);
  if (routeName.startsWith('admin-')) {
    secured.headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    secured.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  }
  if (routeName) secured.headers.set('X-EKODI-Route', routeName);
  return secured;
}

function isMallPath(pathname) {
  return pathname === MALL_PREFIX || pathname.startsWith(`${MALL_PREFIX}/`);
}

function isRootMallPath(pathname) {
  return pathname === MALL_ROOT_ALIAS_PREFIX || pathname.startsWith(`${MALL_ROOT_ALIAS_PREFIX}/`);
}

function isRootMallAdminPath(pathname) {
  return pathname === `${MALL_ROOT_ALIAS_PREFIX}/admin` || pathname.startsWith(`${MALL_ROOT_ALIAS_PREFIX}/admin/`);
}

function isMallVerificationOpsPath(pathname, prefix = MALL_PREFIX) {
  return pathname === `${prefix}/verification-ops`
    || pathname === `${prefix}/verification-ops/`
    || pathname === `${prefix}/assets/verification-ops`
    || pathname === `${prefix}/assets/verification-ops.html`
    // EKODI-MALL-ORDER-OPS-001: 운영자 주문·발주 관리 화면도 같은 비공개(no-store·noindex) 운영면으로 처리.
    || pathname === `${prefix}/order-ops`
    || pathname === `${prefix}/order-ops/`
    || pathname === `${prefix}/assets/order-ops`
    || pathname === `${prefix}/assets/order-ops.html`;
}

function isLegacyMallPath(pathname) {
  return pathname === LEGACY_MALL_PREFIX || pathname.startsWith(`${LEGACY_MALL_PREFIX}/`);
}

function isFormerMallPath(pathname) {
  return pathname === FORMER_MALL_PREFIX || pathname.startsWith(`${FORMER_MALL_PREFIX}/`);
}

function isLegacyEkodiBizPath(pathname) {
  return pathname === LEGACY_EKODIBIZ_PREFIX || pathname.startsWith(`${LEGACY_EKODIBIZ_PREFIX}/`);
}

function redirectLegacyEkodiBizPath(request) {
  const target = new URL(request.url);
  target.pathname = `/ekodibiz${target.pathname.slice(LEGACY_EKODIBIZ_PREFIX.length)}`;
  const response = new Response(null, { status: 308, headers: { Location: target.toString() } });
  applyBaseSecurityHeaders(response.headers);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-EKODI-Route', 'ekodibiz-legacy-canonical-redirect');
  return response;
}

function redirectLegacyAdminAliasPath(request) {
  const target = new URL(request.url);
  const canonical = legacyAdminAliasTarget(target.pathname);
  if (!canonical) return null;
  target.pathname = canonical;
  const response = new Response(null, { status: 308, headers: { Location: target.toString() } });
  applyBaseSecurityHeaders(response.headers);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-EKODI-Route', 'admin-canonical-handoff');
  return response;
}

function redirectLegacyMallPath(request) {
  const target = new URL(request.url);
  target.pathname = `${MALL_PREFIX}${target.pathname.slice(LEGACY_MALL_PREFIX.length)}`;
  const response = new Response(null, { status: 308, headers: { Location: target.toString() } });
  applyBaseSecurityHeaders(response.headers);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-EKODI-Route', 'mall-legacy-canonical-redirect');
  return response;
}

function redirectFormerMallPath(request) {
  const target = new URL(request.url);
  target.pathname = `${MALL_PREFIX}${target.pathname.slice(FORMER_MALL_PREFIX.length)}`;
  const response = new Response(null, { status: 308, headers: { Location: target.toString() } });
  applyBaseSecurityHeaders(response.headers);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-EKODI-Route', 'mall-former-canonical-redirect');
  return response;
}

function redirectNestedMallPath(request) {
  const incoming = new URL(request.url);
  const target = new URL(request.url);
  target.pathname = `${MALL_PREFIX}${target.pathname.slice(MALL_ROOT_ALIAS_PREFIX.length)}`;
  const response = new Response(null, { status: 308, headers: { Location: target.toString() } });
  applyBaseSecurityHeaders(response.headers);
  response.headers.set('Cache-Control', 'no-store');
  response.headers.set('X-EKODI-Route', isRootMallAdminPath(incoming.pathname) ? 'mall-root-admin-canonical-redirect' : 'mall-nested-canonical-redirect');
  return response;
}

function mallUpstreamPath(pathname, publicPrefix = MALL_PREFIX) {
  const suffix = pathname.slice(publicPrefix.length);
  return suffix || '/';
}

function rewriteMallHtmlDocument(html, pathname = MALL_PREFIX, publicPrefix = MALL_PREFIX) {
  let rewritten = String(html || '');
  if (publicPrefix !== MALL_PREFIX) rewritten = rewritten.split(MALL_PREFIX).join(publicPrefix);
  const prefixGuard = publicPrefix === MALL_ROOT_ALIAS_PREFIX ? 'ekodibiz\\/ekodimall' : 'ekodimall';
  const rootAssetPattern = new RegExp(`\\b(href|src|action)=("|')\\/(?!\\/|${prefixGuard}(?:\\/|["']))([^"']*)\\2`, 'gi');
  rewritten = rewritten.replace(
    rootAssetPattern,
    (_, attribute, quote, suffix) => `${attribute}=${quote}${publicPrefix}/${suffix}${quote}`,
  );
  const canonical = `https://${PUBLIC_HOST}${pathname || publicPrefix}`;
  const canonicalTag = `<link rel="canonical" href="${canonical}">`;
  const canonicalPattern = /<link\b[^>]*\brel=(['"])canonical\1[^>]*>/i;
  rewritten = canonicalPattern.test(rewritten)
    ? rewritten.replace(canonicalPattern, canonicalTag)
    : rewritten.replace('</head>', `${canonicalTag}\n</head>`);
  return rewritten;
}
// Only the known, identity-free storefront assets receive a brief browser TTL.
// All catalog JSON, commerce, checkout, member, operator, admin and API paths
// retain existing revalidation or no-store behavior.
const MALL_PUBLIC_STARTUP_ASSETS = new Set([
  'styles.css', 'platform.css', 'market-dna.css', 'context-curator.css', 'home-refresh.css',
  'local-commerce.js', 'app.js', 'marketplace-live.js', 'bookstore-live.js',
  'category-visibility.js', 'context-curator.js', 'commerce.js', 'home-refresh.js',
]);
function mallPublicStartupAssetCacheControl(request, upstreamResponse, pathname, publicPrefix = MALL_PREFIX) {
  if (request.method !== 'GET' || upstreamResponse.status !== 200) return null;
  // Do not mark any response that involves an authenticated browser request
  // or a personalized upstream response as public-cacheable.
  if (request.headers.has('authorization') || request.headers.has('cookie')
      || upstreamResponse.headers.has('set-cookie')) return null;
  const assetPrefix = `${publicPrefix}/assets/`;
  if (!pathname.startsWith(assetPrefix)) return null;
  const filename = pathname.slice(assetPrefix.length);
  if (!MALL_PUBLIC_STARTUP_ASSETS.has(filename)) return null;
  const upstreamCache = String(upstreamResponse.headers.get('cache-control') || '').toLowerCase();
  if (/\b(?:private|no-store)\b/.test(upstreamCache)) return null;
  const type = String(upstreamResponse.headers.get('content-type') || '').toLowerCase();
  if (filename.endsWith('.css') && !type.includes('text/css')) return null;
  if (filename.endsWith('.js') && !/(?:javascript|ecmascript)/.test(type)) return null;
  return 'public, max-age=60, stale-while-revalidate=30';
}
async function proxyMallService(request, publicPrefix = MALL_PREFIX) {
  const incoming = new URL(request.url);
  const upstream = new URL(request.url);
  upstream.protocol = 'https:';
  upstream.hostname = MALL_ORIGIN_HOST;
  upstream.port = '';
  upstream.pathname = mallUpstreamPath(incoming.pathname, publicPrefix);

  const upstreamRequest = new Request(upstream.toString(), request);
  upstreamRequest.headers.set(MALL_PROXY_HEADER, 'apex-mall-v1');
  const upstreamResponse = await fetch(upstreamRequest, { redirect: 'manual' });
  const headers = new Headers(upstreamResponse.headers);
  const location = headers.get('location');
  if (location) {
    try {
      const redirect = new URL(location, upstream);
      if (redirect.hostname === MALL_ORIGIN_HOST) {
        redirect.protocol = 'https:';
        redirect.hostname = PUBLIC_HOST;
        redirect.pathname = redirect.pathname === '/' ? publicPrefix : `${publicPrefix}${redirect.pathname}`;
        headers.set('location', redirect.toString());
      }
    } catch {}
  }
  let responseBody = upstreamResponse.body;
  if ((headers.get('content-type') || '').toLowerCase().includes('text/html')) {
    responseBody = rewriteMallHtmlDocument(await upstreamResponse.text(), incoming.pathname, publicPrefix);
    headers.delete('content-length');
    headers.delete('content-encoding');
    headers.delete('etag');
  }
  headers.set('x-ekodi-edge', 'mall-path-gateway');
  headers.set('x-ekodi-service', 'mall');
  const adminSurface = incoming.pathname === `${publicPrefix}/admin` || incoming.pathname.startsWith(`${publicPrefix}/admin/`);
  const apiSurface = incoming.pathname === `${publicPrefix}/api` || incoming.pathname.startsWith(`${publicPrefix}/api/`);
  const verificationOpsSurface = isMallVerificationOpsPath(incoming.pathname, publicPrefix);
  const adminEmbed = incoming.searchParams.get('embed') === 'admin';
  // 주문·발주 관리만, 같은 출처 사이트관리 프레임(?embed=my)에서 본문만 연다. 다른 운영 화면은 계속 프레임 금지.
  const orderOpsEmbed = incoming.searchParams.get('embed') === 'my' && /^\/order-ops\/?$/.test(incoming.pathname.slice(publicPrefix.length));
  const cacheControl = adminSurface || apiSurface || verificationOpsSurface || adminEmbed ? 'no-store'
    : (mallPublicStartupAssetCacheControl(request, upstreamResponse, incoming.pathname, publicPrefix)
       || 'public, max-age=0, must-revalidate');
  const route = adminSurface ? 'admin-mall-proxy' : apiSurface ? 'mall-api-proxy' : verificationOpsSurface ? 'mall-verification-ops' : 'public-ekodi-mall';
  const mallCsp = adminEmbed ? MALL_ADMIN_EMBED_CSP : orderOpsEmbed ? MALL_MY_EMBED_CSP : MALL_CSP;
  const response = withHostSecurity(new Response(responseBody, { status: upstreamResponse.status, statusText: upstreamResponse.statusText, headers }), mallCsp, cacheControl, route);
  if (adminSurface || apiSurface || verificationOpsSurface || adminEmbed) response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
  if (adminEmbed) response.headers.delete('X-Frame-Options');
  if (orderOpsEmbed) {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN');
    return response;
  }
  const shelled = injectEkodiShell(response, 'mall', adminSurface ? 'admin' : 'public');
  if (adminSurface || apiSurface || verificationOpsSurface || adminEmbed) return shelled;
  return decorateDiscoveryResponse(shelled, incoming.pathname);
}

function retiredAdminResponse() {
  return withHostSecurity(new Response('Not Found', { status: 404 }), ADMIN_CSP, 'no-store', 'admin-retired');
}

function adminAssetCacheControl(url) {
  return url.searchParams.has('v')
    ? 'public, max-age=31536000, immutable'
    : 'no-store';
}

function redirectToPublicCanonical(url) {
  const next = new URL(url);
  next.protocol = 'https:';
  next.hostname = PUBLIC_HOST;
  const response = Response.redirect(next.toString(), 308);
  const secured = new Response(response.body, response);
  applyBaseSecurityHeaders(secured.headers);
  return secured;
}

function redirectToTradeCanonical(url) {
  const next = new URL(url);
  next.protocol = 'https:';
  next.hostname = TRADE_CANONICAL_HOST;
  const response = Response.redirect(next.toString(), 308);
  const secured = new Response(response.body, response);
  applyBaseSecurityHeaders(secured.headers);
  return secured;
}

function safeAdminReturnPath(value) {
  const candidate = String(value || '/');
  return ADMIN_ALIASES.has(candidate) ? candidate : '/';
}

function adminAuthRedirect(returnPath) {
  const safePath = safeAdminReturnPath(returnPath);
  const target = new URL('https://ekodi.kr/auth/');
  target.searchParams.set('site', 'admin');
  target.searchParams.set('direct', '1');
  target.searchParams.set('return_to', safePath === '/' ? 'https://ekodi.kr/admin/' : `https://ekodi.kr/admin${safePath}`);
  const response = new Response(null, {
    status: 302,
    headers: {
      'Location': target.toString(),
      'Cache-Control': 'no-store',
      'X-EKODI-Route': 'admin-auth-start',
    },
  });
  applyBaseSecurityHeaders(response.headers);
  return response;
}

function adminApexAuthUrl() {
  const target = new URL('https://ekodi.kr/auth/');
  target.searchParams.set('site', 'admin');
  target.searchParams.set('direct', '1');
  target.searchParams.set('return_to', 'https://ekodi.kr/admin');
  return target.toString();
}

function rewriteAdminApexLogin(response) {
  const loginUrl = adminApexAuthUrl();
  return new HTMLRewriter()
    .on('#centralAdminLogin', {
      element(element) {
        element.setAttribute('href', loginUrl);
      },
    })
    .transform(response);
}

async function proxyPublicAi(request, env) {
  if (!env.AI?.fetch) return new Response('AI service unavailable',{status:503,headers:{'cache-control':'no-store'}});
  const sourceUrl=new URL(request.url);
  const target=new URL(request.url);
  target.pathname=sourceUrl.pathname.replace(/^\/ai(?=\/|$)/,'')||'/';
  const headers=new Headers(request.headers);
  headers.set('x-ekodi-public-ai','commons-v1');
  const body=['GET','HEAD'].includes(request.method)?undefined:await request.arrayBuffer();
  const upstream=await env.AI.fetch(new Request(target.toString(),{method:request.method,headers,body,redirect:'manual'}));
  const response=new Response(upstream.body,upstream);
  response.headers.set('X-EKODI-AI-Entry','commons-v1');
  response.headers.set('X-EKODI-Canonical-Surface','ai');
  response.headers.set('X-EKODI-Canonical-Path','/ai');
  return response;
}

async function proxyAdminStorage(request, env) {
  if (!env.STORAGE?.fetch) {
    return withHostSecurity(new Response(JSON.stringify({error:'Storage service binding unavailable',code:'STORAGE_BINDING_UNAVAILABLE'}), {
      status:503,
      headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
    }), ADMIN_CSP, 'no-store', 'admin-storage-proxy');
  }
  const upstream = await env.STORAGE.fetch(request);
  const response = new Response(upstream.body, upstream);
  response.headers.set('X-EKODI-Storage-Proxy', 'service-binding-v1');
  return withHostSecurity(response, ADMIN_CSP, 'no-store', 'admin-storage-proxy');
}

async function proxyAdminPersonalFinance(request, env) {
  if (!env.PERSONAL_FINANCE?.fetch) {
    return withHostSecurity(new Response(JSON.stringify({error:'Personal Finance service binding unavailable',code:'PERSONAL_FINANCE_BINDING_UNAVAILABLE'}), {
      status:503,
      headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
    }), ADMIN_CSP, 'no-store', 'admin-personal-finance-proxy');
  }
  const target = new URL(request.url);
  target.pathname = '/api/admin/personal-finance/control';
  target.search = '';
  const headers = new Headers(request.headers);
  headers.set('x-ekodi-admin-proxy', 'personal-finance-binding-v1');
  const body = ['GET','HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const upstream = await env.PERSONAL_FINANCE.fetch(new Request(target.toString(), {method:request.method,headers,body,redirect:'manual'}));
  if (upstream.status === 401) {
    const response = new Response(JSON.stringify({error:'EKODI 관리자 인증이 필요합니다.',code:'PF_ADMIN_AUTH_REQUIRED'}), {
      status:401,
      headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
    });
    response.headers.set('X-EKODI-Personal-Finance-Proxy', 'service-binding-v1');
    return withHostSecurity(response, ADMIN_CSP, 'no-store', 'admin-personal-finance-proxy');
  }
  const response = new Response(upstream.body, upstream);
  response.headers.set('X-EKODI-Personal-Finance-Proxy', 'service-binding-v1');
  return withHostSecurity(response, ADMIN_CSP, 'no-store', 'admin-personal-finance-proxy');
}

async function proxyAdminCommonServiceAi(request, env) {
  const url = new URL(request.url);
  const suffix = url.pathname.slice(ADMIN_COMMON_SERVICE_AI_PREFIX.length);
  if (!/^(?:status|session|tasks(?:\/[a-z0-9._~-]+(?:\/(?:run|approve))?)?|nodes(?:\/pair)?)$/i.test(suffix)) {
    return withHostSecurity(new Response(JSON.stringify({error:'NOT_FOUND'}), {status:404,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}}), ADMIN_CSP, 'no-store', 'admin-common-service-ai-proxy');
  }
  if (!env.AI?.fetch) return withHostSecurity(new Response(JSON.stringify({error:'AI_BINDING_UNAVAILABLE'}), {status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}}), ADMIN_CSP, 'no-store', 'admin-common-service-ai-proxy');
  const target = new URL(request.url);
  target.pathname = '/api/' + suffix;
  target.search = url.search;
  const headers = new Headers(request.headers);
  headers.set('x-ekodi-admin-proxy', 'common-service-binding-v2');
  const body = ['GET','HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const upstream = await env.AI.fetch(new Request(target.toString(), {method:request.method,headers,body,redirect:'manual'}));
  const response = new Response(upstream.body, upstream);
  response.headers.set('X-EKODI-Common-Service-Proxy', 'ai-service-binding-v2');
  return withHostSecurity(response, ADMIN_CSP, 'no-store', 'admin-common-service-ai-proxy');
}
async function proxyAdminMarketingPublishing(request, env) {
  const url = new URL(request.url);
  const suffix = url.pathname.slice(ADMIN_MARKETING_PUBLISHING_PREFIX.length) || '/health';
  if (!(suffix === '/health' || suffix.startsWith('/v1/'))) {
    return withHostSecurity(new Response(JSON.stringify({error:'NOT_FOUND'}), {
      status:404,
      headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'},
    }), ADMIN_CSP, 'no-store', 'admin-marketing-publishing-proxy');
  }
  const target = new URL(`https://marketing-publishing.internal${suffix}`);
  target.search = url.search;
  const headers = new Headers(request.headers);
  headers.delete('origin');
  headers.delete('host');
  const body = ['GET','HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
  const upstream = await env.MARKETING_PUBLISHING.fetch(new Request(target.toString(), {method:request.method,headers,body,redirect:'manual'}));
  const response = new Response(upstream.body, upstream);
  response.headers.set('X-EKODI-Marketing-Publishing-Proxy', 'same-origin-v1');
  return withHostSecurity(response, ADMIN_CSP, 'no-store', 'admin-marketing-publishing-proxy');
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const host = url.hostname.toLowerCase();
    // Retired payment subdomains are never public entry points.
    if (host === 'pay.ekodi.kr' || host === 'pay.biz.ekodi.kr') {
      return new Response('Gone', {status:410, headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff'}});
    }

    const canonicalQueryRedirect = canonicalTrackingQueryRedirect(request);
    if (canonicalQueryRedirect) {
      applyBaseSecurityHeaders(canonicalQueryRedirect.headers);
      if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
        canonicalQueryRedirect.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      }
      return canonicalQueryRedirect;
    }

    if (PUBLIC_ALIAS_HOSTS.has(host)) return redirectToPublicCanonical(url);

    // Desktop Bootstrap is a canonical entry alias, not a separate admin screen.
    // It must precede the catch-all /admin/* shell fallback; static redirect HTML is not served there.
    if (host === PUBLIC_HOST && /^\/admin\/desktop\/bootstrap(?:\/|\/index\.html)?$/.test(url.pathname)) {
      if (!['GET', 'HEAD'].includes(request.method)) {
        const response = new Response(null, {status:405, headers:{allow:'GET, HEAD', 'cache-control':'no-store'}});
        applyBaseSecurityHeaders(response.headers);
        response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        return response;
      }
      const response = new Response(null, {status:307, headers:{location:'/admin/status/devices','cache-control':'no-store'}});
      applyBaseSecurityHeaders(response.headers);
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      response.headers.set('X-EKODI-Route', 'desktop-bootstrap-canonical');
      return response;
    }

    if ((url.pathname === '/admin' || url.pathname === '/admin/') && host !== PUBLIC_HOST && !ADMIN_HOSTS.has(host)) {
      const target = new URL('https://ekodi.kr/admin/');
      target.searchParams.set('source', host);
      const response = new Response(null, { status: 307, headers: { Location: target.toString() } });
      applyBaseSecurityHeaders(response.headers);
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
      return response;
    }

    if (host === PUBLIC_HOST) {
      if (['GET','HEAD'].includes(request.method) && givingLedgerKeyFromPath(url.pathname)) return givingLedgerResponse(givingLedgerKeyFromPath(url.pathname), url);
      if (['GET','HEAD'].includes(request.method) && isPublicAccountingNoticePath(url.pathname)) {
        const ledgerSite = url.searchParams.get('format') === 'ledger' ? publicAccountingSiteFromPath(url.pathname) : null;
        if (ledgerSite && isGivingLedgerWorkspace(ledgerSite.key)) return givingLedgerResponse(ledgerSite.key, url);
        if (isLedgerRosterPath(url.pathname)) {
          // 원장 관리 화면: 마이페이지 「사이트관리」 프레임(?embed=my, 같은 출처)에서만 끼워 넣을 수 있다.
          const embedded = url.searchParams.get('embed') === 'my';
          const secured = withHostSecurity(publicAccountingNoticePage(url.pathname, url.search), embedded ? PUBLIC_CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'") : PUBLIC_CSP, 'no-store', 'ledger-roster');
          if (embedded) {
            secured.headers.set('X-Frame-Options', 'SAMEORIGIN');
            // 바깥 마이페이지가 이미 가진 방문통계·소식지 연결을 프레임 안에 한 번 더 붙이지 않는다.
            secured.headers.set('x-ekodi-footer-traffic', 'embed');
            secured.headers.set('x-ekodi-newsletter-embed', 'v1');
          }
          return secured;
        }
        return withHostSecurity(publicAccountingNoticePage(url.pathname), PUBLIC_CSP, 'public, max-age=120', 'public-accounting-notice');
      }
      if (['GET','HEAD'].includes(request.method) && isCgmaAccountingMemberPath(url.pathname)) {
        return withHostSecurity(cgmaAccountingMemberPage(), PUBLIC_CSP, 'no-store', 'cgma-accounting-member');
      }
      // All agency routes belong to the EKODIBIZ service binding, not the apex static fallback.
      // Preserve its authentication and payment CSP; do not broaden the general service proxy.
      const agencyAdminLegacy=legacyAgencyAdminRedirect(request);
      if (agencyAdminLegacy) return agencyAdminLegacy;
      if (isEkodibizAgencyPath(url.pathname)) return proxyEkodibizAgency(request, env);
      // Host the same-origin age verification UX without a separate Worker or client secret.
      if (url.pathname === '/verify/adult' || url.pathname.startsWith('/verify/adult/')) {
        if (!['GET', 'HEAD'].includes(request.method)) {
          const denied = withHostSecurity(new Response(null, {status:405,headers:{allow:'GET, HEAD'}}), AGE_VERIFY_CSP, 'no-store', 'age-verify-method-blocked');
          denied.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
          return denied;
        }
        if (url.pathname === '/verify/adult') {
          const target = new URL(request.url);
          target.pathname = '/verify/adult/';
          const canonical = withHostSecurity(new Response(null,{status:308,headers:{location:target.toString()}}), AGE_VERIFY_CSP, 'no-store','age-verify-canonical');
          canonical.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return canonical;
        }
        const allowed = new Set(['/verify/adult/','/verify/adult/index.html','/verify/adult/styles.css','/verify/adult/app.js','/verify/adult/client.js','/verify/adult/test.html','/verify/adult/test.js']);
        if (!allowed.has(url.pathname)) {
          const missing = withHostSecurity(new Response('Not Found',{status:404}), AGE_VERIFY_CSP, 'no-store', 'age-verify-not-found');
          missing.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return missing;
        }
        const response = await env.ASSETS.fetch(request);
        const secured = withHostSecurity(response, AGE_VERIFY_CSP, 'private, no-store', 'age-verify-ui');
        // Do not depend on static-asset gateway MIME guessing. X-Content-Type-Options:
        // nosniff (in the canonical edge policy) blocks both CSS and ESM if their
        // response is labelled text/plain or text/html by an upstream boundary.
        if (response.ok) {
          const mime = url.pathname.endsWith('.css') ? 'text/css; charset=utf-8'
            : url.pathname.endsWith('.js') ? 'text/javascript; charset=utf-8'
            : 'text/html; charset=utf-8';
          secured.headers.set('Content-Type', mime);
        }
        secured.headers.set('X-Content-Type-Options', 'nosniff');
        secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return secured;
      }
      // OFFICE-HUB-001: direct /office and /office/ HTTP 200 — never a redirect or a new file API.
      // Work remains with existing /my/docs/, /proposal/ and /edu/ service owners.
      if (url.pathname === '/office' || url.pathname.startsWith('/office/')) {
        if (!['GET','HEAD'].includes(request.method)) {
          const denied=withHostSecurity(new Response(null,{status:405,headers:{allow:'GET, HEAD'}}),OFFICE_HUB_CSP,'no-store','office-method-blocked');
          denied.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return denied;
        }
        const allowed=new Set(['/office','/office/','/office/index.html','/office/office.css','/office/office.js']);
        if (!allowed.has(url.pathname)) {
          const absent=withHostSecurity(new Response('Not Found',{status:404}),OFFICE_HUB_CSP,'no-store','office-not-found');
          absent.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return absent;
        }
        // /office is served by an internal asset rewrite, keeping the browser address unchanged.
        const target=url.pathname==='/office'?'/office/':url.pathname;
        const asset=await env.ASSETS.fetch(assetRequest(request,target));
        const secured=withHostSecurity(asset,OFFICE_HUB_CSP,'no-store','office-static-hub');
        if (asset.ok) secured.headers.set('Content-Type',url.pathname.endsWith('.css')?'text/css; charset=utf-8':url.pathname.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8');
        secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return secured;
      }
      // Browser-only proposal drafts: no upload API, persistence, public indexing or external execution.
      if (url.pathname === '/proposal' || url.pathname.startsWith('/proposal/')) {
        if (!['GET','HEAD'].includes(request.method)) {
          const denied=withHostSecurity(new Response(null,{status:405,headers:{allow:'GET, HEAD'}}),PUBLIC_CSP,'no-store','proposal-method-blocked');
          denied.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return denied;
        }
        if (url.pathname === '/proposal') {
          const target=new URL(request.url);target.pathname='/proposal/';
          const redirected=withHostSecurity(new Response(null,{status:308,headers:{location:target.toString()}}),PUBLIC_CSP,'no-store','proposal-canonical');
          redirected.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return redirected;
        }
        const allowed=new Set(['/proposal/','/proposal/index.html','/proposal/app.css','/proposal/client.js','/proposal/core.js','/proposal/analysis.js','/proposal/zip.js','/proposal/docx.js','/proposal/xlsx.js','/proposal/pptx.js']);
        if (!allowed.has(url.pathname)) {
          const absent=withHostSecurity(new Response('Not Found',{status:404}),PUBLIC_CSP,'no-store','proposal-not-found');
          absent.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
          return absent;
        }
        const asset=await env.ASSETS.fetch(request);
        const secured=withHostSecurity(asset,PUBLIC_CSP,'private, no-store','proposal-browser-draft');
        secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return secured;
      }
      if (/^\/ekodibiz\/invest(?:\/|$)/i.test(url.pathname)) {
        if (!['GET','HEAD'].includes(request.method)) return withHostSecurity(new Response(null,{status:410,headers:{'cache-control':'no-store'}}),PUBLIC_CSP,'no-store','retired-ekodibiz-invest');
        return withHostSecurity(new Response(null,{status:308,headers:{location:new URL('/ekodibiz',request.url).toString(),'cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive'}}),PUBLIC_CSP,'no-store','retired-ekodibiz-invest');
      }
      if (RETIRED_ADMIN_PATHS.has(url.pathname)) return retiredAdminResponse();
      if (url.pathname === '/oauth/consent' || url.pathname === '/cgma/oauth/consent') {
        const target = new URL('https://ekodi.kr/auth/oauth/consent');
        target.search = url.search;
        const response = new Response(null, { status:307, headers:{ Location:target.toString(), 'Cache-Control':'no-store' } });
        applyBaseSecurityHeaders(response.headers);
        return response;
      }
      if (['GET','HEAD'].includes(request.method) && (url.pathname === '/connect' || url.pathname === '/connect/')) {
        const target = new URL('/auth/', request.url);
        target.searchParams.set('site','ai');
        target.searchParams.set('return_to','https://ekodi.kr/ai/');
        target.searchParams.set('source','mcp-connect');
        const response = new Response(null,{status:302,headers:{location:target.toString(),'cache-control':'no-store'}});
        applyBaseSecurityHeaders(response.headers);
        response.headers.set('X-EKODI-Route','mcp-connect-auth');
        response.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return response;
      }
      // /admin/control is standalone Control, never the generic Admin shell.
      if (url.pathname === '/admin/control' || url.pathname === '/admin/control/') {
        if (!['GET','HEAD'].includes(request.method))
          return withHostSecurity(new Response(null,{status:405,headers:{allow:'GET, HEAD'}}),ADMIN_CSP,'no-store','control-surface');
        const response=await env.ASSETS.fetch(assetRequest(request,'/control'));
        const embedded=url.searchParams.get('embedded')==='admin';
        const csp=embedded?ADMIN_CSP.replace("frame-ancestors 'none'","frame-ancestors 'self'"):ADMIN_CSP;
        const secured=withHostSecurity(response,csp,'no-store','control-surface');
        if(embedded)secured.headers.set('X-Frame-Options','SAMEORIGIN');
        secured.headers.set('X-EKODI-Canonical-Surface','control');
        secured.headers.set('X-EKODI-Canonical-Path','/admin/control');
        secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return secured;
      }
      if (url.pathname === '/control' || url.pathname === '/control/') {
        const response = await env.ASSETS.fetch(assetRequest(request, '/control'));
        // Only the explicit first-party admin embed variant is frameable.
        // Standalone Control and every other administrator route remain unframeable.
        const sameOriginAdminEmbed = url.searchParams.get('embedded') === 'admin';
        const controlCsp = sameOriginAdminEmbed
          ? ADMIN_CSP.replace("frame-ancestors 'none'", "frame-ancestors 'self'")
          : ADMIN_CSP;
        const secured = withHostSecurity(response, controlCsp, 'no-store', 'control-surface');
        if (sameOriginAdminEmbed) secured.headers.set('X-Frame-Options', 'SAMEORIGIN');
        secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return secured;
      }
      if (CONTROL_ASSETS.has(url.pathname)) {
        const response = await env.ASSETS.fetch(request);
        const secured = withHostSecurity(response, ADMIN_CSP, 'no-store', 'control-asset');
        secured.headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
        return secured;
      }
      if (url.pathname === '/ai' || url.pathname.startsWith('/ai/')) return proxyPublicAi(request, env);
      // EKODI-O2O-002: revocable public QR route; resolves from tenant-owned database records.
      if (isO2OIssuedLinkPath(url.pathname)) {
        const response = await o2oIssuedLinkResponse(request, env);
        const secured = withHostSecurity(response, PUBLIC_CSP, 'private, no-store', 'o2o-issued-link');
        secured.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        return secured;
      }
      // EKODI-O2O-001: read-only public QR portal; existing tenant activity ledger owns check-in.
      if (url.pathname === '/o2o' || url.pathname === '/o2o/') {
        if (url.pathname === '/o2o/' && ['GET', 'HEAD'].includes(request.method)) {
          const redirect = withHostSecurity(new Response(null, { status: 308, headers: { location: '/o2o' } }), PUBLIC_CSP, 'no-store', 'o2o-canonical');
          redirect.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
          return redirect;
        }
        const response = o2oHubPage(request);
        const secured = withHostSecurity(response, PUBLIC_CSP, 'no-store', 'o2o-public-qr-hub');
        secured.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
        if (request.method === 'HEAD' || response.status !== 200) return secured;
        return injectEkodiShell(secured, 'ekodi', 'public');
      }
      if (url.pathname === '/' || url.pathname === '/index.html') {
        const response = await env.ASSETS.fetch(assetRequest(request, '/'));
        return withHostSecurity(response, PUBLIC_CSP, 'public, max-age=0', 'public-home');
      }
      // EKODI-PROMOTION-SQUARE-001: use the shared public shell and discovery projection.
      if (url.pathname === '/promotion' || url.pathname === '/promotion/') {
        if (!['GET','HEAD'].includes(request.method)) {
          return withHostSecurity(new Response(null, {status:405,headers:{allow:'GET, HEAD'}}), PUBLIC_CSP, 'no-store', 'public-promotion-method');
        }
        if (url.pathname === '/promotion/') {
          return withHostSecurity(new Response(null, {status:308,headers:{location:'/promotion'}}), PUBLIC_CSP, 'no-store', 'public-promotion-canonical');
        }
        const response = await env.ASSETS.fetch(assetRequest(request, '/promotion'));
        const secured = withHostSecurity(response, PUBLIC_CSP, 'public, max-age=60', 'public-promotion');
        if (request.method === 'HEAD') return secured;
        return decorateDiscoveryResponse(injectEkodiShell(secured, 'ekodi', 'public'), '/promotion');
      }
      if (['GET','HEAD'].includes(request.method) && (url.pathname === '/pizzamaru/mokpodae' || url.pathname === '/pizzamaru/mokpodae/')) {
        const target=new URL('/pizzamaru',request.url);target.search=url.search;
        return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-canonical-storefront':'pizzamaru'}});
      }
      if (url.pathname === '/tenant-admin-command-home.css') return tenantAdminCommandHomeCss();
      if (url.pathname === '/tenant-admin-command-home.js') return tenantAdminCommandHomeScript();
      if (url.pathname === '/tenant-live-admin.css') return tenantLiveAdminCss();
      if (url.pathname === '/tenant-live-admin.js') return tenantLiveAdminScript();
      if (url.pathname === '/workspace-admin.css') return workspaceAdminCss();
      if (url.pathname === '/workspace-admin.js') return workspaceAdminScript();
      if (['GET','HEAD'].includes(request.method) && url.pathname === '/ekodibiz-business-center.js') return businessCenterScript();
      if (['GET','HEAD'].includes(request.method) && url.pathname === '/ekodibiz-business-center.css') return businessCenterCss();
      if (url.pathname.startsWith('/api/control/storage/google/cheonggye-members')) return proxyAdminStorage(request, env);
      if (url.pathname === ADMIN_PERSONAL_FINANCE_PATH) return proxyAdminPersonalFinance(request, env);
      if (url.pathname === '/church-pastor-admin.js') return churchPastorAdminScript();
      const workspaceAdminAsset = WORKSPACE_ADMIN_ASSET_ALIASES.get(url.pathname);
      if (workspaceAdminAsset) {
        const response = await env.ASSETS.fetch(assetRequest(request, workspaceAdminAsset));
        return withHostSecurity(response, ADMIN_CSP, adminAssetCacheControl(url), 'admin-workspace-asset');
      }
      const liveAdminTenant = realtimeTenantAdminFromPath(url.pathname);
      if (['GET','HEAD'].includes(request.method) && liveAdminTenant) return withHostSecurity(tenantLiveAdminPage(liveAdminTenant), LIVE_CSP, 'no-store', 'tenant-'+liveAdminTenant.apiTenant+'-live-admin');
      const liveTenant = realtimeTenantFromPath(url.pathname);
      if (['GET','HEAD'].includes(request.method) && liveTenant && !liveTenant.dedicated) return withHostSecurity(tenantLivePage(liveTenant), LIVE_CSP, 'no-store', 'public-'+liveTenant.apiTenant+'-live');
      if (isLegacyEkodiBizPath(url.pathname)) return redirectLegacyEkodiBizPath(request);
      if (['GET','HEAD'].includes(request.method)) { const adminAlias=redirectLegacyAdminAliasPath(request); if (adminAlias) return adminAlias; }
      if (isLegacyMallPath(url.pathname)) return redirectLegacyMallPath(request);
      if (isFormerMallPath(url.pathname)) return redirectFormerMallPath(request);
      if (isRootMallAdminPath(url.pathname)) return redirectNestedMallPath(request);
      if (isRootMallPath(url.pathname)) return redirectNestedMallPath(request);
      if (['GET','HEAD'].includes(request.method) && (url.pathname === '/ekodi-church' || url.pathname.startsWith('/ekodi-church/'))) { const target=new URL(request.url); target.pathname=url.pathname.replace(/^\/ekodi-church(?=\/|$)/i,'/ekodichurch'); return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff'}}); }
      if (['GET','HEAD'].includes(request.method) && url.pathname==='/site-admin-bootstrap.js') return siteAdminBootstrapScript();
      if (['GET','HEAD'].includes(request.method) && url.pathname==='/admin/people/script') return personAuthorityScript();
      if (['GET','HEAD'].includes(request.method) && (url.pathname==='/admin/people'||url.pathname==='/admin/people/')) return personAuthorityPage();
      if (['GET','HEAD'].includes(request.method) && (url.pathname==='/admin/site-admins'||url.pathname==='/admin/site-admins/')) return siteAdminBootstrapPage();
      if (['GET','HEAD'].includes(request.method)) { const moved = churchWorshipEditorRedirect(url.pathname); if (moved) return moved; }
      if (['GET','HEAD'].includes(request.method)) { const chapel261224=url.hostname==='ekodi.kr'&&chapelPage(url.pathname); if(chapel261224)return chapel261224;
      const christmas261225=url.hostname==='ekodi.kr'&&christmasWorshipPage(url.pathname,url.search); if(christmas261225)return christmas261225;
      const moved = missionPrepRedirect(url.pathname); if (moved) return moved; if (isMissionPrepPath(url.pathname)) return missionPrepRoom(request); if(isSitePraisePath(url.pathname))return sitePraisePage(request); }
      if (['GET','HEAD'].includes(request.method) && isChurchPastorAdminPath(url.pathname)) return injectEkodiShell(churchPastorAdminPage(), 'church', 'admin');
      if (['GET','HEAD'].includes(request.method) && url.pathname.startsWith('/cgma/admin/')) { const cg = cgmaAdminHandoff(url); if (cg?.response) return cg.response; if (cg?.embed) return workspaceAdminPage(url.pathname, { embed: true }); }
      // SITE-MYPAGE-PERSONAL-001 (2026-12-19): 기존 라우터(목포노회 등 정식 주소 경유 사이트)도 마이페이지 「사이트관리」 탭 프레임(?embed=my)에는 관리자 머리·메뉴 없이 본문만(권한 확인은 그대로). 상인회는 위 자체 인계.
      if (['GET','HEAD'].includes(request.method) && url.searchParams.get('embed') === 'my' && /^\/(?!cgma\/)[a-z0-9][a-z0-9-]{0,60}\/admin\/[a-z0-9-]+\/?$/i.test(url.pathname) && isWorkspaceAdminPath(url.pathname)) return workspaceAdminPage(url.pathname, { embed: true });
      if (isWorkspaceAdminPath(url.pathname)) return injectEkodiShell(workspaceAdminPage(url.pathname), 'space', 'admin');
      // Keep EKODIBIZ business-unit routes owned by the shared apex shell, even after Pay routing changes.
      if (isBusinessOsCommonPath(url.pathname)) return withHostSecurity(await businessOsCommonResponse(request), PUBLIC_CSP, 'no-store', 'public-ekodibiz-business-os');
      if (isDorajiLedgerApiPath(url.pathname)) return withHostSecurity(await dorajiLedgerApiResponse(request,env), PUBLIC_CSP, 'private, no-store', 'private-ekodibiz-doraji-ledger');
      if (isDorajiOperatorPath(url.pathname)) {
        const secured=withHostSecurity(dorajiOperatorResponse(request), PUBLIC_CSP, 'private, no-store', 'private-ekodibiz-doraji-operator');
        return url.pathname.endsWith('.js')?secured:injectEkodiShell(secured,'biz','public');
      }
      if (isDorajiOfficePath(url.pathname)) return injectEkodiShell(withHostSecurity(dorajiOfficeResponse(request), PUBLIC_CSP, 'no-store', 'public-ekodibiz-doraji'), 'biz', 'public');
      if (url.pathname === '/mall.html') {
        const canonical = new URL(request.url);
        canonical.pathname = MALL_PREFIX;
        const response = new Response(null, { status: 308, headers: { Location: canonical.toString() } });
        applyBaseSecurityHeaders(response.headers);
        return response;
      }
      if (isMallPicksPath(url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
        const picks = withHostSecurity(await mallPicksResponse(env), MALL_CSP, 'public, max-age=300, s-maxage=1800', 'public-ekodi-mall-picks');
        return decorateDiscoveryResponse(injectEkodiShell(picks, 'mall', 'public'), url.pathname);
      }
      // Phase 6: 공개 상품 페이지는 서버에서 schema.org Product/Offer JSON-LD를 <head>에 넣는다(Mall API 바인딩, 실패 시 원본 유지).
      if (request.method === 'GET' && isMallProductPath(url.pathname)) return decorateMallProductResponse(await proxyMallService(request), request, env);
      if (isMallPath(url.pathname)) return proxyMallService(request);
      if (PUBLIC_ADMIN_ALIASES.has(url.pathname) || url.pathname.startsWith('/admin/')) {
        const response = await env.ASSETS.fetch(assetRequest(request, '/admin-shell'));
        const rewritten = rewriteAdminApexLogin(response);
        return withHostSecurity(rewritten, ADMIN_CSP, 'no-store', 'admin-fallback');
      }
      if (ADMIN_ASSETS.has(url.pathname)) {
        const response = await env.ASSETS.fetch(request);
        return withHostSecurity(response, ADMIN_CSP, adminAssetCacheControl(url), 'admin-fallback-asset');
      }
      if (PUBLIC_ASSETS.has(url.pathname)) {
        const response = await env.ASSETS.fetch(request);
        // Only anonymous static O2O assets may use the short browser cache.
        // QR tokens, operator RPCs and the /o2o HTML remain private/no-store.
        const cachePolicy = O2O_PUBLIC_ASSETS.has(url.pathname)
          ? 'public, max-age=120, stale-while-revalidate=30'
          : 'public, max-age=0, must-revalidate';
        return withHostSecurity(response, PUBLIC_CSP, cachePolicy, 'public-asset');
      }
    }

    if (TRADE_LEGACY_HOSTS.has(host)) return redirectToTradeCanonical(url);

    if (host === TRADE_CANONICAL_HOST && (url.pathname === '/' || url.pathname === '/index.html')) {
      const response = await env.ASSETS.fetch(assetRequest(request, '/trade'));
      return withHostSecurity(response, HUB_CSP, 'public, max-age=300', 'trade');
    }

    if (ADMIN_HOSTS.has(host)) {
      if (RETIRED_ADMIN_PATHS.has(url.pathname)) return retiredAdminResponse();
      if (url.pathname.startsWith(ADMIN_STORAGE_PREFIX)) return proxyAdminStorage(request, env);
      if (url.pathname === ADMIN_PERSONAL_FINANCE_PATH) return proxyAdminPersonalFinance(request, env);
      if (url.pathname.startsWith(ADMIN_MARKETING_PUBLISHING_PREFIX)) return proxyAdminMarketingPublishing(request, env);
      if (url.pathname.startsWith(ADMIN_COMMON_SERVICE_AI_PREFIX)) return proxyAdminCommonServiceAi(request, env);
      if (url.pathname === '/auth/start') {
        if (!['GET', 'HEAD'].includes(request.method)) {
          const response = new Response('Method Not Allowed', { status: 405, headers: { 'Allow': 'GET, HEAD' } });
          applyBaseSecurityHeaders(response.headers);
          return response;
        }
        return adminAuthRedirect(url.searchParams.get('return_to'));
      }
      if (ADMIN_ALIASES.has(url.pathname)) {
        const response = await env.ASSETS.fetch(assetRequest(request, '/admin-shell'));
        return withHostSecurity(response, ADMIN_CSP, 'no-store', 'admin-shell');
      }
      if (ADMIN_ASSETS.has(url.pathname)) {
        const response = await env.ASSETS.fetch(request);
        return withHostSecurity(response, ADMIN_CSP, adminAssetCacheControl(url), 'admin-asset');
      }
    }

    if (HUB_HOSTS.has(host) && (url.pathname === '/' || url.pathname === '/index.html')) {
      const response = await env.ASSETS.fetch(assetRequest(request, '/hub'));
      return withHostSecurity(response, HUB_CSP, 'public, max-age=300', 'hub');
    }

    return env.ASSETS.fetch(request);
  },
};
