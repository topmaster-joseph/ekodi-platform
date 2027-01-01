import {chapelPage} from './chapel-261224-page.js';
import {christmasWorshipPage} from './christmas-261225-page.js';
import {withChapelLive} from './chapel-261224-room.js';
import {isSeasonalOperationsPath,seasonalOperationsResponse} from './seasonal-workforce/operations-api.mjs';
import { isSeasonalPortalPath, seasonalPortalResponse } from './seasonal-workforce/route.mjs';
import { routeCooperative, cooperativeLocatorGuard } from './cooperative-control.js';
import { routeRaonsiuteoPublic } from './raonsiuteo-route.js';
import { isCgmaAiEducationPath, routeCgmaAiEducation } from './cgma-ai-education-route.js';
import { isFactChatPortalPath, routeFactChatPortal } from './factchat-portal-route.js';
import { isMeritPath, routeMerit } from './merit-route.js';
import { isCgmaMotorFestivalPath, routeCgmaMotorFestival } from './cgma-motor-festival-route.js';
import { isCgmaEdocSignPath, routeCgmaEdocSign } from './cgma-edoc-sign-route.js';
import { isCgmaCheckinPath, routeCgmaCheckin } from './cgma-checkin-route.js';
import { isCgmaMyPath, routeCgmaMy, cgmaAdminHandoff } from './cgma-my-route.js';
import { isCabinetCouncilPath, routeCabinetCouncil } from './cabinet-council-route.js';
import { isEkodiPolicyPath, routeEkodiPolicy } from './ekodi-policy-route.js';
import { isModuAiStatusPath, routeModuAiStatus } from './modu-ai-status-route.js';
import { isPillarsPath, routePillars } from './pillars-route.js';
import { isConstitutionPath, routeConstitution } from './constitution-route.js';
import { isCheckinPath, routeCheckin } from './checkin-route.js';
import { isStoreClockPath, routeStoreClock } from './store-clock-route.js';
import { isStoreTableOrdersPath, routeStoreTableOrders } from './store-table-orders-route.js';
import { withAdminEmbed } from './admin-embed-policy.js';
import { isMinutesPagePath, routeMinutesPage } from './workspace-minutes-page.js';
import { isChurchesPath, routeChurches } from './churches-route.js';
import { isChurchPreviewPath, routeChurchPreview } from './church-preview-route.js';
import { isStatsPath, routeStats } from './stats-route.js';
import { isTrendPath, routeTrend } from './trend-route.js';
import { isAdmissionPath, routeAdmission } from './admission-route.js';
import legacyPlatformRouter from './platform-router-worker.js';
import { canonicalTrackingQueryRedirect } from './canonical-query-policy.js';
import { captureTrackedLanding, observeAttributedResponse } from './marketing-attribution-capture.js';
import financeEntryWorker from './finance-entry-worker.js';
import taxPortalWorker from './tax-portal-worker.js';
import { injectTaxLocalFallback } from './tax-local-fallback.js';
import { injectTaxHometaxLedger } from './tax-hometax-ledger.js';
import { injectTaxBusinessRegistry } from './tax-business-registry.js';
import { injectEkodiProgressiveHome, injectEkodiShell, injectEkodiTenantReadability } from './ekodi-shell-injector.js';
import { messengerUserPage, messengerUiScript } from './messenger-user-page.js';
import { investUserPage, investUiScript } from './invest-user-page.js';
import { investSubjectUiScript } from './invest-subject-ui.js';
import { routeInvestSite } from './invest-site-system.js';
import { isSinglesRoute, routeSinglesSurface } from './singles-surface.js';
import { isPublicAccountingNoticePath } from './public-accounting-notice-page.js';
import { isGivingLedgerPath } from './giving-ledger.js';
import { isCgmaAccountingMemberPath } from './cgma-accounting-member-page.js';
import { investIntroPage, investAnalysisPage, investAnalysisScript } from './invest-access-ui.js';
import { mailUserPage } from './mail-user-page.js';
import { handleMailContactApi, mailContactPage, runJournalDigest } from './mail-contact.js';
import { mailAdminPage } from './mail-admin-page.js';
import { isWorkspaceAdminPath, workspaceAdminPage, workspaceAdminCss, workspaceAdminScript } from './workspace-admin-page.js';
import { legacyAgencyAdminRedirect } from './ekodibiz-agency-route.js';
import { businessCenterCss, businessCenterScript } from './ekodibiz-business-center.js';
import { isOrganizationAdminPath, organizationAdminPage, organizationAdminCss, organizationAdminScript } from './organization-admin-page.js';
import { legacyAdminAliasTarget } from './admin-address-policy.js';
import { isStoreAdminPathShape, resolveStoreAdminRoute, storeAdminPage, storeAdminCss, storeAdminScript } from './store-admin-engine.js';
import { isMissionPrepPath, missionPrepRedirect, missionPrepRoom } from './mission-prep-room.js';
import { isSitePraisePath, sitePraisePage } from './site-praise-page.js';
import { churchPastorAdminPage, churchPastorAdminScript, churchWorshipEditorRedirect, isChurchPastorAdminPath } from './church-pastor-admin-page.js';
import { siteAdminBootstrapPage, siteAdminBootstrapScript } from './site-admin-bootstrap-page.js';
import { personAuthorityPage, personAuthorityScript } from './person-authority-page.js';
import { churchMemberHomePage, isChurchMemberHomePath } from './church-member-home-page.js';
import { workspaceTradeAdminScript } from './workspace-trade-admin-page.js';
import { isTradePartnerPath, tradePartnerPage, tradePartnerCss, tradePartnerScript } from './workspace-trade-portal.js';
import { tradeProductPublicRoute, tradeProductPublicPage } from './trade-product-public-page.js';
import { isEkodiBizRefundPolicyPath, ekodiBizRefundPolicyResponse } from './ekodibiz-refund-policy-page.js';
import { ekodiBizHomepageRoute } from './ekodibiz-homepage-service-page.js';
import { isPublicWorkspacePath } from './workspace-route-policy.js';
import { isCommonSiteAdminPath } from './common-site-admin.js';
import { siteAdminChromeHandoff } from './site-admin-chrome-handoff.js';
import { routeGuroApex } from './guro-petition-apex-gateway.js';
import { workspaceRouteFromPublicPath } from './workspace-route-policy.js';
import { isInsurancePublicPath, routeInsurancePublic } from './insurance-public-route.js';
import { marketingProjectionForPath, proxyCanonicalMarketing } from './marketing-canonical-projection.js';
import { routeCanonicalSurface } from './canonical-surface-router.js';
import { isMissionCanonicalPath, missionPublicReferences } from './mission-public-path.js';
import { routeNativeBrandHome } from './brand-short-native-home.js';
import {projectChristmasHomepage} from './christmas-2026-campaign.js';
import { handlePreviewRequest } from './preview-page.js';
import { storeGatewayPage } from './store-gateway-page.js';
import { isEkodiIndexNowKeyPath, ekodiIndexNowKeyResponse } from './platform-indexnow.js';
import { searchVerificationFileResponse } from './search-engine-verification.js';
import { EKODI_PUBLIC_REGISTRY_PATH, EKODI_DYNAMIC_SITEMAP_PATH, EKODI_DYNAMIC_LLMS_PATH, isPublicDiscoveryPath, ekodiPublicRegistryResponse, ekodiDynamicSitemapResponse, ekodiDynamicLlmsResponse } from './public-discovery-registry.js';
import { publicDiscoveryContentResponse } from './public-discovery-content.js';
import { storePortfolioAdminPage, storePortfolioAdminPanelPage, storePortfolioAdminPanelScript, storePortfolioAdminShellScript } from './store-portfolio-admin-page.js';
import { storePortfolioTodayPage, storePortfolioTodayScript } from './store-portfolio-today.js';
import { isStorePosAgentDownloadPath, storePosAgentDownload } from './store-pos-agent-download.js';
import { tenantAdminCommandHomeScript, tenantAdminCommandHomeCss } from './tenant-admin-command-home.js';
import { isLearningPath, learningPage, learningScript, learningStyles } from './learning-page.js';
import { isEducatorReviewPath, educatorReviewPage, educatorReviewScript } from './educator-review-page.js';
import { decorateDiscoveryResponse } from './discovery-layer.js';
import { ensureSiteDiscoveryHead } from './site-discovery-head.js';
import { realtimeTenant, realtimeTenantAdminFromPath, realtimeTenantFromPath } from './realtime-tenant-registry.js';
import { managementCameraPage, tenantLivePage } from './tenant-live-page.js';
import { meetHubPage, meetPathSlug, tenantMeetPage } from './tenant-meet-page.js';
import { churchLiveCss, churchLiveScript } from './tenant-live-church-shell.js';
import { tenantLiveAdminCss, tenantLiveAdminPage, tenantLiveAdminScript } from './tenant-live-admin-page.js';
import { liveServiceAdminPage, liveServiceMaintenancePage, liveServicePage } from './live-service-page.js';
import { localRegionBySlug, localRegionFromPath, localRegionModuleFromRoute } from './local-region-registry.js';
import { localRegionPublicPage, localRegionAdminPage, localRegionAccessAdminPage, localRegionModulePublicPage, localRegionModuleAdminPage, localRegionNotFoundPage } from './local-region-page.js';
import { localRegionForestPublicPage, localRegionForestAdminPage } from './local-region-forest-page.js';
import { localRegionForestPublicScript, localRegionForestLeafletAsset } from './local-region-forest-public.js';
import { localRegionForestCadastreFrame, localRegionForestCadastreFrameScript, CADASTRE_FRAME_PATH, CADASTRE_FRAME_SCRIPT_PATH } from './local-region-forest-cadastre-frame.js';
import { localRegionForestAdminScript } from './local-region-forest-admin.js';
import { localRegionModulePublicScript } from './local-region-module-public.js';
import { localRegionModuleAdminScript } from './local-region-module-admin.js';
import { localRegionAdminAuthScript } from './local-region-admin-auth.js';
import { localRegionAccessAdminScript } from './local-region-access-admin.js';
import { localRegionOperationsAdminScript } from './local-region-operations-admin.js';
import { regionalCommerceProgramFromLocalRoute, regionalCommerceProgramFromPath, legacyCheonggyePassCanonicalPath, legacyCheonggyeCanonicalPath } from './regional-commerce-program-registry.js';
import { regionalCommerceProgramPublicPage, regionalCommerceProgramAdminPage } from './regional-commerce-program-page.js';
import { regionTabsScriptResponse } from './region-tabs-ui.js';
import { cheonggyePublicHoldResponse } from './region-publication-hold.js';
import { localNewsScript, localNewsAdminScript } from './local-news-ui.js';
import { cgpassPublicResponse } from './cgpass-public-page.js';
import { closedStoreHoldResponse } from './closed-store-hold.js';
import { cheonggyePassVendorIntakeScript } from './cheonggyepass-vendor-intake-ui.js';
import { applyPlatformSecurityHeaders, enforcePlatformRequestSecurity } from './platform-security-policy.js';
import { applyContentProtection, contentProtectionAssetResponse } from './content-protection-policy.js';
import { handleMediaShieldRequest, isMediaShieldPath, mediaShieldPlayerResponse } from './ekodi-media-shield.js';
import { mediaShieldPageResponse } from './ekodi-media-shield-pages.js';
import { applyCspReportOnly, handleCspReport, isCspReportPath } from './csp-report-policy.js';
import { principalFromSupabaseRequest } from './ekodi-principal.js';
import { ensureFooterTraffic, withFooterTraffic } from './footer-traffic-guarantee.js';
import { withSiteMyFooterStats } from './site-my-footer-stats.js';
import { ensureLinkPreview, withLinkPreview } from './link-preview-guarantee.js';
import { handleLinkPreviewCard } from './link-preview-card.js';
import { withNewsletterLink } from './newsletter-link-guarantee.js';
import { withSiteMemberMenu } from './site-member-menu-guarantee.js';
import { withSiteMenuClose } from './site-menu-close-guarantee.js';
import { withPublicEdgeCache } from './public-edge-cache.js';
import { applyTrafficResponsePolicy, assessTrafficTier, recordTrafficOutcome, trafficRequestGuard } from './traffic-governor.js';
// EKODI-EDGE-TRAFFIC-SHIELD-001: fetch() isolates a flooding client before the site-wide tier assessment.
import { enforceClientTrafficBudget } from './edge-traffic-shield.js';
import { handleSeonamMediCivicApi, consumeSeonamMediVoiceMessage } from './seonammedi-civic-control.js';
import { handleSeonamMediAdminApi } from './seonammedi-admin-control.js';
import { handleSeonamMediMonitorApi } from './seonammedi-monitor.js';
import { handleSiteBoardRequest } from './site-board-control.js';
import { injectSitePublicationAdmin, resolvePublicationSiteForRequest, sitePublicationAdminAsset, sitePublicationGuard } from './site-publication-runtime.js';
import { siteAiDeskAsset, injectSiteAiDesk } from './site-ai-desk-ui.js';
import { siteAiHistoryAsset } from './site-ai-history-page.js';

const PUBLIC_HOST='ekodi.kr';
const CGMA_HOSTS=new Set(['cgma.or.kr','www.cgma.or.kr']);
const CGMA_SITE=Object.freeze({
  id:'cgma',
  workspaceId:'cgma',
  domain:'cgma.or.kr',
  title:'현재 사이트 개발중입니다',
  message:'더 좋은 서비스로 준비 중입니다.'
});
const MESSENGER_HOST='messenger.ekodi.kr';
const INVEST_HOST='invest.ekodi.kr';
const TAX_APEX_PREFIX='/tax';
const EKODIBIZ_PUBLIC_ROUTE=/^\/ekodibiz\/?$/i;
const EKODIBIZ_API_PREFIX='/ekodibiz/api/';
const EKODIBIZ_ASSET_PREFIX='/_ekodi/ekodibiz/';
const EKODIBIZ_ASSETS=new Set(['style.css','site.js']);
const EKODIBIZ_NAMESPACE_PREFIX='/ekodibiz/';
const WORKSPACE_ASSET_PREFIX='/_ekodi/space/';
const EKODIMISSION_APEX_PREFIX='/ekodimission';
const DEPLOYMENT_PROBE_PATH='/deployment-probe';
const RELEASE_ATTESTATION_PATH='/__ekodi/version';
const STORE_GATEWAY_PATHS=new Set(['/cmpmyi','/cmpmyi/']);
const WORKSPACE_ASSETS=new Set(['style.css','config.js','app.js','storefront.json','storefront.css','jadam-storefront.css','organization.css','store-order.css','store-order.js','store-order-qr.js']);
const SEONAMMEDI_PREFIX='/seonammedi';
const SEONAMMEDI_HOSTS=new Set(['seonammedi.kr','www.seonammedi.kr','xn--3e0b8b58jw4co4mnpll3k.kr','www.xn--3e0b8b58jw4co4mnpll3k.kr']);
const DELETED_SEONAM_PREFIXES=['/seonam-medi','/seonam-med'];
const PYEONGGONGMOK_PREFIX='/pyeonggongmok';

function releaseAttestationResponse(env){
  const metadata=env?.CF_VERSION_METADATA||{};
  const versionId=String(metadata.id||'unknown');
  const tag=String(metadata.tag||'');
  const payload={ok:versionId!=='unknown',service:'shared-site',environment:String(env?.ENVIRONMENT||'unknown'),versionId,tag};
  return new Response(JSON.stringify(payload),{status:200,headers:{
    'content-type':'application/json; charset=utf-8',
    'cache-control':'no-store, max-age=0',
    'x-content-type-options':'nosniff',
    'x-ekodi-route':'release-attestation',
    'x-ekodi-release-version':versionId,
    'x-ekodi-release-tag':tag
  }});
}

function resolvedHost(request,env){
  const url=new URL(request.url);
  if(env?.ENVIRONMENT!=='staging')return url.hostname.toLowerCase();
  const simulated=String(request.headers.get('x-ekodi-staging-host')||'').trim().toLowerCase();
  return simulated||url.hostname.toLowerCase();
}

function isEkodiBizOwnedPath(pathname){
  const path=String(pathname||'').toLowerCase();
  return path==='/ekodibiz'||path==='/ekodibiz/'||path.startsWith(EKODIBIZ_NAMESPACE_PREFIX);
}
function isWorkspaceProgressiveHome(pathname){const route=workspaceRouteFromPublicPath(pathname);return Boolean(route?.public&&route.serviceSegments.length<=1);}
function isProjectionHome(pathname,projection){const path=String(pathname||'').replace(/\/+$/,'');return Boolean(projection&&path===projection.prefix);}
function isCgmaRoot(pathname){return /^\/cgma\/?$/i.test(String(pathname||''));}
function isSeonamMediPath(pathname){const path=String(pathname||'');return path===SEONAMMEDI_PREFIX||path.startsWith(SEONAMMEDI_PREFIX+'/');}
function isDeletedSeonamPath(pathname){const path=String(pathname||'');return DELETED_SEONAM_PREFIXES.some(prefix=>path===prefix||path.startsWith(prefix+'/'));}
function legacySeonamBoardRedirect(request){
  const url=new URL(request.url);
  if(resolvedHost(request)!==PUBLIC_HOST||!['GET','HEAD'].includes(request.method))return null;
  const match=url.pathname.match(/^\/board\/(voices|finance|notices)\/?$/i);
  if(!match)return null;
  const target=new URL('https://seonammedi.kr/board/'+match[1].toLowerCase());
  target.search=url.search;
  return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'seonammedi-board-canonical-handoff'}});
}
function deletedSeonamResponse(){return new Response('Not Found',{status:404,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'seonammedi-deleted'}});}
function applySeonamMediCachePolicy(out,pathname){const path=String(pathname||'');const local=(path.replace(/^\/seonammedi(?=\/|$)/i,'')||'/').toLowerCase();const type=String(out.headers.get('content-type')||'').toLowerCase();const privatePath=/^\/(?:admin|minutes|auth|board)(?:\/|$)/.test(local);if(privatePath){out.headers.set('cache-control','no-store');out.headers.set('x-robots-tag','noindex, nofollow, noarchive');return out}if(path.includes('/.well-known/ekodi-release.json'))out.headers.set('cache-control','no-store');else if(type.includes('text/html'))out.headers.set('cache-control','public, max-age=0');else if(/\.[a-f0-9]{12}\.(?:js|css)$/.test(path))out.headers.set('cache-control','public, max-age=31536000, immutable');else if(/\.(?:js|css)$/.test(path))out.headers.set('cache-control','no-cache, must-revalidate');return out;}
async function routeSeonamMediStatic(request,env){if(!env?.ASSETS?.fetch)return new Response('Site assets unavailable',{status:503,headers:{'cache-control':'no-store'}});const source=new URL(request.url);const target=new URL(request.url);if(source.pathname===SEONAMMEDI_PREFIX)target.pathname=SEONAMMEDI_PREFIX+'/';else if(/^\/seonammedi\/notices\/\d+\/?$/.test(source.pathname)&&['GET','HEAD'].includes(request.method))target.pathname=SEONAMMEDI_PREFIX+'/';const upstream=await env.ASSETS.fetch(new Request(target.toString(),request));const out=new Response(upstream.body,upstream);out.headers.set('x-ekodi-route','seonammedi-static');out.headers.set('x-content-type-options','nosniff');if((out.headers.get('content-type')||'').includes('text/html')&&(source.pathname===SEONAMMEDI_PREFIX+'/admin'||source.pathname.startsWith(SEONAMMEDI_PREFIX+'/admin/')||source.pathname===SEONAMMEDI_PREFIX+'/minutes'||source.pathname.startsWith(SEONAMMEDI_PREFIX+'/minutes/')))out.headers.set('x-robots-tag','noindex, nofollow, noarchive');return applySeonamMediCachePolicy(out,source.pathname);}
async function routeSeonamMediDomain(request,env){if(!env?.ASSETS?.fetch)return new Response('Site assets unavailable',{status:503,headers:{'cache-control':'no-store'}});const source=new URL(request.url);const target=new URL(request.url);target.hostname='ekodi.kr';target.pathname=source.pathname==='/'?SEONAMMEDI_PREFIX+'/':SEONAMMEDI_PREFIX+source.pathname;if(/^\/notices\/\d+\/?$/.test(source.pathname)&&['GET','HEAD'].includes(request.method))target.pathname=SEONAMMEDI_PREFIX+'/';const upstream=await env.ASSETS.fetch(new Request(target.toString(),request));const out=new Response(upstream.body,upstream);out.headers.set('x-ekodi-route','seonammedi-domain');out.headers.set('x-content-type-options','nosniff');return applySeonamMediCachePolicy(out,source.pathname);}
// cgmurrc (청계면 도시재생 주민협의체): the public homepage, share image and booth pages are
// Site Core static assets. /cgmurrc is also a registered workspace, so without this
// asset-first route those paths fall through to the workspace service and the pages break.
// /cgmurrc/admin and every other /cgmurrc path stay with the workspace.
export function isCgmurrcStaticPath(pathname){const path=String(pathname||'');return path==='/cgmurrc'||path==='/cgmurrc/'||path==='/cgmurrc/og.png'||path.startsWith('/cgmurrc/img/')||path==='/cgmurrc/booth'||path.startsWith('/cgmurrc/booth/')||path==='/cgmurrc/minutes'||path.startsWith('/cgmurrc/minutes/')||path==='/cgmurrc/opinion'||path.startsWith('/cgmurrc/opinion/');}
async function routeCgmurrcStatic(request,env){if(!env?.ASSETS?.fetch)return new Response('Site assets unavailable',{status:503,headers:{'cache-control':'no-store'}});const source=new URL(request.url);const target=new URL(request.url);if(source.pathname==='/cgmurrc/')target.pathname='/cgmurrc';else if(source.pathname==='/cgmurrc/booth')target.pathname='/cgmurrc/booth/';else if(source.pathname==='/cgmurrc/minutes')target.pathname='/cgmurrc/minutes/';else if(source.pathname==='/cgmurrc/opinion')target.pathname='/cgmurrc/opinion/';const upstream=await env.ASSETS.fetch(new Request(target.toString(),request));const out=new Response(upstream.body,upstream);out.headers.set('x-ekodi-route','cgmurrc-static');out.headers.set('x-content-type-options','nosniff');return out;}
function isPyeonggongmokPath(pathname){const path=String(pathname||'');return path===PYEONGGONGMOK_PREFIX||path.startsWith(PYEONGGONGMOK_PREFIX+'/');}
async function routePyeonggongmokStatic(request,env){if(!env?.ASSETS?.fetch)return new Response('Site assets unavailable',{status:503,headers:{'cache-control':'no-store'}});const source=new URL(request.url);const target=new URL(request.url);if(source.pathname===PYEONGGONGMOK_PREFIX)target.pathname=PYEONGGONGMOK_PREFIX+'/';const upstream=await env.ASSETS.fetch(new Request(target.toString(),request));const out=new Response(upstream.body,upstream);out.headers.set('x-ekodi-route','pyeonggongmok-static');out.headers.set('x-content-type-options','nosniff');if((out.headers.get('content-type')||'').includes('text/html'))out.headers.set('cache-control','no-store');return out;}

function workspaceServiceUnavailable(){
  return new Response('Workspace service unavailable',{status:503,headers:{'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-workspace-gateway':'space-binding-unavailable'}});
}
function workspaceUpstreamRequest(request,pathname){
  const url=new URL(request.url);url.pathname=pathname;
  return new Request(url,{method:request.method,headers:request.headers,body:['GET','HEAD'].includes(request.method)?undefined:request.body,redirect:request.redirect});
}
function rewriteWorkspaceShellAssets(response){
  const rewrite=(element,name)=>{const value=element.getAttribute(name)||'';for(const asset of WORKSPACE_ASSETS){const rootPath=`/${asset}`;if(value===rootPath||value.startsWith(`${rootPath}?`)){element.setAttribute(name,`${WORKSPACE_ASSET_PREFIX}${asset}${value.slice(rootPath.length)}`);break}}};
  return new HTMLRewriter().on('link[href]',{element:e=>rewrite(e,'href')}).on('script[src]',{element:e=>rewrite(e,'src')}).transform(response);
}
function safeWorkspaceReturnTo(value){
  try{const target=new URL(String(value||''));target.hash='';if(target.origin!=='https://ekodi.kr'||!(isPublicWorkspacePath(target.pathname)||EKODIBIZ_PUBLIC_ROUTE.test(target.pathname)||isWorkspaceAdminPath(target.pathname)))return null;return target}catch{return null}
}
function workspaceAuthRedirect(request){
  const url=new URL(request.url);const returnTo=safeWorkspaceReturnTo(url.searchParams.get('return_to'));if(!returnTo)return null;
  const target=new URL('https://ekodi.kr/auth/');target.searchParams.set('site','space');target.searchParams.set('return_to',returnTo.toString());
  return new Response(null,{status:302,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-workspace-gateway':'auth-handoff'}});
}
function escapeHtml(value){return String(value||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')}
function validPublicRedirectUrl(value){
  const raw=String(value||'').trim();if(!raw)return'';
  try{const url=new URL(raw);if(!['https:','http:'].includes(url.protocol))return'';return url.toString()}catch{return''}
}
function maintenanceHtml(site){
  const title=escapeHtml(site.maintenanceTitle||site.title||CGMA_SITE.title);
  const message=escapeHtml(site.maintenanceMessage||site.message||CGMA_SITE.message);
  const redirectUrl=validPublicRedirectUrl(site.maintenanceRedirectUrl);
  const showButton=site.maintenanceDisplayType==='url'&&redirectUrl&&site.redirectMode!=='auto';
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>:root{color-scheme:light dark;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:radial-gradient(circle at top,#f3f8ff,#e9edf3 52%,#dde4ee);color:#152033}main{width:min(92vw,560px);padding:42px 28px;border:1px solid rgba(80,105,135,.18);border-radius:28px;background:rgba(255,255,255,.78);box-shadow:0 22px 70px rgba(25,50,80,.14);text-align:center;backdrop-filter:blur(16px)}.eyebrow{display:inline-flex;gap:8px;align-items:center;padding:6px 12px;border-radius:999px;background:#edf5ff;color:#35628e;font-size:13px;font-weight:700;letter-spacing:.04em}h1{margin:18px 0 10px;font-size:clamp(28px,5vw,42px);line-height:1.12;letter-spacing:-.04em}p{margin:0 auto;color:#536273;font-size:17px;line-height:1.65;word-break:keep-all}a{display:inline-flex;margin-top:26px;padding:13px 18px;border-radius:14px;background:#163454;color:#fff;text-decoration:none;font-weight:800}footer{margin-top:28px;color:#8390a1;font-size:12px}</style></head><body><main><div class="eyebrow">CGMA</div><h1>${title}</h1><p>${message}</p>${showButton?`<a href="${escapeHtml(redirectUrl)}" rel="noopener noreferrer">임시 안내 페이지 보기</a>`:''}<footer>cgma.or.kr</footer></main></body></html>`;
}
function maintenanceResponse(site,status=200){return new Response(maintenanceHtml(site),{status,headers:{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-public-site-mode':'maintenance'}})}
async function ensurePublicSiteControlSchema(env){
  if(!env?.DB)return;
  const now=new Date().toISOString();
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS public_site_controls (site_id TEXT PRIMARY KEY,workspace_id TEXT NOT NULL,domain TEXT NOT NULL UNIQUE,public_status TEXT NOT NULL DEFAULT 'maintenance',maintenance_display_type TEXT NOT NULL DEFAULT 'default',maintenance_redirect_url TEXT NOT NULL DEFAULT '',maintenance_title TEXT NOT NULL DEFAULT '현재 사이트 개발중입니다',maintenance_message TEXT NOT NULL DEFAULT '더 좋은 서비스로 준비 중입니다.',redirect_mode TEXT NOT NULL DEFAULT 'button',updated_at TEXT NOT NULL,updated_by INTEGER)`),
    env.DB.prepare(`INSERT OR IGNORE INTO public_site_controls (site_id,workspace_id,domain,public_status,maintenance_display_type,maintenance_redirect_url,maintenance_title,maintenance_message,redirect_mode,updated_at) VALUES ('cgma','cgma','cgma.or.kr','maintenance','default','','현재 사이트 개발중입니다','더 좋은 서비스로 준비 중입니다.','button',?)`).bind(now)
  ]);
}
async function readCgmaSiteControl(env){
  if(!env?.DB)return{...CGMA_SITE,publicStatus:'maintenance',maintenanceDisplayType:'default',maintenanceRedirectUrl:'',maintenanceTitle:CGMA_SITE.title,maintenanceMessage:CGMA_SITE.message,redirectMode:'button'};
  try{
    await ensurePublicSiteControlSchema(env);
    const row=await env.DB.prepare('SELECT * FROM public_site_controls WHERE site_id = ? OR domain = ? ORDER BY site_id = ? DESC LIMIT 1').bind('cgma','cgma.or.kr','cgma').first();
    return{...CGMA_SITE,publicStatus:row?.public_status||'maintenance',maintenanceDisplayType:row?.maintenance_display_type||'default',maintenanceRedirectUrl:row?.maintenance_redirect_url||'',maintenanceTitle:row?.maintenance_title||CGMA_SITE.title,maintenanceMessage:row?.maintenance_message||CGMA_SITE.message,redirectMode:row?.redirect_mode||'button'};
  }catch(error){
    console.error('CGMA public site control fallback',error);
    return{...CGMA_SITE,publicStatus:'maintenance',maintenanceDisplayType:'default',maintenanceRedirectUrl:'',maintenanceTitle:CGMA_SITE.title,maintenanceMessage:CGMA_SITE.message,redirectMode:'button'};
  }
}
// Owner decision 2026-10-20 (and amendment 2026-09-03 v1.5.2): cgma.or.kr is the
// representative public address. When its traffic reaches this worker, serve the
// CGMA surface under cgma.or.kr instead of redirecting visitors to ekodi.kr/cgma.
const CGMA_PUBLIC_ORIGIN='https://cgma.or.kr';
const CGMA_PAGES_ORIGIN='https://cheonggye-market.pages.dev';
export function cgmaPublicUpstreamUrl(requestUrl){
  const source=new URL(requestUrl);
  const target=new URL(source.pathname||'/',CGMA_PAGES_ORIGIN);
  target.search=source.search;
  return target;
}
export function cgmaPublicLocation(location){
  if(!location)return location;
  try{
    const target=new URL(location,CGMA_PAGES_ORIGIN);
    if(target.origin!==CGMA_PAGES_ORIGIN)return location;
    return new URL(target.pathname+target.search+target.hash,CGMA_PUBLIC_ORIGIN).toString();
  }catch{return location;}
}
function cgmaApexRedirect(request){
  const source=new URL(request.url);
  const target=new URL(source.pathname||'/',CGMA_PUBLIC_ORIGIN);
  target.search=source.search;
  return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-public-site-mode':'public-apex-redirect'}});
}
async function cgmaPublicPassthrough(request,fetchImpl=fetch){
  const method=request.method.toUpperCase();
  const headers=new Headers(request.headers);
  headers.delete('host');
  headers.set('x-forwarded-host',new URL(request.url).host);
  const upstream=await fetchImpl(new Request(cgmaPublicUpstreamUrl(request.url),{
    method,headers,redirect:'manual',
    body:['GET','HEAD'].includes(method)?undefined:request.body,
    ...(!['GET','HEAD'].includes(method)&&request.body?{duplex:'half'}:{})
  }));
  const responseHeaders=new Headers(upstream.headers);
  const location=responseHeaders.get('location');
  if(location)responseHeaders.set('location',cgmaPublicLocation(location));
  responseHeaders.set('x-ekodi-public-site-mode','public-passthrough');
  responseHeaders.set('x-content-type-options','nosniff');
  return new Response(method==='HEAD'?null:upstream.body,{status:upstream.status,statusText:upstream.statusText,headers:responseHeaders});
}
// CGMA public gateway keeps its native footer and adopts only the shared
// read-only visit-summary module. Never inject it into private/admin surfaces.
function injectCgmaFooterTraffic(response, request){
  const path=new URL(request.url).pathname;
  if(request.method!=='GET'||response.status!==200||!String(response.headers.get('content-type')||'').toLowerCase().includes('text/html'))return response;
  if(typeof HTMLRewriter==='undefined')return response; // Node contract tests have no Worker HTMLRewriter
  if(/^\/(?:admin|auth|api)(?:\/|$)/i.test(path)||/^\/cgma\/(?:admin|auth|api)(?:\/|$)/i.test(path))return response;
  return new HTMLRewriter()
    .on('html',{element:e=>e.setAttribute('data-ekodi-shell-surface','public')})
    .on('body',{element:e=>e.append('<script src="https://ekodi.kr/shell/native-visit-beacon.js" defer></script><script src="https://ekodi.kr/shell/user-ui-footer.js" defer></script>',{html:true})})
    .transform(response);
}
export async function routeCgmaPublic(request,env,fetchImpl=fetch){
  if(new URL(request.url).hostname.toLowerCase()==='www.cgma.or.kr')return cgmaApexRedirect(request);
  const site=await readCgmaSiteControl(env);
  if(site.publicStatus!=='maintenance')return injectCgmaFooterTraffic(await cgmaPublicPassthrough(request,fetchImpl),request);
  if(!['GET','HEAD'].includes(request.method.toUpperCase()))return new Response(JSON.stringify({error:'site_maintenance'}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-public-site-mode':'maintenance'}});
  const redirectUrl=validPublicRedirectUrl(site.maintenanceRedirectUrl);
  if(site.maintenanceDisplayType==='url'&&redirectUrl&&site.redirectMode==='auto')return new Response(null,{status:302,headers:{location:redirectUrl,'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-public-site-mode':'maintenance-auto-redirect'}});
  return maintenanceResponse(site);
}
async function routeWorkspaceAsset(request,env){
  if(!env?.SPACE?.fetch)return workspaceServiceUnavailable();
  const url=new URL(request.url);const asset=url.pathname.slice(WORKSPACE_ASSET_PREFIX.length);if(!WORKSPACE_ASSETS.has(asset))return new Response('Not Found',{status:404,headers:{'cache-control':'no-store'}});
  const upstream=await env.SPACE.fetch(workspaceUpstreamRequest(request,`/${asset}`));const routed=new Response(upstream.body,upstream);routed.headers.set('x-ekodi-workspace-gateway','space-service-binding');return routed;
}
async function routeEkodiBizAsset(request,env){
  if(!env?.EKODIBIZ?.fetch)return workspaceServiceUnavailable();const url=new URL(request.url);const asset=url.pathname.slice(EKODIBIZ_ASSET_PREFIX.length);if(!EKODIBIZ_ASSETS.has(asset))return new Response('Not Found',{status:404});
  const upstream=await env.EKODIBIZ.fetch(workspaceUpstreamRequest(request,`/${asset}`));const out=new Response(upstream.body,upstream);out.headers.set('x-ekodi-workspace-gateway','ekodibiz-service-binding');return out;
}
async function routeEkodiBizPublic(request,env){
  if(!env?.EKODIBIZ?.fetch)return workspaceServiceUnavailable();const upstream=await env.EKODIBIZ.fetch(workspaceUpstreamRequest(request,'/'));const routed=new Response(upstream.body,upstream);routed.headers.set('x-ekodi-workspace-gateway','ekodibiz-service-binding');
  // LIVE-PROGRAM-BIZ-001: 마이페이지 「사이트관리 › 방송설정」이 같은 주소의 방송 준비실을 틀로 연다. 이 화면이 막고 있으면 틀 안의 카메라·마이크도 켜지지 않는다.
  if(new URL(request.url).searchParams.get('view')==='my')routed.headers.set('permissions-policy','camera=(self), microphone=(self), display-capture=(self), geolocation=()');
  const rewrite=(element,name)=>{const v=element.getAttribute(name)||'';for(const asset of EKODIBIZ_ASSETS){const rootPath=`/${asset}`;if(v===rootPath||v.startsWith(`${rootPath}?`)){element.setAttribute(name,EKODIBIZ_ASSET_PREFIX+asset+v.slice(rootPath.length));break}}};const rewritten=new HTMLRewriter().on('link[href]',{element:e=>rewrite(e,'href')}).on('script[src]',{element:e=>rewrite(e,'src')}).transform(routed);return injectEkodiProgressiveHome(injectEkodiTenantReadability(rewritten));
}
async function routeEkodiBizApi(request,env){
  if(!env?.EKODIBIZ?.fetch)return workspaceServiceUnavailable();
  const url=new URL(request.url);const suffix=url.pathname.slice('/ekodibiz'.length);
  const upstream=await env.EKODIBIZ.fetch(workspaceUpstreamRequest(request,suffix));const routed=new Response(upstream.body,upstream);routed.headers.set('x-ekodi-workspace-gateway','ekodibiz-service-binding');return routed;
}
async function routeDeploymentProbe(request,env){
  if(!env?.SPACE?.fetch)return workspaceServiceUnavailable();
  const upstream=await env.SPACE.fetch(workspaceUpstreamRequest(request,'/'));const routed=new Response(upstream.body,upstream);routed.headers.set('x-ekodi-workspace-gateway','space-service-binding');
  return injectEkodiShell(rewriteWorkspaceShellAssets(routed),'space','workspace');
}
// 2026-12-28 회장 지시: 상인회 사이트(/cgma)에는 청계잇다·청계패스 안내를 넣지 않는다. 자동 안내 삽입을 없앴다.
// Keep both public BBQ pages on one native Shell/auth initialization path.
// Bind the exception to the verified SPACE route and exact public pathname:
// other stores, services and /bbqcg/admin retain their current authority flow.
export function isBbqcgChromePublicRoute(pathname,upstreamRoute){
  const path=String(pathname||'').replace(/\/+$/,'')||'/';
  return (path==='/bbqcg'&&upstreamRoute==='space-storefront')||
    (path==='/bbqcg/service-guide'&&upstreamRoute==='bbqcg-service-guide')||
    (path==='/bbqcg/order'&&upstreamRoute==='bbqcg-qr-order');
}
const HOMEPAGE_AI_REFRESH_PATH=/^\/hp-[a-z0-9]{8}\/ai-refresh$/;
const CHURCH_PREVIEW_HERO_PATH=/^\/churches\/preview\/ch-[abcdefghijkmnpqrstuvwxyz23456789]{10}\/hero$/;
async function routePublicWorkspace(request,env){
  if(!env?.SPACE?.fetch)return workspaceServiceUnavailable();
  const workspacePath=new URL(request.url).pathname;
  const progressiveHome=isWorkspaceProgressiveHome(workspacePath);
  const finalize=response=>response;
  const upstream=await env.SPACE.fetch(request);const routed=new Response(upstream.body,upstream);routed.headers.set('x-ekodi-workspace-gateway','space-service-binding');
  if(isBbqcgChromePublicRoute(workspacePath,routed.headers.get('x-ekodi-route'))){
    routed.headers.set('x-ekodi-public-surface','customer-storefront');
    return finalize(injectEkodiShell(routed,'space','public',{existingHeader:true,contextKind:'public'}));
  }
  // 2026-12-25 owner: a subscribed customer homepage is the customer's own site — no 'Space' workspace bar,
  // no EKODI workspace chrome. The page keeps its own footer (the footer-traffic guarantee still applies).
  if(routed.headers.get('x-ekodi-route')==='space-homepage-subscription'){routed.headers.set('x-ekodi-public-surface','customer-homepage-site');return routed;}
  if(routed.headers.get('x-ekodi-route')==='space-storefront'){routed.headers.set('x-ekodi-public-surface','customer-storefront');const branded=injectEkodiTenantReadability(routed);return finalize(progressiveHome?injectEkodiProgressiveHome(branded):branded);}
  if(routed.headers.get('x-ekodi-independent-site')==='true'){
    routed.headers.set('x-ekodi-public-surface','independent-workspace-site');
    const branded=injectEkodiTenantReadability(routed);
    return finalize(progressiveHome?injectEkodiProgressiveHome(branded):branded);
  }
  const upstreamSurface=String(routed.headers.get('x-ekodi-surface')||routed.headers.get('x-ekodi-user-ui-surface')||'').trim().toLowerCase();
  if(upstreamSurface==='public'){
    routed.headers.set('x-ekodi-public-surface','workspace-public-site');
    return finalize(progressiveHome?injectEkodiProgressiveHome(routed):routed);
  }
  if(routed.headers.get('x-ekodi-route')==='space-organization'){
    routed.headers.set('x-ekodi-public-surface','organization-public-site');
    return finalize(injectEkodiShell(rewriteWorkspaceShellAssets(routed),'space','public',{progressiveHome,contextKind:'public',existingHeader:true}));
  }
  return finalize(injectEkodiShell(rewriteWorkspaceShellAssets(routed),'space','workspace',{progressiveHome,contextKind:'workspace'}));
}

function isEkodiMissionSpacePath(pathname){
  const raw=String(pathname||'').toLowerCase();
  const path=raw.length>1?raw.replace(/\/+$/,''):raw;
  const prefix=isMissionCanonicalPath(path)?'/mission':EKODIMISSION_APEX_PREFIX;
  if(path!==prefix&&!path.startsWith(prefix+'/'))return false;
  // The dedicated Mission LIVE viewer is directly owned by SPACE on the new path.
  if(path===prefix+'/live/admin'||path.startsWith(prefix+'/live/admin/'))return false;
  if(prefix!== '/mission'&&(path===prefix+'/live'||path.startsWith(prefix+'/live/')))return false;
  if(path===prefix+'/admin'||path.startsWith(prefix+'/admin/'))return false;
  return true;
}
async function routeEkodiMissionSpace(request,env){
  if(!env?.SPACE?.fetch)return workspaceServiceUnavailable();
  const upstream=await env.SPACE.fetch(request);
  const routed=new Response(upstream.body,upstream);
  routed.headers.set('x-ekodi-workspace-gateway','space-service-binding');
  if(routed.headers.get('x-ekodi-independent-site')==='true'){
    routed.headers.set('x-ekodi-public-surface','independent-workspace-site');
    return projectChristmasHomepage(injectEkodiTenantReadability(routed,{operatingSpace:false}),request,'mission');
  }
  return routed;
}

async function routeTaxFinance(request,env,ctx){
  if(env?.FINANCE?.fetch){
    try{
      const response=await env.FINANCE.fetch(request);
      const routed=new Response(response.body,response);
      routed.headers.set('x-ekodi-tax-data-route','finance-service-binding');
      return routed;
    }catch{}
  }
  const response=await financeEntryWorker.fetch(request,env,ctx);
  const fallback=new Response(response.body,response);
  fallback.headers.set('x-ekodi-tax-data-route','local-finance-fallback');
  return fallback;
}

function taxApexInternalRequest(request,pathname){const target=new URL(request.url);target.pathname=pathname;return new Request(target.toString(),request);}
async function routeTaxPortalApex(request,env,ctx){
  const url=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method))return null;
  if(!(url.pathname===TAX_APEX_PREFIX||url.pathname===`${TAX_APEX_PREFIX}/`||url.pathname.startsWith(`${TAX_APEX_PREFIX}/`)))return null;
  const internalPath=(url.pathname===TAX_APEX_PREFIX||url.pathname===`${TAX_APEX_PREFIX}/`)?'/':url.pathname.slice(TAX_APEX_PREFIX.length);
  const portal=taxPortalWorker.fetch(taxApexInternalRequest(request,internalPath),env,ctx);
  if(!portal)return null;
  let routed=portal;
  if(internalPath==='/tax-portal.js'){const withFallback=await injectTaxLocalFallback(routed);const withLedger=await injectTaxHometaxLedger(withFallback);routed=await injectTaxBusinessRegistry(withLedger);}
  const response=new Response(routed.body,routed);response.headers.set('x-ekodi-route','tax-apex');return response;
}

function internalHostRequest(request,host,pathname){
  const target=new URL(request.url);target.hostname=host;target.pathname=pathname;return new Request(target,{method:request.method,headers:request.headers,body:['GET','HEAD'].includes(request.method)?undefined:request.body,redirect:request.redirect});
}
async function routeMessengerApex(request,env,ctx){const url=new URL(request.url);if(request.method!=='GET'||!(url.pathname==='/messenger'||url.pathname.startsWith('/messenger/')))return null;const inner=url.pathname==='/messenger'?'/' : url.pathname.slice('/messenger'.length)||'/';if(inner==='/'||inner==='/index.html')return injectEkodiShell(await withReleaseMarker(messengerUserPage()),'messenger');if(inner==='/messenger-ui.js')return messengerUiScript();if(inner==='/app.js')return legacyPlatformRouter.fetch(internalHostRequest(request,MESSENGER_HOST,'/app.js'),env,ctx);return null;}
export async function routeInvestApex(request,env,ctx){
  const url=new URL(request.url);
  if(!['GET','HEAD'].includes(request.method)||!(url.pathname==='/invest'||url.pathname.startsWith('/invest/')))return null;
  const inner=(url.pathname==='/invest'?'/' : url.pathname.slice('/invest'.length)||'/').replace(/\/+$/,'')||'/';
  // Private Invest has its own canonical path under the public Invest mount.
  // Route it BEFORE the public analysis fallback; asset/API responses retain the
  // owner gate and no-store headers from investMyRoute.
  if(inner==='/my'||inner.startsWith('/my/')){
    if(!env?.MY?.fetch)return new Response(null,{status:503,headers:{'cache-control':'private, no-store'}});
    return env.MY.fetch(request);
  }
  if(inner==='/'||inner==='/index.html')return injectEkodiShell(investIntroPage(),'invest');
  if(inner==='/analysis')return injectEkodiShell(investAnalysisPage(),'invest');
  if(inner==='/analysis.js')return investAnalysisScript();
  if(inner==='/personal'){const target=new URL('/invest/my',request.url);return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store'}})}
  if(inner==='/admin'||inner.startsWith('/assets/'))return null;
  // Legacy scripts are served only as compatibility assets; not rendered as the public entry.
  if(inner==='/invest-ui.js')return investUiScript();
  if(inner==='/invest-subject-ui.js')return investSubjectUiScript();
  if(inner==='/app.js')return legacyPlatformRouter.fetch(internalHostRequest(request,INVEST_HOST,'/app.js'),env,ctx);
  // All other public Invest pages converge to the authenticated, non-personal analysis gate.
  const target=new URL('/invest/analysis',request.url);
  return new Response(null,{status:302,headers:{location:target.toString(),'cache-control':'private, no-store','x-ekodi-invest-gate':'member-analysis'}});
}
function routeMailApex(request){const url=new URL(request.url);if(request.method!=='GET')return null;if(url.pathname==='/mail'||url.pathname==='/mail/')return injectEkodiShell(mailUserPage(),'mail');if(url.pathname==='/mail/admin'||url.pathname==='/mail/admin/')return injectEkodiShell(mailAdminPage(),'mail','admin');if(url.pathname==='/mail/admin/overview'||url.pathname==='/mail/admin/overview/')return injectEkodiShell(mailAdminPage(),'mail','admin');return null;}

async function withReleaseMarker(response){
  const text=await response.text();
  return new Response(text.replace('</body>','<!-- FUNCTIONAL BETA release compatibility marker; not user-visible --></body>'),{status:response.status,statusText:response.statusText,headers:response.headers});
}
async function withInvestSubjectScript(response){
  const text=await response.text();
  const marker='<script src="/invest/invest-ui.js" defer></script>';
  const patched=text.replace(marker,'<script src="/invest/invest-subject-ui.js" defer></script>'+marker);
  return new Response(patched,{status:response.status,statusText:response.statusText,headers:response.headers});
}

const LEGACY_OPERATING_SPACE_ROOTS=new Set(['ekodichurch','ekodimission']);
function legacyOperatingSpacePath(pathname){const first=String(pathname||'').split('/').filter(Boolean)[0]?.toLowerCase()||'';return LEGACY_OPERATING_SPACE_ROOTS.has(first);}
async function ensureLegacyOperatingSpaceMarker(response,includeBody=true){
  if(!response)return response;
  const contentType=String(response.headers.get('content-type')||'').toLowerCase();
  if(!contentType.includes('text/html'))return response;
  const headers=new Headers(response.headers);
  headers.set('x-ekodi-operating-space-label','v1');
  void includeBody;
  const marked=new Response(response.body,{status:response.status,statusText:response.statusText,headers});
  // Activity-time points (#6739): tenant readability returns early for pages
  // that are already readable, so start presence here for every legacy space
  // page. Module scripts are evaluated once even if also injected elsewhere.
  if(typeof HTMLRewriter!=='function')return marked;
  marked.headers.set('x-ekodi-points-boot','v1');
  return new HTMLRewriter().on('head',{element(el){el.append('<script type="module" src="/points-presence-boot.js" data-ekodi-points-boot="router-v1"></script>',{html:true});}}).transform(marked);
}

const LEGACY_ADMIN_HOSTS=new Set(['admin.ekodi.kr','admin.biz.ekodi.kr','admin.church.ekodi.kr','admin.lab.ekodi.kr','admin.trade.ekodi.kr']);
const LEGACY_ADMIN_PATHS=Object.freeze({books:'books',community:'community',work:'work',business:'organization',publishing:'books',energy:'life-ai',journal:'common-services',experience:'campus'});
function legacySurfaceRedirect(request){const url=new URL(request.url),host=url.hostname.toLowerCase();if(!['GET','HEAD'].includes(request.method))return null;if(!LEGACY_ADMIN_HOSTS.has(host))return null;const target=new URL(request.url);target.hostname='ekodi.kr';const key=url.pathname.split('/').filter(Boolean)[0]||'';if(url.pathname==='/'||url.pathname==='/admin'||url.pathname==='/admin/')target.pathname='/admin/';else if(/\.(?:js|css|cmd|json|map|svg|png|webp|ico)$/i.test(url.pathname)||url.pathname.startsWith('/api/')||url.pathname==='/auth/start')target.pathname=`/admin${url.pathname}`;else{target.pathname='/admin/';if(!target.searchParams.has('route')&&LEGACY_ADMIN_PATHS[key])target.searchParams.set('route',LEGACY_ADMIN_PATHS[key])}target.searchParams.set('source',host);return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-legacy-surface':host}})}
function legacyStoreGatewayRedirect(request,env){const url=new URL(request.url);if(resolvedHost(request,env)!==PUBLIC_HOST||!['GET','HEAD'].includes(request.method)||!/^\/stores(?:\/|$)/i.test(url.pathname))return null;const target=new URL(request.url);target.pathname=/^\/stores\/?$/i.test(url.pathname)?'/cmpmyi':url.pathname.replace(/^\/stores(?=\/|$)/i,'/cmpmyi');return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-legacy-surface':'stores'}})}

async function livePublicStatus(env,tenant){
  if(!env?.DB?.prepare)return'public';
  try{const row=await env.DB.prepare('SELECT public_status FROM public_site_controls WHERE site_id = ? LIMIT 1').bind('live-'+String(tenant?.apiTenant||'').toLowerCase()).first();return row?.public_status==='maintenance'?'maintenance':'public'}catch{return'public'}
}
function liveShell(response,surface=''){return typeof HTMLRewriter==='function'?injectEkodiShell(response,'live',surface):response}

const MALL_API_APEX_PREFIX='/ekodimall/api';
function mallApiUpstreamRequest(request){
  const source=new URL(request.url);
  const target=new URL(request.url);
  const suffix=source.pathname.slice(MALL_API_APEX_PREFIX.length);
  target.pathname=suffix.startsWith('/api/')?suffix:`/api${suffix||'/'}`;
  return new Request(target.toString(),{
    method:request.method,
    headers:request.headers,
    body:['GET','HEAD'].includes(request.method)?undefined:request.body,
    redirect:request.redirect
  });
}
async function routeMallApiApex(request,env){
  const url=new URL(request.url);
  if(!(url.pathname===MALL_API_APEX_PREFIX||url.pathname.startsWith(MALL_API_APEX_PREFIX+'/')))return null;
  if(!env?.MALL_API?.fetch)return new Response(JSON.stringify({error:'Mall API service unavailable'}),{
    status:503,
    headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-mall-api-gateway':'binding-unavailable'}
  });
  const upstream=await env.MALL_API.fetch(mallApiUpstreamRequest(request));
  const response=new Response(upstream.body,upstream);
  response.headers.set('cache-control','no-store');
  response.headers.set('x-ekodi-mall-api-gateway','service-binding-v1');
  response.headers.set('x-ekodi-canonical-path','/ekodimall/api');
  return response;
}

async function routeSeonamMediApi(request,env,ctx){
  return withPublicEdgeCache(request,ctx,async()=>{
    const admin=await handleSeonamMediAdminApi(request,env);if(admin)return admin;
    const monitor=await handleSeonamMediMonitorApi(request,env);if(monitor)return monitor;
    const civic=await handleSeonamMediCivicApi(request,env);if(civic)return civic;
    return null;
  });
}

// Workspace admin static modules (e.g. /cgma/admin/assets/*.js) are files, not admin pages: hand them to the
// Shared Site asset aliases (site-worker WORKSPACE_ADMIN_ASSET_ALIASES) instead of the workspace admin shell HTML.
const WORKSPACE_ADMIN_ASSET_PATH=/^\/[a-z0-9][a-z0-9-]*\/admin\/assets\/[a-z0-9][a-z0-9._-]*\.(?:js|css)$/i;
export function isWorkspaceAdminAssetPath(pathname){return WORKSPACE_ADMIN_ASSET_PATH.test(String(pathname||''))}
// The former BBQ customer locator is permanently retired, not an alias or redirect.
export function retiredBbqRouteResponse(request){
  const path=new URL(request.url).pathname;
  if(!/^\/bbqcheonggye(?:\/|$)/i.test(path))return null;
  return new Response(request.method==='HEAD'?null:'이 주소는 사용하지 않습니다.',{
    status:410,
    headers:{
      'content-type':'text/plain; charset=utf-8',
      'cache-control':'no-store',
      'x-robots-tag':'noindex, nofollow, noarchive',
      'x-content-type-options':'nosniff',
      'x-ekodi-route':'retired-bbq-locator',
    },
  });
}
async function routePlatform(request,env,ctx){
    const url=new URL(request.url);
    const host=resolvedHost(request,env);
    // Block legacy payment host family before legacy routing or shell fallback.
    if(host.startsWith('pay.')&&host.endsWith('.ekodi.kr'))return new Response('Gone',{status:410,headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive','x-content-type-options':'nosniff'}});
    // SITE-CHROME-UNIFY-002 (2026-12-31): /ekodicafe 공개 화면은 이름 없는 기본 틀이었다. 실제 카페 사이트(/cafe/)로 합친다.
    // 관리 주소(/ekodicafe/admin)는 그대로 쓰고, /cafe/admin 은 그 주소로 잇는다.
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)){
      const cafeTo=/^\/ekodicafe\/?$/i.test(url.pathname)?'/cafe/':/^\/cafe\/admin(?:\/[a-z0-9-]+)?\/?$/i.test(url.pathname)?url.pathname.replace(/^\/cafe/i,'/ekodicafe'):'';
      if(cafeTo)return new Response(null,{status:302,headers:{location:cafeTo+url.search,'cache-control':'no-store'}});
    }
    // SITE-COMMON-ADMIN-001 (2026-12-31): 관리 화면이 없던 에코디 사이트의 공통 관리 화면. 각 사이트 자체 관리 주소보다 먼저,
    // 등록된 메뉴 주소만 받는다(자체 관리 화면 /X/admin 은 그대로). 마이페이지 프레임(embed=my)에는 본문만.
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isCommonSiteAdminPath(url.pathname)){
      if(url.searchParams.get('embed')==='my')return workspaceAdminPage(url.pathname,{embed:true});
      return injectEkodiShell(workspaceAdminPage(url.pathname),'space','admin');
    }
    if(host===PUBLIC_HOST&&(url.pathname==='/pay'||url.pathname==='/pay/')){
      if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
      return new Response(null,{status:308,headers:{location:'https://ekodi.kr/ekodipay/','cache-control':'no-store','x-content-type-options':'nosniff'}});
    }
    // Retired short aliases must never fall through to a different workspace storefront.
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)){
      const legacySite=url.pathname.match(/^\/(ekodibooks|pgm)(\/.*)?$/i);
      if(legacySite){
        const target=new URL(request.url);
        target.pathname=(legacySite[1].toLowerCase()==='ekodibooks'?'/books':'/pyeonggongmok')+(legacySite[2]||'/');
        return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'legacy-service-canonical'}});
      }
    }
    // Exact tenant accounting notices are owned by Shared Site, not the generic
    // SPACE workspace fallback. Match before Church/Mission/CGMA/SeonamMedi routing.
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isPublicAccountingNoticePath(url.pathname))
      return legacyPlatformRouter.fetch(request,env,ctx);
    // 교회·선교회 후원 공개원장 집계(JSON)도 Shared Site가 소유한다(SPACE 기본 경로보다 먼저).
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isGivingLedgerPath(url.pathname))
      return legacyPlatformRouter.fetch(request,env,ctx);
    // 청계면상인회 정회원 수입·지출 열람 화면도 Shared Site가 소유한다(CGMA 일반 라우팅보다 먼저).
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isCgmaAccountingMemberPath(url.pathname))
      return legacyPlatformRouter.fetch(request,env,ctx);
    if(host===PUBLIC_HOST&&isFactChatPortalPath(url.pathname))return routeFactChatPortal(request,env);
    if(host===PUBLIC_HOST&&isMeritPath(url.pathname))return routeMerit(request,env);
    // EKODI-MINUTES-MODULE-001: 회의록은 사이트 관리자 화면(/{사이트}/admin/minutes)뿐이다. /minutes/ 는 최고관리자 공통모듈 화면으로 보낸다.
    // 협동조합(/jubilee·/open)은 사이트 전체 경로를 가로채므로 그보다 먼저 확인한다.
    if(host===PUBLIC_HOST&&isMinutesPagePath(url.pathname))return routeMinutesPage(request);
    if(host===PUBLIC_HOST){const cooperative=await routeCooperative(request,env);if(cooperative)return cooperative;}
    const legacySurface=legacySurfaceRedirect(request);if(legacySurface)return legacySurface;
    const legacyStores=legacyStoreGatewayRedirect(request,env);if(legacyStores)return legacyStores;
    const seonamBoard=legacySeonamBoardRedirect(request);if(seonamBoard)return seonamBoard;
    if(host===PUBLIC_HOST&&isSinglesRoute(url.pathname))return routeSinglesSurface(request,env);
    const siteBoard=await handleSiteBoardRequest(request,env);
    if(siteBoard){
      // Public greetings are user-authored plain text, not site URL markup.
      if(/^\/(?:mission|church|ekodimission|ekodichurch)\/board\/api\/christmas-2026\/messages(?:\/moderate)?\/?$/.test(url.pathname))return siteBoard;
      if(!/^\/mission\/board(?:\/|$)/.test(url.pathname)||!['GET','HEAD'].includes(request.method)||!siteBoard.ok)return siteBoard;
      const type=String(siteBoard.headers.get('content-type')||'').toLowerCase();
      if(!/(?:text\/html|application\/json)/.test(type))return siteBoard;
      const headers=new Headers(siteBoard.headers);headers.delete('content-length');headers.delete('content-encoding');
      return new Response(request.method==='HEAD'?null:missionPublicReferences(await siteBoard.text()),{status:siteBoard.status,headers});
    }
    if(host===PUBLIC_HOST&&isCgmaAiEducationPath(url.pathname))return routeCgmaAiEducation(request,env);
    if(host===PUBLIC_HOST&&isCgmaMotorFestivalPath(url.pathname))return routeCgmaMotorFestival(request,env);
    if(host===PUBLIC_HOST&&isCgmaEdocSignPath(url.pathname))return routeCgmaEdocSign(request,env);
    if(host===PUBLIC_HOST&&isCgmaCheckinPath(url.pathname))return routeCgmaCheckin(request,env);
    if(host===PUBLIC_HOST&&isCgmaMyPath(url.pathname))return routeCgmaMy(request,env,ctx);
    // 국무회의 이력·실시간(공개): 페이지는 공통 헤더·푸터(방문통계 포함)를 입히고, API·자산은 그대로 돌려준다.
    if(host===PUBLIC_HOST&&isCabinetCouncilPath(url.pathname)){const cabinet=await routeCabinetCouncil(request,env,ctx);return injectEkodiShell(cabinet,'ekodi','public');}
    // 에코디정책(#12258, 공개·읽기 전용): 정책 화면에는 공통 헤더·푸터(방문통계 포함)를 입히고 API·자산은 그대로 돌려준다.
    if(host===PUBLIC_HOST&&isEkodiPolicyPath(url.pathname)){const policy=await routeEkodiPolicy(request,env,ctx);return injectEkodiShell(policy,'ekodi','public');}
    // 모두의 AI 대응 진행현황·지역교육(공개, 읽기 전용): 공통 헤더·푸터(방문통계 포함)를 입힌다.
    if(host===PUBLIC_HOST&&isModuAiStatusPath(url.pathname)){const moduAi=await routeModuAiStatus(request);return injectEkodiShell(moduAi,'ekodi','public');}
    // 에코디 4기둥 사역지표(공개, 익명 집계만): 공통 헤더·푸터(방문통계 포함)를 입힌다.
    // 공통 QR 출석체크(EKODI-PRESENCE-QR-001): 회원 체크인·관리자 QR 화면. 출석 데이터는 Presence API가 권한을 검증한다.
    if(host===PUBLIC_HOST&&isCheckinPath(url.pathname))return routeCheckin(request);
    // 매장 QR 출퇴근(STORE-STAFF-CLOCK-001): 직원 휴대폰 화면. 기록과 권한은 데이터베이스 함수가 확인한다.
    if(host===PUBLIC_HOST&&isStoreClockPath(url.pathname))return routeStoreClock(request);
    // 테이블 QR 주문 접수(STORE-TABLE-ORDERS-001): 매장 화면. 권한은 데이터베이스 함수가 확인한다.
    if(host===PUBLIC_HOST&&isStoreTableOrdersPath(url.pathname))return routeStoreTableOrders(request);
    // BBQ 전용 마케팅 화면은 마이페이지 사이트관리 탭 하나다(전에는 이 주소가 다른 매장의 공통 페이지를 열었다).
    if(host===PUBLIC_HOST&&/^\/bbqcg\/marketing\/?$/i.test(url.pathname)&&['GET','HEAD'].includes(request.method))return new Response(null,{status:302,headers:{location:'https://ekodi.kr/bbqcg/?view=my&tab=site&admin=marketing','cache-control':'no-store','x-content-type-options':'nosniff'}});
    // 에코디헌법(공개·읽기 전용): 쉬운 헌법, 헌법AI 안내, 사이트별 적용 현황. 공통 헤더·푸터(방문통계 포함)를 입힌다.
    if(host===PUBLIC_HOST&&isConstitutionPath(url.pathname)){const constitution=await routeConstitution(request,env);return injectEkodiShell(constitution,'ekodi','public');}
    if(host===PUBLIC_HOST&&isPillarsPath(url.pathname)){const pillars=await routePillars(request);return injectEkodiShell(pillars,'ekodi','public');}
    // EKODI-CHURCHES-007: private church previews bypass the shared shell so no shared markup, script or metadata is added.
    if(host===PUBLIC_HOST&&CHURCH_PREVIEW_HERO_PATH.test(url.pathname)&&['GET','HEAD'].includes(request.method)){if(!env?.SPACE?.fetch)return workspaceServiceUnavailable();return env.SPACE.fetch(request);}
    if(host===PUBLIC_HOST&&isChurchPreviewPath(url.pathname))return routeChurchPreview(request);
    if(host===PUBLIC_HOST&&isChurchesPath(url.pathname)){const churches=await routeChurches(request);return injectEkodiShell(churches,'ekodi','public');}
    // 에코디통계(공개 통계는 비로그인, 업로드 분석은 저장하지 않음): 공통 헤더·푸터(방문통계 포함)를 입힌다.
    if(host===PUBLIC_HOST&&isStatsPath(url.pathname)){const stats=await routeStats(request,env,ctx);return injectEkodiShell(stats,'ekodi','public');}
    // EKODI-PHOTO-001: 에코디사진 관리 화면과 공유 앨범. 화면·자산은 My EKODI 워커(/my/photos)를 그대로 쓴다(새 워커·하위도메인 없음).
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&/^\/photos(?:\/|\/a\/[0-9a-f]{48}\/?)?$/.test(url.pathname)){if(!env?.MY?.fetch)return new Response('My EKODI unavailable',{status:503,headers:{'cache-control':'no-store'}});const inner=new URL(request.url);inner.pathname=url.pathname.startsWith('/photos/a/')?'/my/photos/album':'/my/photos/';const page=await env.MY.fetch(new Request(inner.toString(),request));const headers=new Headers(page.headers);headers.set('cache-control','no-store');headers.set('referrer-policy','no-referrer');headers.set('x-robots-tag','noindex, nofollow, noarchive');headers.set('x-ekodi-route','photo');return new Response(page.body,{status:page.status,statusText:page.statusText,headers})}
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&['/my/photos','/my/photos/'].includes(url.pathname))return new Response(null,{status:308,headers:{location:'https://ekodi.kr/photos'+url.search,'cache-control':'no-store','x-ekodi-route':'photo-canonical'}});
    // 에코디 트렌드(공개 트렌드는 비로그인, 관측·해석·예측 분리, 미연동 출처는 미연동 표시): 공통 헤더·푸터(방문통계 포함)를 입힌다.
    if(host===PUBLIC_HOST&&isTrendPath(url.pathname)){const trend=await routeTrend(request,env,ctx);return injectEkodiShell(trend,'ekodi','public');}
    // 에코디입시(공개·읽기 전용 대학입시 길잡이, 목포대부터): 공통 푸터(방문통계 포함)와 로그인 표시를 입힌다.
    if(host===PUBLIC_HOST&&isAdmissionPath(url.pathname)){const admission=await routeAdmission(request);return injectEkodiShell(admission,'ekodi','public');}
    if(host===PUBLIC_HOST&&url.pathname.startsWith(MALL_API_APEX_PREFIX)){const mallApi=await routeMallApiApex(request,env);if(mallApi)return mallApi;}
    if((host===PUBLIC_HOST||SEONAMMEDI_HOSTS.has(host))&&url.pathname.startsWith('/api/seonammedi/')){const seonamApi=await routeSeonamMediApi(request,env,ctx);if(seonamApi)return seonamApi;}
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isDeletedSeonamPath(url.pathname))return deletedSeonamResponse();
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isSeonamMediPath(url.pathname))return routeSeonamMediStatic(request,env);
    if(SEONAMMEDI_HOSTS.has(host)&&['GET','HEAD'].includes(request.method))return routeSeonamMediDomain(request,env);
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isPyeonggongmokPath(url.pathname))return routePyeonggongmokStatic(request,env);
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isCgmurrcStaticPath(url.pathname))return routeCgmurrcStatic(request,env);
    if(host===PUBLIC_HOST){const raon=await routeRaonsiuteoPublic(request,env,{host});if(raon)return raon;}
    if(host===PUBLIC_HOST&&(url.pathname==='/api/finance'||url.pathname.startsWith('/api/finance/')))return routeTaxFinance(request,env,ctx);
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)){const adminTarget=legacyAdminAliasTarget(url.pathname);if(adminTarget){const target=new URL(request.url);target.pathname=adminTarget;return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'admin-canonical-handoff'}})}}
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)){
      if(url.pathname==='/tenant-live-church.css')return churchLiveCss();
      if(url.pathname==='/tenant-live-church.js')return churchLiveScript();
      const cameraPair=url.pathname.match(/^\/live\/c\/([A-Za-z0-9_-]{8,80})\/?$/);if(cameraPair)return managementCameraPage(cameraPair[1]);
      // EKODI-MAIL-HUB-CONTACTS-PATH-001 (2026-12-23): 주소록은 최고관리자 전용 업무함 아래(ekodi.kr/mail/contacts/)로.
      // 화면·자산은 My EKODI 워커의 /my/contacts 그대로 쓰고, 옛 주소(/my/contacts/)는 새 주소로 넘긴다(검색어·#위치 유지).
      if(url.pathname==='/my/contacts'||url.pathname==='/my/contacts/'||url.pathname==='/my/contacts/index.html'){const target=new URL(request.url);target.pathname='/mail/contacts/';return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'mail-contacts-moved'}})}
      if(url.pathname==='/mail/contacts'||url.pathname==='/mail/contacts/'){if(!env?.MY?.fetch)return new Response('My EKODI unavailable',{status:503,headers:{'cache-control':'no-store'}});const inner=new URL(request.url);inner.pathname='/my/contacts/';const page=await env.MY.fetch(new Request(inner.toString(),request));const headers=new Headers(page.headers);headers.set('cache-control','no-store');headers.set('x-ekodi-route','mail-contacts');return new Response(page.body,{status:page.status,statusText:page.statusText,headers})}
      // Short, memorable entry to the SMS trigger + EKODI SMS app download. Never a workspace slug.
      if(url.pathname==='/sms'||url.pathname.startsWith('/sms/')){const target=new URL(request.url);target.pathname='/my'+(url.pathname==='/sms'?'/sms/':url.pathname);return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'sms-short-alias'}})}
      if(url.pathname==='/live'){const target=new URL(request.url);target.pathname='/live/';return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'live-canonical-slash'}})}
      // EKODI Live's canonical Church tenant endpoint. Do not enter the legacy
      // Cloudflare Pages /ekodichurch/live/ studio or share any other tenant state.
      if(url.pathname==='/live/church'){const target=new URL(request.url);target.pathname='/live/church/';return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'live-church-canonical'}})}
      if(url.pathname==='/live/church/'||url.pathname==='/live/church/admin'||url.pathname==='/live/church/admin/'){
        const church=realtimeTenantFromPath('/ekodichurch/live/');
        if(!church||church.apiTenant!=='ekodichurch')return new Response('Church live tenant unavailable',{status:503,headers:{'cache-control':'no-store'}});
        const canonicalChurch={...church,path:'/live/church/',dedicated:false,embeddedViewer:url.pathname==='/live/church/'&&url.searchParams.get('mode')==='viewer'&&url.searchParams.get('embed')==='church-online'};
        if(url.pathname.includes('/admin'))return tenantLiveAdminPage(canonicalChurch);
        if(await livePublicStatus(env,church)==='maintenance')return liveShell(liveServiceMaintenancePage(church));
        return tenantLivePage(canonicalChurch);
      }
      // 실시간 영상채팅(영상모임): /meet/<site>/ — separate from Live broadcasts.
      if(url.pathname==='/meet'){const target=new URL(request.url);target.pathname='/meet/';return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'video-meeting-slash'}})}
      if(url.pathname==='/meet/')return meetHubPage();
      if(url.pathname.startsWith('/meet/')){
        const meetSlug=meetPathSlug(url.pathname),meetTenant=meetSlug?realtimeTenant(meetSlug):null;
        if(meetTenant){
          if(!url.pathname.endsWith('/')){const target=new URL(request.url);target.pathname=`/meet/${meetSlug}/`;return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'video-meeting-slash'}})}
          return tenantMeetPage(meetTenant,meetSlug);
        }
      }
      if(url.pathname==='/live/')return liveShell(liveServicePage({lang:url.searchParams.get('lang')==='zh'?'zh':'ko'}));
      // 위챗·中文 입구: the shared broadcast platform page, Chinese-first.
      if(url.pathname==='/wechat'){const target=new URL(request.url);target.pathname='/wechat/';return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'wechat-canonical-slash'}})}
      if(url.pathname==='/wechat/')return liveShell(liveServicePage({lang:'zh'}));
      if(url.pathname==='/live/admin'||url.pathname==='/live/admin/')return liveShell(liveServiceAdminPage(),'admin');
      if(url.pathname==='/tenant-live-admin.css')return tenantLiveAdminCss();
      if(url.pathname==='/tenant-live-admin.js')return tenantLiveAdminScript();
      const liveAdminTenant=realtimeTenantAdminFromPath(url.pathname);
      if(liveAdminTenant)return tenantLiveAdminPage(liveAdminTenant);
      const liveTenant=realtimeTenantFromPath(url.pathname);
      if(liveTenant){
        if(await livePublicStatus(env,liveTenant)==='maintenance')return liveShell(liveServiceMaintenancePage(liveTenant));
        if(!liveTenant.dedicated)return tenantLivePage(liveTenant);
      }
    }
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isChurchMemberHomePath(url.pathname))return churchMemberHomePage(request);
    // One exact shared campaign document; no new Church-wide route ownership or redirect.
    if(host===PUBLIC_HOST&&/^\/church\/christmas\/2026(?:\/cooperation(?:\/(?:join|calendar|map|proposals|sharing|stories))?\/?)?$/.test(url.pathname))return routeEkodiMissionSpace(request,env);
    if(host===PUBLIC_HOST){const guro=await routeGuroApex(request,env);if(guro)return guro;}
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)){
      const chapel261224=url.hostname==='ekodi.kr'&&chapelPage(url.pathname); if(chapel261224)return chapel261224;
      const christmas261225=url.hostname==='ekodi.kr'&&christmasWorshipPage(url.pathname,url.search); if(christmas261225)return christmas261225;
      const moved=missionPrepRedirect(url.pathname);if(moved)return moved;
      if(isMissionPrepPath(url.pathname))return missionPrepRoom(request);
      if(isSitePraisePath(url.pathname))return sitePraisePage(request);
    }
    if(host===PUBLIC_HOST&&isEkodiMissionSpacePath(url.pathname))return routeEkodiMissionSpace(request,env);
    // BRAND-SHORT-PHASE1: pilot is a direct response, never a client redirect.
    // Legacy URLs own every asset, admin form and data write until per-service E2E.
    if(host===PUBLIC_HOST){
      const brandHome=await routeNativeBrandHome(request);
      if(brandHome)return projectChristmasHomepage(brandHome,request,'church');
    }
    if(host===PUBLIC_HOST&&/^\/biz\/?$/.test(url.pathname)){
      if(!['GET','HEAD'].includes(request.method))
        return new Response('Method Not Allowed',{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store','x-robots-tag':'noindex, nofollow'}});
      const upstream=await routeEkodiBizPublic(request,env);
      if(upstream.status>=300&&upstream.status<400)
        return new Response('Brand site temporarily unavailable',{status:503,headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-ekodi-route':'brand-short-biz-upstream-redirect-rejected'}});
      if(upstream.status!==200)return upstream;
      const body=request.method==='GET'?await upstream.text():null;
      if(body!==null&&!/(?:에코디비즈|EKODIBIZ)/i.test(body))
        return new Response('Brand identity unavailable',{status:502,headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow','x-ekodi-route':'brand-short-biz-identity-guard'}});
      const headers=new Headers(upstream.headers);
      headers.delete('content-length');headers.delete('content-encoding');headers.delete('etag');headers.delete('location');
      headers.set('cache-control','no-store');headers.set('x-robots-tag','noindex, follow');
      headers.set('x-ekodi-route','brand-short-native-biz-home-pilot');
      headers.set('x-ekodi-owner-brand','ekodibiz');
      return new Response(body,{status:200,headers});
    }

    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&(url.pathname==='/work/admin'||url.pathname.startsWith('/work/admin/'))){
      const internal=new URL(request.url);
      const suffix=url.pathname.slice('/work/admin'.length);
      internal.pathname=`/admin/content/work${suffix}`;
      const upstream=await legacyPlatformRouter.fetch(new Request(internal.toString(),{method:request.method,headers:request.headers,redirect:'manual'}),env,ctx);
      const response=new Response(upstream.body,upstream);
      response.headers.set('x-ekodi-canonical-service-admin','work');
      response.headers.set('x-ekodi-canonical-path','/work/admin');
      response.headers.set('cache-control','no-store');
      return response;
    }
    if(host===PUBLIC_HOST&&/^\/ekodibiz\/invest(?:\/|$)/i.test(url.pathname)){
      if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:410,headers:{'cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive'}});
      return new Response(null,{status:308,headers:{location:new URL('/ekodibiz',request.url).toString(),'cache-control':'no-store','x-robots-tag':'noindex, nofollow, noarchive'}});
    }
    // SITE-AI-TOOLS-ADMIN-ROUTE-001: This site-owned settings page
    // needs the shared authenticated tenant-admin shell. The region/lab public
    // roots and all other dedicated admin pages keep their canonical owners.
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&
      (url.pathname==='/cgconnect/admin/services'||url.pathname==='/cgconnect/admin/services/')){
      return injectEkodiShell(workspaceAdminPage(url.pathname),'space','admin');
    }
    const canonical=await routeCanonicalSurface(request,env,{legacyFetch:next=>legacyPlatformRouter.fetch(next,env,ctx)});
    if(canonical)return canonical;
    // CONTROL-CANONICAL-URL-001: one visible Control address. The browser keeps query and hash.
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&(url.pathname==='/control'||url.pathname==='/control/')){
      return new Response(null,{status:308,headers:{location:`https://ekodi.kr/admin/control${url.search}`,
        'cache-control':'no-store','x-content-type-options':'nosniff','x-robots-tag':'noindex, nofollow, noarchive',
        'x-ekodi-canonical-surface':'control','x-ekodi-route':'control-surface'}});
    }
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&(['/control.css','/control.js'].includes(url.pathname))){
      const response=await legacyPlatformRouter.fetch(request,env,ctx);
      const out=new Response(response.body,response);
      out.headers.set('x-ekodi-canonical-surface','control');
      out.headers.set('x-ekodi-route','control-surface');
      out.headers.set('cache-control','no-store');
      out.headers.set('x-robots-tag','noindex, nofollow, noarchive');
      return out;
    }

    if(CGMA_HOSTS.has(host))return routeCgmaPublic(request,env);

    if(host===PUBLIC_HOST){
      // Dedicated AI-agency /admin alias is not a generic workspace administrator.
      const agencyAdminLegacy=legacyAgencyAdminRedirect(request);
      if(agencyAdminLegacy)return agencyAdminLegacy;
      if(isSeasonalOperationsPath(url.pathname))return seasonalOperationsResponse(request,env);
      if(isSeasonalPortalPath(url.pathname))return seasonalPortalResponse(request);
      if(['GET','HEAD'].includes(request.method)&&isStorePosAgentDownloadPath(url.pathname))return storePosAgentDownload(request);
      if(['GET','HEAD'].includes(request.method)&&isCgmaRoot(url.pathname)){const legacyResponse=await legacyPlatformRouter.fetch(request,env,ctx);return injectCgmaFooterTraffic(injectEkodiProgressiveHome(injectEkodiTenantReadability(legacyResponse)),request);}
      const mailApex=routeMailApex(request);if(mailApex)return mailApex;
      const messengerApex=await routeMessengerApex(request,env,ctx);if(messengerApex)return messengerApex;
      const investApex=await routeInvestApex(request,env,ctx);if(investApex)return investApex;
      const investSite=routeInvestSite(request);if(investSite)return injectEkodiShell(investSite,'invest');
      const taxPortal=await routeTaxPortalApex(request,env,ctx);if(taxPortal)return taxPortal;
      const contactResponse=await handleMailContactApi(request,env);if(contactResponse)return contactResponse;
      if(request.method==='GET'&&url.pathname==='/mail/contact')return injectEkodiShell(mailContactPage(),'mail');
      if(request.method==='GET'&&isEducatorReviewPath(url.pathname)){if(url.pathname==='/learn/review/app.js')return educatorReviewScript();if(url.pathname==='/learn/review')return Response.redirect(new URL('/learn/review/',url).toString(),301);return injectEkodiShell(educatorReviewPage(),'learn','admin');}
      if(request.method==='GET'&&isLearningPath(url.pathname)){if(url.pathname==='/learn/assets/style.css')return learningStyles();if(url.pathname==='/learn/assets/app.js')return learningScript();return injectEkodiShell(learningPage(),'learn','public');}
      const previewResponse=handlePreviewRequest(request);if(previewResponse)return previewResponse;
      if(['GET','HEAD'].includes(request.method)&&isInsurancePublicPath(url.pathname))return routeInsurancePublic(request,env);
      if(request.method==='GET'){
        if(url.pathname==='/cgconnect/region-tabs-ui.js')return regionTabsScriptResponse();
        if(url.pathname==='/cgconnect/local-region-admin-auth.js')return localRegionAdminAuthScript();
        if(url.pathname==='/cgconnect/local-region-access-admin.js')return localRegionAccessAdminScript();
        if(url.pathname==='/cgconnect/local-region-operations-admin.js')return localRegionOperationsAdminScript();
        if(url.pathname==='/cgconnect/local-region-forest-public.js')return localRegionForestPublicScript();
        if(url.pathname==='/cgconnect/local-region-forest-leaflet.js'||url.pathname==='/cgconnect/local-region-forest-leaflet.css')return localRegionForestLeafletAsset(url.pathname.endsWith('.css')?'css':'js');
        if(url.pathname==='/cgconnect/local-region-forest-admin.js')return localRegionForestAdminScript();
        if(url.pathname===CADASTRE_FRAME_PATH)return localRegionForestCadastreFrame();
        if(url.pathname===CADASTRE_FRAME_SCRIPT_PATH)return localRegionForestCadastreFrameScript();
        if(url.pathname==='/cgconnect/local-news.js')return localNewsScript();
        if(url.pathname==='/cgconnect/local-news-admin.js')return localNewsAdminScript();
        if(url.pathname==='/cgconnect/local-region-module-public.js')return localRegionModulePublicScript();
        if(url.pathname==='/cgconnect/local-region-module-admin.js')return localRegionModuleAdminScript();
        if(url.pathname==='/cgconnect/cheonggyepass-vendor-intake-ui.js')return cheonggyePassVendorIntakeScript();
        if(url.pathname==='/tenant-admin-command-home.css')return tenantAdminCommandHomeCss();
        if(url.pathname==='/tenant-admin-command-home.js')return tenantAdminCommandHomeScript();
        if(['/store-admin.css','/jadam-admin.css','/pizzamaru-admin.css','/yogurt-admin.css'].includes(url.pathname))return storeAdminCss();
        if(['/store-admin.js','/jadam-admin.js','/pizzamaru-admin.js','/yogurt-admin.js'].includes(url.pathname))return storeAdminScript();
        if(url.pathname==='/cmpmyi/admin/panel.js')return storePortfolioAdminPanelScript();
        if(url.pathname==='/cmpmyi/admin/shell.js')return storePortfolioAdminShellScript();
        if(url.pathname==='/cmpmyi/admin/today.js')return storePortfolioTodayScript();
        if(url.pathname==='/cmpmyi/admin/panel/today'||url.pathname==='/cmpmyi/admin/panel/today/')return storePortfolioTodayPage();
        const cmpmyiPanel=url.pathname.match(/^\/cmpmyi\/admin\/panel\/([a-z-]+)\/?$/i);
        if(cmpmyiPanel)return storePortfolioAdminPanelPage(cmpmyiPanel[1]);
        if(url.pathname==='/cmpmyi/admin'||url.pathname==='/cmpmyi/admin/')return injectEkodiShell(storePortfolioAdminPage(),'business','admin');
        if(url.pathname==='/cmpmyi/admin/overview'||url.pathname==='/cmpmyi/admin/overview/')return injectEkodiShell(storePortfolioAdminPage(),'business','admin');
        if(url.pathname==='/cmpmyi/admin/agent'||url.pathname==='/cmpmyi/admin/agent/')return injectEkodiShell(storePortfolioAdminPage('agent'),'business','admin');
        if(isStoreAdminPathShape(url.pathname)){
          const storeRoute=await resolveStoreAdminRoute(url.pathname);
          if(storeRoute){
            // SITE-ADMIN-SAME-DESIGN-001: 매장 「사이트관리」 프레임(?embed=my)도 통합매장 프레임처럼 본문만 연다(전에는 프레임이 거부되어 빈 화면이었다).
            if(['cmpmyi','my'].includes(url.searchParams.get('embed')))return storeAdminPage({...storeRoute,pathname:url.pathname,embed:true});
            return injectEkodiShell(storeAdminPage({...storeRoute,pathname:url.pathname}),'business','admin');
          }
        }
        if(url.pathname==='/organization-admin.css')return organizationAdminCss();
        if(url.pathname==='/organization-admin.js')return organizationAdminScript();
        // SITE-MYPAGE-PERSONAL-001: 단체(목포노회·함무시찰회) 마이페이지 「사이트관리」 탭 프레임(?embed=my)에는 본문만.
        if(isOrganizationAdminPath(url.pathname)){if(['GET','HEAD'].includes(request.method)&&url.searchParams.get('embed')==='my')return organizationAdminPage(url.pathname,{embed:true});return injectEkodiShell(organizationAdminPage(url.pathname),'space','admin');}
        if(url.pathname==='/workspace-admin.css')return workspaceAdminCss();
        if(url.pathname==='/workspace-admin.js')return workspaceAdminScript();
        if(['GET','HEAD'].includes(request.method)&&url.pathname==='/ekodibiz-business-center.js')return businessCenterScript();
        if(['GET','HEAD'].includes(request.method)&&url.pathname==='/ekodibiz-business-center.css')return businessCenterCss();
        if(url.pathname==='/workspace-trade-admin.js')return workspaceTradeAdminScript();
        if(url.pathname==='/church-pastor-admin.js')return churchPastorAdminScript();
        if(url.pathname==='/workspace-trade-portal.css')return tradePartnerCss();
        if(url.pathname==='/workspace-trade-portal.js')return tradePartnerScript();
        if(isTradePartnerPath(url.pathname))return injectEkodiTenantReadability(tradePartnerPage());
        if(['GET','HEAD'].includes(request.method)&&isEkodiBizRefundPolicyPath(url.pathname))return ekodiBizRefundPolicyResponse({head:request.method==='HEAD'});
        {const homepageRoute=ekodiBizHomepageRoute(request,url);if(homepageRoute)return homepageRoute;}
        {const tradeProduct=tradeProductPublicRoute(url.pathname);if(tradeProduct)return injectEkodiTenantReadability(tradeProductPublicPage(tradeProduct));}
        if(/^\/cgconnect\/admin\/publishing\/?$/i.test(url.pathname))return injectEkodiShell(workspaceAdminPage(url.pathname),'space','admin');
        if(url.pathname==='/ekodi-church'||url.pathname.startsWith('/ekodi-church/')){const target=new URL(request.url);target.pathname=url.pathname.replace(/^\/ekodi-church(?=\/|$)/i,'/ekodichurch');return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff'}});}
        if(url.pathname==='/site-admin-bootstrap.js')return siteAdminBootstrapScript();
        if(url.pathname==='/admin/people/script')return personAuthorityScript();
        if(url.pathname==='/admin/people'||url.pathname==='/admin/people/')return personAuthorityPage();
        if(url.pathname==='/admin/site-admins'||url.pathname==='/admin/site-admins/')return siteAdminBootstrapPage();
        {const moved=churchWorshipEditorRedirect(url.pathname);if(moved)return moved;}
        if(isChurchPastorAdminPath(url.pathname)){if(url.searchParams.get('embed')==='my')return churchPastorAdminPage({embed:true});return injectEkodiShell(churchPastorAdminPage(),'church','admin');}
        // Canonical public/admin address migration: preserve query parameters,
        // use GET/HEAD only and never redirect vendor intake or credential APIs.
        if(['GET','HEAD'].includes(request.method)){
          const canonicalPass=legacyCheonggyePassCanonicalPath(url.pathname);
          if(canonicalPass){
            const target=new URL(request.url);target.pathname=canonicalPass;
            return new Response(null,{status:308,headers:{
              location:target.toString(),'cache-control':'no-store',
              'x-content-type-options':'nosniff','x-ekodi-route':'cgpass-legacy-handoff',
            }});
          }
        }
        const passPublic=cgpassPublicResponse(request);
        if(passPublic){
          if(url.pathname.toLowerCase().endsWith('.js'))return passPublic;
          return decorateDiscoveryResponse(injectEkodiShell(passPublic,'space','public',{contextKind:'public'}),url.pathname);
        }
        const directCommerceProgram=regionalCommerceProgramFromPath(url.pathname);
        if(directCommerceProgram){
          const region=localRegionBySlug('cheonggye');
          const page=directCommerceProgram.admin?regionalCommerceProgramAdminPage(region,directCommerceProgram.program):regionalCommerceProgramPublicPage(region,directCommerceProgram.program);
          const surface=directCommerceProgram.admin?'admin':'public';
          const response=injectEkodiShell(page,'space',surface,{contextKind:directCommerceProgram.admin?'workspace':'public'});
          return request.method==='GET'?decorateDiscoveryResponse(response,url.pathname):response;
        }
        const localRegionRoute=localRegionFromPath(url.pathname);
        if(localRegionRoute){
          const commerceProgram=regionalCommerceProgramFromLocalRoute(localRegionRoute);
          const accessAdmin=localRegionRoute.admin&&String(localRegionRoute.segments?.[1]||'').toLowerCase()==='access';
          const forestPublic=!localRegionRoute.admin&&String(localRegionRoute.segments?.[0]||'').toLowerCase()==='forest';
          const forestAdmin=localRegionRoute.admin&&String(localRegionRoute.segments?.[1]||'').toLowerCase()==='forest';
          const regionalModule=localRegionModuleFromRoute(localRegionRoute);
          const rootRoute=localRegionRoute.admin?localRegionRoute.segments.length===1:localRegionRoute.segments.length===0;
          const exactModuleRoute=Boolean(regionalModule&&(localRegionRoute.admin?localRegionRoute.segments.length===2:localRegionRoute.segments.length===1));
          const page=commerceProgram
            ?(localRegionRoute.admin?regionalCommerceProgramAdminPage(localRegionRoute.region,commerceProgram):regionalCommerceProgramPublicPage(localRegionRoute.region,commerceProgram))
            :(forestPublic?localRegionForestPublicPage(localRegionRoute.region,localRegionRoute.segments.slice(1))
              :(forestAdmin?localRegionForestAdminPage(localRegionRoute.region)
                :(accessAdmin?localRegionAccessAdminPage(localRegionRoute.region)
                  :(exactModuleRoute?(localRegionRoute.admin?localRegionModuleAdminPage(localRegionRoute.region,regionalModule):localRegionModulePublicPage(localRegionRoute.region,regionalModule))
                    :(rootRoute?(localRegionRoute.admin?localRegionAdminPage(localRegionRoute.region):localRegionPublicPage(localRegionRoute.region))
                      :localRegionNotFoundPage(localRegionRoute.region,{admin:localRegionRoute.admin,path:url.pathname}))))));
          const surface=localRegionRoute.admin?'admin':'public';
          const response=injectEkodiShell(page,'space',surface,{contextKind:localRegionRoute.admin?'workspace':'public'});
          return request.method==='GET'?decorateDiscoveryResponse(response,url.pathname):response;
        }
        if(isWorkspaceAdminAssetPath(url.pathname))return legacyPlatformRouter.fetch(request,env,ctx);
        // 상인회 전용 업무 화면은 마이페이지 탭으로(2026-12-13). 마이페이지 프레임(embed=my)에는 머리·메뉴 없이 본문만.
        // SITE-ADMIN-HUB-001: 교회·선교회 마이페이지 「관리」 탭 프레임(embed=my)에는 관리자 머리·왼쪽 메뉴 없이 본문만(권한 확인은 그대로).
        // SITE-MYPAGE-PERSONAL-001 (2026-12-19): 모든 사이트 마이페이지 「사이트관리」 탭이 그 사이트 관리 메뉴를 같은 출처 프레임(?embed=my)으로 본문만 연다(상인회는 아래 자체 인계).
        if(['GET','HEAD'].includes(request.method)&&url.searchParams.get('embed')==='my'&&/^\/(?!cgma\/)[a-z0-9][a-z0-9-]{0,60}\/admin\/[a-z0-9-]+\/?$/i.test(url.pathname)&&isWorkspaceAdminPath(url.pathname))return workspaceAdminPage(url.pathname,{embed:true});
        if(['GET','HEAD'].includes(request.method)&&url.pathname.startsWith('/cgma/admin/')){const cg=cgmaAdminHandoff(url);if(cg?.response)return cg.response;if(cg?.embed)return workspaceAdminPage(url.pathname,{embed:true});}
        if(isWorkspaceAdminPath(url.pathname))return injectEkodiShell(workspaceAdminPage(url.pathname),'space','admin');
      }
      if(['GET','HEAD'].includes(request.method)&&isEkodiIndexNowKeyPath(url.pathname))return ekodiIndexNowKeyResponse();
      if(['GET','HEAD'].includes(request.method)&&url.pathname===EKODI_PUBLIC_REGISTRY_PATH)return ekodiPublicRegistryResponse(env,{head:request.method==='HEAD'});
      if(['GET','HEAD'].includes(request.method)&&url.pathname===EKODI_DYNAMIC_SITEMAP_PATH)return ekodiDynamicSitemapResponse(env,{head:request.method==='HEAD'});
      if(['GET','HEAD'].includes(request.method)&&url.pathname===EKODI_DYNAMIC_LLMS_PATH)return ekodiDynamicLlmsResponse(env,{head:request.method==='HEAD'});
      if(['GET','HEAD'].includes(request.method)){const projectedContent=await publicDiscoveryContentResponse(request,env);if(projectedContent)return projectedContent;}
      if(['GET','HEAD'].includes(request.method)&&STORE_GATEWAY_PATHS.has(url.pathname))return storeGatewayPage(request);
      {const marketingProjection=marketingProjectionForPath(url.pathname);if(marketingProjection){const projected=await proxyCanonicalMarketing(request);if(projected)return isProjectionHome(url.pathname,marketingProjection)?injectEkodiProgressiveHome(projected):projected;}}
      if(['GET','HEAD'].includes(request.method)&&EKODIBIZ_PUBLIC_ROUTE.test(url.pathname))return routeEkodiBizPublic(request,env);
      if(url.pathname.startsWith(EKODIBIZ_API_PREFIX))return routeEkodiBizApi(request,env);
      if(['GET','HEAD'].includes(request.method)&&url.pathname.startsWith(EKODIBIZ_ASSET_PREFIX))return routeEkodiBizAsset(request,env);
      if(['GET','HEAD'].includes(request.method)&&url.pathname===DEPLOYMENT_PROBE_PATH)return routeDeploymentProbe(request,env);
      if(['GET','HEAD'].includes(request.method)&&/^\/mokpo-presbytery(?:\/|$)/.test(url.pathname)){const path=url.pathname;const policyBase='/mokpo-presbytery/mission/policy-council-2026';const isPolicyPage=path===policyBase||path===policyBase+'/';const isPolicyScript=path===policyBase+'/app.js';const viewerBase='/mokpo-presbytery/mission/viewer';const isViewerPage=path===viewerBase||path===viewerBase+'/';const isViewerScript=path===viewerBase+'/viewer.js';const isSiteScript=path==='/mokpo-presbytery/mission/site.js';const isRosterPage=path==='/mokpo-presbytery/roster'||path==='/mokpo-presbytery/roster/';const isRosterScript=path==='/mokpo-presbytery/roster/roster.js';if(!isPolicyPage&&!isPolicyScript&&!isViewerPage&&!isViewerScript&&!isSiteScript&&!isRosterPage&&!isRosterScript&&!/^\/mokpo-presbytery\/(?:mission\/?)?$/.test(path)&&path!=='/mokpo-presbytery')return new Response('Not Found',{status:404,headers:{'cache-control':'no-store'}});if(!env?.ASSETS?.fetch)return new Response('Site assets unavailable',{status:503,headers:{'cache-control':'no-store'}});const target=new URL(request.url);target.pathname=isRosterScript?'/mokpo-presbytery/roster/roster.js':isRosterPage?'/mokpo-presbytery/roster/':isSiteScript?'/mokpo-presbytery/mission/site.js':isViewerScript?viewerBase+'/viewer.js':isViewerPage?viewerBase+'/':isPolicyScript?policyBase+'/app.js':isPolicyPage?policyBase+'/':path.startsWith('/mokpo-presbytery/mission')?'/mokpo-presbytery/mission/':'/mokpo-presbytery/';const upstream=await env.ASSETS.fetch(new Request(target.toString(),request));const out=new Response(upstream.body,upstream);out.headers.set('cache-control','no-store');out.headers.set('x-robots-tag','noindex, nofollow, noarchive');out.headers.set('x-ekodi-route','mokpo-presbytery-static-pilot');return out;}
      // 2026-12-29: 홈페이지구독AI 자동 업데이트 — 구독 사이트의 이 한 경로만 POST를 Operating Space로 그대로 넘긴다(권한은 고객 토큰·DB가 판단).
      if(request.method==='POST'&&HOMEPAGE_AI_REFRESH_PATH.test(url.pathname)){if(!env?.SPACE?.fetch)return workspaceServiceUnavailable();const upstream=await env.SPACE.fetch(request);const routed=new Response(upstream.body,upstream);routed.headers.set('x-ekodi-workspace-gateway','space-service-binding');routed.headers.set('cache-control','no-store');return routed;}
      if(['GET','HEAD'].includes(request.method)&&isPublicWorkspacePath(url.pathname)&&!isEkodiBizOwnedPath(url.pathname)){const response=await routePublicWorkspace(request,env);return request.method==='GET'?decorateDiscoveryResponse(response,url.pathname):response;}
      if(['GET','HEAD'].includes(request.method)&&url.pathname.startsWith(WORKSPACE_ASSET_PREFIX))return routeWorkspaceAsset(request,env);
      if(['GET','HEAD'].includes(request.method)&&url.pathname==='/auth/start'){
        const auth=workspaceAuthRedirect(request);if(auth)return auth;
      }
    }

    if(host===MESSENGER_HOST&&['GET','HEAD'].includes(request.method)){
      // Apex-path-only policy: the retired subdomain never serves the app; it points to ekodi.kr/messenger.
      return new Response(null,{status:308,headers:{location:'https://ekodi.kr/messenger','cache-control':'no-store','x-ekodi-messenger-route':'canonical-apex'}});
    }

    if(host===INVEST_HOST&&['GET','HEAD'].includes(request.method)){
      // The legacy subdomain must never bypass the canonical /invest authentication boundary.
      // All authenticated market analysis is served on ekodi.kr, never on a parallel host.
      const target=new URL(url.pathname==='/'||!url.pathname?'https://ekodi.kr/invest':'https://ekodi.kr/invest/analysis');
      return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'private, no-store','x-ekodi-invest-route':'canonical-apex'}});
    }
    const legacyResponse=await legacyPlatformRouter.fetch(request,env,ctx);
    if(host===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&legacyOperatingSpacePath(url.pathname))return ensureLegacyOperatingSpaceMarker(injectEkodiTenantReadability(legacyResponse),request.method==='GET');
    return legacyResponse;
}

const ekodiSharedSiteEntry=withSiteMyFooterStats(withChapelLive({
  async fetch(request,env,ctx){
    const guard=await enforcePlatformRequestSecurity(request,env);
    if(guard)return applyPlatformSecurityHeaders(guard,request);
    const throttle=await enforceClientTrafficBudget(request,env);
    if(throttle)return applyPlatformSecurityHeaders(throttle,request);
    const trafficStartedAt=Date.now();
    const traffic=await assessTrafficTier(request,env);
    const trafficGuard=trafficRequestGuard(request,traffic);
    if(trafficGuard)return applyPlatformSecurityHeaders(trafficGuard,request);
    if(['GET','HEAD'].includes(request.method)){const verificationFile=searchVerificationFileResponse(new URL(request.url).pathname,{head:request.method==='HEAD'});if(verificationFile)return applyPlatformSecurityHeaders(verificationFile,request);}
    // SITE-CHROME-UNIFY-001 (2026-12-31): 관리 주소를 브라우저로 직접 열면 그 사이트 헤더·푸터가 있는 마이페이지 「사이트관리」 탭으로 옮긴다.
    const chromeHandoff=siteAdminChromeHandoff(request);
    if(chromeHandoff)return applyPlatformSecurityHeaders(chromeHandoff,request);
    // EKODI-LINK-PREVIEW-004: the shared-link card of a space, drawn when its page is public.
    const previewCard=await handleLinkPreviewCard(request,env,ctx,page=>ekodiSharedSiteEntry.fetch(page,env,ctx));
    if(previewCard)return applyPlatformSecurityHeaders(previewCard,request);
    // EKODI-CONTENT-PROTECTION-001 / EKODI-MEDIA-SHIELD-001: guard assets, source-map refusal and the
    // self-hosted DRM API are answered before any tenant routing so no route can bypass them.
    const protectionAsset=contentProtectionAssetResponse(request)||mediaShieldPlayerResponse(request);
    if(protectionAsset)return applyPlatformSecurityHeaders(protectionAsset,request);
    // EKODI-CSP-REPORT-001: browser CSP violation reports (report-only stage). Answered before tenant routing.
    if(isCspReportPath(new URL(request.url).pathname))return applyPlatformSecurityHeaders(await handleCspReport(request),request);
    // EKODI-MEDIA-SHIELD-002: protected-video studio (/admin/media-shield) and viewer (/my/media/<id>).
    const mediaShieldPage=mediaShieldPageResponse(request);
    if(mediaShieldPage)return applyContentProtection(mediaShieldPage,request,env).then(response=>applyPlatformSecurityHeaders(response,request));
    if(isMediaShieldPath(new URL(request.url).pathname)){
      const shielded=await handleMediaShieldRequest(request,env,{resolvePrincipal:principalFromSupabaseRequest});
      return applyPlatformSecurityHeaders(shielded,request);
    }
    // JOURNAL-EDITOR-ALERTS-20261113: 저녁 6시(KST) 이후 첫 요청 때 하루 한 번 저널 편집부 요약 메일(자체 5분 간격·일 1회 잠금).
    if(ctx?.waitUntil)ctx.waitUntil(runJournalDigest(env));
    let trafficRecorded=false;
    const record=status=>{if(trafficRecorded)return;trafficRecorded=true;recordTrafficOutcome({durationMs:Date.now()-trafficStartedAt,status})};
    const finalize=response=>{
      record(response.status);
      response=applyTrafficResponsePolicy(response,request,traffic);
      // FOOTER-TRAFFIC-GUARANTEE: every public HTML page leaving the Shared Site shows footer visit stats.
      try{response=ensureFooterTraffic(response,request)}catch(error){console.error('footer traffic guarantee skipped',error)}
      // EKODI-LINK-PREVIEW-001: missing Open Graph / Twitter card tags are added for shared links,
      // with the image of the site the page belongs to (EKODI-LINK-PREVIEW-002, link-preview-sites.js).
      try{response=ensureLinkPreview(response,request)}catch(error){console.error('link preview guarantee skipped',error)}
      // EKODI-CONTENT-PROTECTION-001: admin·member·reader documents get the copy/capture deterrent + forensic trace.
      // EKODI-CSP-REPORT-001: sampled report-only CSP on documents that ship no enforcing policy.
      return applyContentProtection(response,request,env).then(response=>applyPlatformSecurityHeaders(applyCspReportOnly(response,request,env),request));
    };
    const incomingUrl=new URL(request.url);
    const retiredBbq=resolvedHost(request,env)===PUBLIC_HOST?retiredBbqRouteResponse(request):null;
    if(retiredBbq)return finalize(retiredBbq);
    // Owner-directed private freeze takes precedence over publication DB toggles and public routing.
    const regionPrivateHold=cheonggyePublicHoldResponse(request);
    if(regionPrivateHold)return finalize(regionPrivateHold);
    const movedRegionPath=resolvedHost(request,env)===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)?legacyCheonggyeCanonicalPath(incomingUrl.pathname):'';
    if(movedRegionPath){
      const target=new URL(request.url);target.pathname=movedRegionPath;
      return finalize(new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':movedRegionPath.startsWith('/cgpass')?'cgpass-legacy-handoff':'cgconnect-legacy-handoff'}}));
    }
    const closedStoreHold=resolvedHost(request,env)===PUBLIC_HOST?closedStoreHoldResponse(request):null;
    if(closedStoreHold)return finalize(closedStoreHold);
    if(incomingUrl.pathname===RELEASE_ATTESTATION_PATH&&['GET','HEAD'].includes(request.method)){
      return finalize(releaseAttestationResponse(env));
    }
    const canonicalQueryRedirect=canonicalTrackingQueryRedirect(request);
    // Phase 8: utm_content(콘텐츠 tracking_code)는 이 308 순간에만 보인다 — visit 귀속(waitUntil)+1st-party 쿠키. 실패해도 리다이렉트는 그대로.
    if(canonicalQueryRedirect)return finalize(captureTrackedLanding(request,env,ctx,canonicalQueryRedirect));
    const publicationAsset=sitePublicationAdminAsset(request);
    if(publicationAsset)return finalize(publicationAsset);
    const siteAiAsset=siteAiDeskAsset(request)||siteAiHistoryAsset(request);
    if(siteAiAsset)return finalize(siteAiAsset);
    // The 2026 motor festival intake is a time-boxed event page with its own route policy. It must not be
    // replaced by the CGMA Shared Site publication status page (cgma is 'maintenance' on the Shared Site
    // because the tenant home is served by the CGMA gateway/Pages), or the gateway rejects it as 502.
    if(resolvedHost(request,env)===PUBLIC_HOST&&isCgmaMotorFestivalPath(incomingUrl.pathname)){
      let festival;
      try{festival=await routeCgmaMotorFestival(request,env)}catch(error){record(500);throw error}
      return finalize(festival);
    }
    // The CGMA e-document signing page follows the same rule: its own route policy, never the publication page.
    if(resolvedHost(request,env)===PUBLIC_HOST&&isCgmaEdocSignPath(incomingUrl.pathname)){
      let signPage;
      try{signPage=await routeCgmaEdocSign(request,env)}catch(error){record(500);throw error}
      return finalize(signPage);
    }
    // The CGMA event check-in (QR) pages follow the same rule: own route policy, never the publication page.
    if(resolvedHost(request,env)===PUBLIC_HOST&&isCgmaCheckinPath(incomingUrl.pathname)){
      let checkinPage;
      try{checkinPage=await routeCgmaCheckin(request,env)}catch(error){record(500);throw error}
      return finalize(checkinPage);
    }
    // The CGMA My page (상인회 마이페이지, 업무 메뉴 탭) follows the same rule.
    if(resolvedHost(request,env)===PUBLIC_HOST&&isCgmaMyPath(incomingUrl.pathname)){
      let myPage;
      try{myPage=await routeCgmaMy(request,env,ctx)}catch(error){record(500);throw error}
      return finalize(myPage);
    }
    // /cgma/marketing follows the same rule: the CGMA gateway accepts only the marketing projection, so the
    // Shared Site publication page (cgma is 'maintenance' here) must not replace it (2026-12-24: it became a 404).
    if(resolvedHost(request,env)===PUBLIC_HOST&&marketingProjectionForPath(incomingUrl.pathname)?.tenant==='cgma'){
      let marketingPage;
      try{marketingPage=await proxyCanonicalMarketing(request)}catch(error){record(500);throw error}
      return finalize(marketingPage);
    }
    // The CGMA member accounting page (login-gated, data via member token) follows the same rule:
    // Shared Site serves it directly, never the CGMA publication maintenance page.
    if(resolvedHost(request,env)===PUBLIC_HOST&&['GET','HEAD'].includes(request.method)&&isCgmaAccountingMemberPath(incomingUrl.pathname)){
      let accountingPage;
      try{accountingPage=await legacyPlatformRouter.fetch(request,env,ctx)}catch(error){record(500);throw error}
      return finalize(accountingPage);
    }
    const cooperativeGuard=await cooperativeLocatorGuard(request,env);
    if(cooperativeGuard)return finalize(cooperativeGuard);
    const publicationGuard=await sitePublicationGuard(request,env);
    if(publicationGuard)return finalize(publicationGuard);
    const adminPublicationSite=await resolvePublicationSiteForRequest(request,env,{admin:true});
    let response;
    try{response=await routePlatform(request,env,ctx)}catch(error){record(500);throw error}
    // Phase 8: 쿠키가 있는 제휴 클릭·에코디몰 주문 생성만 비동기로 귀속한다(응답은 바꾸지 않음).
    response=observeAttributedResponse(request,env,ctx,response);
    if(adminPublicationSite){
      response=injectSitePublicationAdmin(response,adminPublicationSite);
      try{response=injectSiteAiDesk(response,adminPublicationSite,env)}catch(error){console.error('site ai desk inject skipped',error)}
    }
    else if(request.method==='GET'){try{const reqUrl=new URL(request.url);const publicSite=await resolvePublicationSiteForRequest(request,env)||(reqUrl.hostname==='ekodi.kr'&&isPublicDiscoveryPath(reqUrl.pathname)?{id:'',name:''}:null);if(publicSite)response=await ensureSiteDiscoveryHead(request,response,publicSite)}catch(error){console.error('site discovery head skipped',error)}}
    return finalize(response);
  },
  async queue(batch,env){
    for(const message of batch.messages){
      try{
        const handled=await consumeSeonamMediVoiceMessage(message.body,env);
        if(!handled)throw new Error('unknown_write_ingress_kind');
        message.ack();
      }catch(error){
        console.error('EKODI durable write consumer failed',error);
        message.retry();
      }
    }
  },
}));
// FOOTER-TRAFFIC-GUARANTEE (2026-11-29 audit): many routes return before finalize
// (/cgma/, routeCanonicalSurface, mission/church pages), so the guarantee also
// wraps the whole Shared Site entry. It is idempotent with the finalize pass.
// EKODI-NEWSLETTER-MODULE-001: 소식지 등록 사이트 페이지에 '소식지' 연결 스크립트를 보장한다.
// ADMIN-MODULE-WORKBENCH-001: withAdminEmbed 는 최고관리자 화면 안에서 여는 화면에만 같은 사이트 삽입을 허용한다.
export default withSiteMemberMenu(withLinkPreview(withSiteMenuClose(withNewsletterLink(withFooterTraffic(withAdminEmbed(ekodiSharedSiteEntry))))));
