import { cooperativeLocatorAvailability } from './cooperative-locator.js';
import { routeMusicPreview } from './music-preview-route.js';
import { routeCulturePreview } from './culture-preview-route.js';
import { PLATFORM_CANONICAL_HOST, PLATFORM_SURFACE_PREFIXES, PLATFORM_SYSTEM_PATHS, PLATFORM_EXECUTION_SURFACES, PLATFORM_LEGACY_HOST_PATHS, platformExecutionSurfaceForPath } from './platform-route-registry.js';
import { handleMailContactApi, mailContactPage } from './mail-contact.js';
import { injectEkodiShell, injectEkodiTenantReadability } from './ekodi-shell-injector.js';

const CANONICAL_HOST=PLATFORM_CANONICAL_HOST;
const SURFACE_PREFIXES=PLATFORM_SURFACE_PREFIXES;
const SYSTEM_PATHS=PLATFORM_SYSTEM_PATHS;
const PUBLIC_EXECUTION_SURFACES=PLATFORM_EXECUTION_SURFACES;
const CANONICAL_HOST_PATHS=PLATFORM_LEGACY_HOST_PATHS;
const PUBLIC_PERSON_PATH_RE=/^\/@[a-z0-9][a-z0-9._-]{2,39}\/?$/;
const PERSON_DIGITAL_CARD_PATH_RE=/^\/[a-z0-9][a-z0-9._-]{2,39}\/(?:card(?:\.vcf|\/exchange)?|qr)\/?$/;
const PERSON_DIGITAL_CARD_SHORT_PATH_RE=/^\/([a-z0-9][a-z0-9_-]{2,39})\/?$/;
// Top-level personal aliases are opt-in so existing/future EKODI service slugs can
// never be shadowed by a public-profile handle. Add aliases only after collision review.
const PERSON_DIGITAL_CARD_SHORT_HANDLES=new Set(['joseph']);
function shortDigitalCardHandle(pathname){
  const match=String(pathname||'').match(PERSON_DIGITAL_CARD_SHORT_PATH_RE);
  const handle=match?.[1]||'';
  return PERSON_DIGITAL_CARD_SHORT_HANDLES.has(handle)?handle:'';
}
const PERSONAL_FINANCE_CONTROL_PATH='/api/control/personal-finance';
const PUBLIC_CONTROL_PREVIEW_PATH='/api/public/preview/map';
const PUBLIC_CONTROL_PREVIEW_CACHE='public, max-age=15, s-maxage=30, stale-while-revalidate=60';
const ADMIN_RUNTIME_FILE=/\.(?:js|css|cmd|json|map|svg|png|webp|ico)$/i;
const AUTH_TOP_LEVEL_TEXT_ASSET=/\.(?:js|css|json|map)$/i;
const AUTH_CSP=[
  "default-src 'self'",
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
  "script-src 'self' https://cdn.jsdelivr.net https://esm.sh https://accounts.google.com/gsi/client https://js.tosspayments.com",
  "connect-src 'self' https://renzehysxirjilvdxacv.supabase.co https://cdn.jsdelivr.net https://esm.sh https://accounts.google.com/gsi/ https://*.tosspayments.com",
  "frame-src https://accounts.google.com/gsi/ https://accounts.google.com/ https://*.tosspayments.com",
  "img-src 'self' data: https://lh3.googleusercontent.com https://*.tosspayments.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self' https://renzehysxirjilvdxacv.supabase.co https://*.tosspayments.com https://seonammedi.kr https://www.seonammedi.kr https://xn--3e0b8b58jw4co4mnpll3k.kr https://www.xn--3e0b8b58jw4co4mnpll3k.kr",
  "object-src 'none'",
].join('; ');
const AUTH_ASSETS=new Set(['/auth.js','/auth-bootstrap.js','/inapp-browser.js','/auth-entry.js','/auth.css','/auth-router.js','/oauth-consent.js','/marketing-auth-hotfix.js','/auth-workspace-target.js','/admin-auth.js','/google-origin-bridge.js','/client-auth.js','/author-auth.js','/business-auth.js','/marketing-onboarding.js','/membership-ui.js','/federated-login.js','/login-lock.js','/auth-lock.js','/email-password.js','/member-consent.js','/auth-supabase.js']);
// /auth-supabase.js: supabase-js pinned and served from ekodi.kr (was an on-demand jsDelivr build on every login — the
// slow-login cause seen on mobile 2026-12-09). Its URL carries the version, so it may be cached for a year.
const AUTH_IMMUTABLE_ASSETS=new Set(['/auth-supabase.js']);
const AUTH_CRITICAL_ASSETS=new Set(['/auth.js','/auth-bootstrap.js','/inapp-browser.js','/auth-entry.js','/auth-router.js','/oauth-consent.js','/marketing-auth-hotfix.js','/auth-workspace-target.js','/admin-auth.js','/google-origin-bridge.js','/client-auth.js','/author-auth.js','/business-auth.js','/marketing-onboarding.js','/membership-ui.js','/federated-login.js','/login-lock.js','/auth-lock.js','/email-password.js','/member-consent.js']);

function cloneRequest(request,url){
  return new Request(url.toString(),{
    method:request.method,
    headers:request.headers,
    body:['GET','HEAD'].includes(request.method)?undefined:request.body,
    // Node and Fetch require duplex when relaying a streamed mutation body.
    ...(['GET','HEAD'].includes(request.method)?{}:{duplex:'half'}),
    redirect:request.redirect,
  });
}
function stripPrefix(pathname,prefix){
  if(!prefix)return pathname||'/';
  if(pathname===prefix||pathname===`${prefix}/`)return '/';
  const rest=pathname.slice(prefix.length);
  return rest.startsWith('/')?rest:`/${rest}`;
}
function canonicalSlashRedirect(request,prefix){
  const target=new URL(request.url);target.pathname=`${prefix}/`;
  return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff'}});
}
function canonicalExecutionRootRedirect(request,spec){
  const path=new URL(request.url).pathname;
  const apiLike=spec.id.endsWith('-api')||spec.prefix.includes('/api/');
  if(apiLike||spec.exact||spec.id==='ai'||spec.id==='volunteer'||path!==spec.prefix)return null;
  return canonicalSlashRedirect(request,spec.prefix);
}
function directDocumentNavigation(request){
  return String(request.headers.get('sec-fetch-dest')||'').toLowerCase()==='document';
}
function authAssetDocumentRedirect(request,pathname){
  const stripped=stripPrefix(pathname,SURFACE_PREFIXES.auth);
  if(!directDocumentNavigation(request)||!AUTH_TOP_LEVEL_TEXT_ASSET.test(stripped))return null;
  const target=new URL(request.url);target.pathname=`${SURFACE_PREFIXES.auth}/`;target.search='';target.hash='';
  return new Response(null,{status:302,headers:{location:target.toString(),'cache-control':'no-store','x-content-type-options':'nosniff','x-ekodi-route':'auth-document-guard'}});
}
function serviceUnavailable(surface){
  return new Response(`${surface} surface unavailable`,{status:503,headers:{
    'cache-control':'no-store','content-type':'text/plain; charset=utf-8',
    'x-content-type-options':'nosniff','x-ekodi-surface':surface,
  }});
}
async function proxyBinding(request,binding,prefix,surface){
  if(!binding?.fetch)return serviceUnavailable(surface);
  const upstreamUrl=new URL(request.url);
  upstreamUrl.pathname=stripPrefix(upstreamUrl.pathname,prefix);
  const response=await binding.fetch(cloneRequest(request,upstreamUrl));
  const routed=new Response(response.body,response);
  routed.headers.set('x-ekodi-canonical-surface',surface);
  routed.headers.set('x-ekodi-canonical-path',prefix||'/');
  const canonicalPath=new URL(request.url).pathname;
  if(surface==='system'&&canonicalPath===PUBLIC_CONTROL_PREVIEW_PATH&&routed.status===200){
    routed.headers.set('cache-control',response.headers.get('cache-control')||PUBLIC_CONTROL_PREVIEW_CACHE);
    routed.headers.set('x-content-type-options',response.headers.get('x-content-type-options')||'nosniff');
    routed.headers.set('x-ekodi-cache-policy','control-public-preview-v1');
  }
  return routed;
}
async function proxyPersonalFinanceAdminControl(request,env){
  if(!env?.PERSONAL_FINANCE?.fetch)return serviceUnavailable('personal-finance-admin-control');
  const target=new URL(request.url);target.pathname='/api/admin/personal-finance/control';target.search='';
  const headers=new Headers(request.headers);headers.set('x-ekodi-admin-proxy','personal-finance-binding-v1');
  const body=['GET','HEAD'].includes(request.method)?undefined:request.body;
  const upstream=await env.PERSONAL_FINANCE.fetch(new Request(target,{method:request.method,headers,body,redirect:'manual'}));
  let response;
  if(upstream.status===401){
    response=new Response(JSON.stringify({error:'EKODI 관리자 인증이 필요합니다.',code:'PF_ADMIN_AUTH_REQUIRED'}),{status:401,headers:{'content-type':'application/json; charset=utf-8'}});
  }else response=new Response(upstream.body,upstream);
  response.headers.set('x-ekodi-personal-finance-proxy','service-binding-v1');
  response.headers.set('x-ekodi-canonical-surface','system');
  response.headers.set('x-ekodi-canonical-path','/api');
  response.headers.set('cache-control','no-store');
  response.headers.set('x-content-type-options','nosniff');
  return response;
}
async function proxyLegacySurface(request,legacyFetch,prefix,legacyHost,surface){
  const upstreamUrl=new URL(request.url);
  upstreamUrl.hostname=legacyHost;
  upstreamUrl.pathname=stripPrefix(upstreamUrl.pathname,prefix);
  const response=await legacyFetch(cloneRequest(request,upstreamUrl));
  const routed=new Response(response.body,response);
  routed.headers.set('x-ekodi-canonical-surface',surface);
  routed.headers.set('x-ekodi-canonical-path',prefix);
  return routed;
}
async function rewriteHtmlResponse(response,transform){
  const type=String(response.headers.get('content-type')||'');
  if(!type.includes('text/html'))return response;
  const headers=new Headers(response.headers);
  const text=await response.text();
  headers.delete('content-length');
  return new Response(transform(text),{status:response.status,statusText:response.statusText,headers});
}
function rewriteAuthHtml(html){
  return html.replace(/(href|src)="\/(?!auth\/)/g,'$1="/auth/');
}
function rewriteAdminHtml(html){
  if(/<base\s/i.test(html))return html;
  return html.replace(/<head(\s[^>]*)?>/i,match=>`${match}<base href="/admin/">`);
}
function executionSurfaceForPath(pathname){return platformExecutionSurfaceForPath(pathname)}
function canonicalAbsoluteUrl(host,pathname='/',search='',hash=''){
  const prefix=CANONICAL_HOST_PATHS[String(host||'').toLowerCase()];if(!prefix)return '';
  const suffix=pathname==='/'?'':pathname;return `https://${CANONICAL_HOST}${prefix}${suffix}${search||''}${hash||''}`;
}
function rewriteAbsoluteEkodiOrigins(text){
  let output=String(text||'');
  for(const [host,prefix] of Object.entries(CANONICAL_HOST_PATHS)){
    const from=`https://${host}`;const to=`https://${CANONICAL_HOST}${prefix}`;
    output=output.replaceAll(from,to).replaceAll(encodeURIComponent(from),encodeURIComponent(to));
  }
  return output;
}
function prefixRootLiterals(text,prefix){
  if(!prefix||prefix==='/')return text;
  return String(text||'').replace(/(["'`])\/(?!\/)([^"'`\r\n]*)\1/g,(match,q,rest)=>{
    const path=`/${rest}`;if(path===prefix||path.startsWith(`${prefix}/`))return match;
    return `${q}${prefix}${path}${q}`;
  });
}
function rewriteExecutionText(text,spec,type=''){
  let output=rewriteAbsoluteEkodiOrigins(text);
  if(spec.basePathAware||spec.id==='ai')return output;
  if(type.includes('text/html')||type.includes('javascript')||type.includes('application/json')||type.includes('text/plain'))output=prefixRootLiterals(output,spec.prefix);
  if(type.includes('text/css'))output=output.replace(/url\(\s*(["']?)\/(?!\/)/g,(m,q)=>`url(${q}${spec.prefix}/`);
  if(spec.id==='business')output=output.replace("function routeWorkspaceId(){\n  const path=location.pathname.replace(/^\\/+|\\/+$/g,'').toLowerCase();\n  if(path)return path;","function routeWorkspaceId(){\n  const path=location.pathname.replace(/^\\/+|\\/+$/g,'').toLowerCase();\n  if(path.startsWith('business/'))return path.slice('business/'.length).split('/')[0];\n  if(path&&path!=='business')return path;");
  return output;
}
function canonicalExecutionLocation(value,spec){
  // EDU-RELATIVE-LOCATION-20261116: upstream asset hosts answer /study/live with a
  // root-relative redirect (/study/live/, /guide/stats.html -> /guide/stats). Keep the
  // public mount prefix, otherwise ekodi.kr/edu/... falls out to the workspace fallback.
  const raw=String(value||'');
  if(raw.startsWith('/')&&!raw.startsWith('//')&&spec?.prefix&&!spec.preservePrefix&&!spec.basePathAware){
    const pathOnly=raw.split(/[?#]/)[0];
    if(pathOnly!==spec.prefix&&!pathOnly.startsWith(spec.prefix+'/'))return spec.prefix+raw;
    return raw;
  }
  try{
    const target=new URL(value);
    const canonical=canonicalAbsoluteUrl(target.hostname,target.pathname,target.search,target.hash);
    if(canonical)return canonical;
    if(spec.host&&target.hostname===spec.host)return `https://${CANONICAL_HOST}${spec.prefix}${target.pathname==='/'?'':target.pathname}${target.search}${target.hash}`;
  }catch{}
  return value;
}function adminRuntimeRequest(path){
  const stripped=stripPrefix(path,SURFACE_PREFIXES.admin);
  return ADMIN_RUNTIME_FILE.test(stripped)||stripped.startsWith('/api/')||stripped==='/auth/start';
}
async function proxyAdminShell(request,legacyFetch){
  const upstreamUrl=new URL(request.url);
  upstreamUrl.hostname='admin.ekodi.kr';
  upstreamUrl.pathname='/';
  const response=await legacyFetch(cloneRequest(request,upstreamUrl));
  const routed=await rewriteHtmlResponse(response,rewriteAdminHtml);
  routed.headers.set('x-ekodi-canonical-surface','admin');
  routed.headers.set('x-ekodi-canonical-path','/admin');
  return routed;
}
function applyAuthSecurity(response,cacheControl,routeName){
  const secured=new Response(response.body,response);
  const headers=secured.headers;
  headers.set('Strict-Transport-Security','max-age=31536000; includeSubDomains');
  headers.set('Referrer-Policy','no-referrer');
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('X-Frame-Options','DENY');
  headers.set('Permissions-Policy','camera=(), microphone=(), geolocation=(), usb=()');
  headers.set('X-XSS-Protection','0');
  const type=String(headers.get('Content-Type')||'');
  if(type&&!/;\s*charset=/i.test(type)&&(/^text\//i.test(type)||/^application\/(?:javascript|json|xml)(?:;|$)/i.test(type)))headers.set('Content-Type',`${type}; charset=utf-8`);
  headers.set('Content-Security-Policy',AUTH_CSP);
  headers.set('Cache-Control',cacheControl);
  headers.set('X-EKODI-Route',routeName);
  return secured;
}
async function serveCanonicalAuth(request,env){
  if(!env?.ASSETS?.fetch)return serviceUnavailable('auth');
  const url=new URL(request.url);
  const stripped=stripPrefix(url.pathname,SURFACE_PREFIXES.auth);
  let assetPath='',routeName='central-auth-asset',cacheControl='no-store',rewrite=false;
  if(stripped==='/'||stripped==='/index.html'||stripped==='/login'||stripped==='/login/'){
    assetPath='/auth-center';routeName='central-auth';rewrite=true;
  }else if(stripped==='/google-origin-bridge'||stripped==='/google-origin-bridge/'){
    assetPath='/google-origin-bridge';routeName='google-origin-bridge';
  }else if(stripped==='/oauth/consent'||stripped==='/oauth/consent/'){
    assetPath='/oauth-consent';routeName='oauth-consent';
  }else if(AUTH_ASSETS.has(stripped)){
    assetPath=stripped;cacheControl=AUTH_IMMUTABLE_ASSETS.has(stripped)?'public, max-age=31536000, immutable':AUTH_CRITICAL_ASSETS.has(stripped)?'no-store':'public, max-age=300';
  }else return null;
  const assetUrl=new URL(request.url);assetUrl.pathname=assetPath;
  let response=await env.ASSETS.fetch(cloneRequest(request,assetUrl));
  if(rewrite)response=await rewriteHtmlResponse(response,rewriteAuthHtml);
  response=applyAuthSecurity(response,cacheControl,routeName);
  response.headers.set('x-ekodi-canonical-surface','auth');
  response.headers.set('x-ekodi-canonical-path','/auth');
  return response;
}
async function proxyAdminRuntime(request,legacyFetch){
  return proxyLegacySurface(request,legacyFetch,SURFACE_PREFIXES.admin,'admin.ekodi.kr','admin');
}
// 영상서재 is served from an external origin under the apex, so it gets a
// strict policy: no third-party connections, no framing, no plugins.
const VIDEO_CSP=["default-src 'none'","script-src 'unsafe-inline'","style-src 'unsafe-inline' https://fonts.googleapis.com","font-src https://fonts.gstatic.com","img-src 'self' data: blob:","media-src 'self' blob: https:","connect-src 'none'","manifest-src 'self'","frame-ancestors 'none'","base-uri 'none'","form-action 'none'","object-src 'none'"].join('; ');
function withVideoSecurityHeaders(response){
  const headers=new Headers(response.headers);
  if(String(headers.get('content-type')||'').includes('text/html'))headers.set('content-security-policy',VIDEO_CSP);
  headers.set('x-content-type-options','nosniff');headers.set('referrer-policy','same-origin');
  headers.set('permissions-policy','camera=(), microphone=(), geolocation=(), payment=()');
  headers.set('x-ekodi-route','video-library-link');
  return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
async function proxyExecutionSurface(request,env,spec,legacyFetch,externalFetch){
  const upstreamUrl=new URL(request.url);
  let response;
  if(spec.binding&&env?.[spec.binding]?.fetch){
    const binding=env[spec.binding];
    upstreamUrl.hostname=spec.virtualHost||CANONICAL_HOST;
    upstreamUrl.pathname=spec.preservePrefix?upstreamUrl.pathname:stripPrefix(upstreamUrl.pathname,spec.prefix);
    response=await binding.fetch(cloneRequest(request,upstreamUrl));
  }else if(spec.legacyHost){
    if(typeof legacyFetch!=='function')return serviceUnavailable(spec.id);
    upstreamUrl.hostname=spec.legacyHost;upstreamUrl.pathname=stripPrefix(upstreamUrl.pathname,spec.prefix);
    response=await legacyFetch(cloneRequest(request,upstreamUrl));
  }else if(spec.assetPath){
    if(!env?.ASSETS?.fetch)return serviceUnavailable(spec.id);
    upstreamUrl.pathname=spec.assetPath;upstreamUrl.search='';
    response=await env.ASSETS.fetch(cloneRequest(request,upstreamUrl));
  }else if(spec.host){
    if(typeof externalFetch!=='function')return serviceUnavailable(spec.id);
    upstreamUrl.hostname=spec.host;upstreamUrl.pathname=stripPrefix(upstreamUrl.pathname,spec.prefix);
    response=await externalFetch(cloneRequest(request,upstreamUrl));
  }else return serviceUnavailable(spec.id);
  // A WebSocket handshake must preserve Cloudflare's native 101 response and
  // attached WebSocket. Wrapping it in new Response(body,{status:101}) throws
  // and breaks first-party /edu QR screen sharing. No 101 is synthesized.
  if(response.status===101&&response.webSocket)return response;
  const type=String(response.headers.get('content-type')||'').toLowerCase();
  const headers=new Headers(response.headers);let body=response.body;
  if(type.includes('text/html')||type.includes('javascript')||type.includes('text/css')||type.includes('application/json')||type.includes('text/plain')){
    const payload=await response.text();
    // The course catalog is service-relative data; its links are mounted once
    // by the Education UI. Do not rewrite JSON link values at the Site Core
    // boundary: rewriting here and mounting again produced /edu/edu URLs.
    const directEducationCatalog=spec.id==='education-academic-alias'&&
      upstreamUrl.pathname==='/courses/catalog.json'&&type.includes('application/json');
    body=directEducationCatalog?payload:rewriteExecutionText(payload,spec,type);
    headers.delete('content-length');headers.delete('etag');headers.delete('content-encoding');
  }
  const location=headers.get('location');if(location)headers.set('location',canonicalExecutionLocation(location,spec));
  headers.set('x-ekodi-canonical-surface',spec.id);headers.set('x-ekodi-canonical-path',spec.prefix);
  return new Response(body,{status:response.status,statusText:response.statusText,headers});
}export async function routeCanonicalSurface(request,env,{legacyFetch,externalFetch=globalThis.fetch}={}){
  const url=new URL(request.url);
  if(url.hostname.toLowerCase()!==CANONICAL_HOST)return null;
  const path=url.pathname;
  // Reject malformed repeated Education mounts. Valid links are generated
  // directly as /edu/... by the source UI, not repaired by HTTP redirects.
  // The old 308 alias is deliberately retired; no legacy route is forwarded.
  if(/^\/edu(?:\/edu)+(?=\/|$)/.test(path)){
    return new Response('Invalid Education URL: repeated /edu path segment.',{
      status:404,
      headers:{
        'content-type':'text/plain; charset=utf-8',
        'cache-control':'no-store',
        'x-content-type-options':'nosniff',
        'x-robots-tag':'noindex, nofollow',
        'x-ekodi-route':'edu-repeated-prefix-rejected',
      },
    });
  }
  const contactResponse=await handleMailContactApi(request,env);
  if(contactResponse)return contactResponse;
  if(request.method==='GET'&&path==='/mail/contact'){
    const page=mailContactPage();
    return typeof HTMLRewriter==='function'?injectEkodiShell(page,'mail'):page;
  }
  if(['GET','HEAD'].includes(request.method)&&(path==='/oauth/consent'||path==='/oauth/consent/')){
    const authUrl=new URL(request.url);
    authUrl.pathname=`${SURFACE_PREFIXES.auth}/oauth/consent`;
    return serveCanonicalAuth(cloneRequest(request,authUrl),env);
  }
  if(['GET','HEAD'].includes(request.method)&&(path==='/connect'||path==='/connect/')){
    const target=new URL('/auth/',request.url);
    target.searchParams.set('site','ai');
    target.searchParams.set('return_to','https://ekodi.kr/ai/');
    target.searchParams.set('source','mcp-connect');
    return new Response(null,{status:302,headers:{
      location:target.toString(),
      'cache-control':'no-store',
      'x-content-type-options':'nosniff',
      'x-ekodi-route':'mcp-connect-auth',
      'x-robots-tag':'noindex, nofollow, noarchive',
    }});
  }
  // Exact EKODI Core age-verification UI path is owned by the Shared Site.
  // Route before the generic /{workspace}/{service} fallback without claiming
  // the entire /verify namespace or reassigning a customer workspace.
  if(path==='/verify/adult'||path.startsWith('/verify/adult/')){
    if(typeof legacyFetch!=='function')return serviceUnavailable('age-verify-ui');
    const response=await legacyFetch(request);
    const routed=new Response(response.body,response);
    routed.headers.set('x-ekodi-canonical-surface','age-verification-ui');
    routed.headers.set('x-ekodi-canonical-path','/verify/adult');
    return routed;
  }
  // EDU-STUDY-LIVE-ALIAS-20261116: the live lecture studio lives under /edu. A bare
  // /study/live/... (typed without /edu) fell through to the workspace fallback and
  // showed an unrelated "운영공간" page; send it to the real studio path instead.
  if(['GET','HEAD'].includes(request.method)&&(path==='/study/live'||path.startsWith('/study/live/'))){
    const target=new URL(request.url);target.pathname='/edu'+path;
    return new Response(null,{status:308,headers:{location:target.toString(),'cache-control':'no-store','x-ekodi-route':'edu-study-live-alias','x-robots-tag':'noindex, nofollow'}});
  }
  const musicPreview=await routeMusicPreview(request,env);if(musicPreview)return musicPreview;
  const culturePreview=await routeCulturePreview(request,env);if(culturePreview)return culturePreview;
  // Short village entry reuses Community without claiming an existing tenant's slug.
  // No redirects on success: the short address remains in the address bar.
  const villageShort=/^\/village(?:\/|$)/.test(path);
  const villageLong=/^\/community\/villages(?:\/|$)/.test(path);
  if(villageShort&&['GET','HEAD'].includes(request.method)){
    const check=await cooperativeLocatorAvailability(env,{slug:'__village_platform_alias__',workspaceId:'__village_platform_alias__',publicSlug:'village'},request);
    if(check.ok){
      const source=new URL(url);source.pathname='/community/villages'+path.slice('/village'.length);
      const community=PLATFORM_EXECUTION_SURFACES.find(item=>item.id==='community');
      const response=await proxyExecutionSurface(cloneRequest(request,source),env,{...community,basePathAware:true},legacyFetch,externalFetch);
      const out=new Response(request.method==='HEAD'?null:response.body,response);
      out.headers.set('x-ekodi-canonical-path',path.replace(/\/$/,'')||'/village');
      out.headers.set('x-ekodi-route','village-short-entry');
      out.headers.set('cache-control','no-store');
      return out;
    }
    // A collision or unavailable registry never overrides a workspace route.
  }
  if(villageLong){
    const community=PLATFORM_EXECUTION_SURFACES.find(item=>item.id==='community');
    return proxyExecutionSurface(request,env,{...community,basePathAware:true},legacyFetch,externalFetch);
  }
  const executionSurface=executionSurfaceForPath(path);if(executionSurface){
    const rootRedirect=canonicalExecutionRootRedirect(request,executionSurface);if(rootRedirect)return rootRedirect;
    // BOOKS-LIBRARY-SLASH-20261102: the Books asset host redirects /library
    // to /library/, losing the public /books mount if proxied unchanged.
    // Resolve this canonical document alias before reaching the upstream asset host.
    if(executionSurface.id==='books'&&path==='/books/library'&&['GET','HEAD'].includes(request.method)){
      return canonicalSlashRedirect(request,'/books/library');
    }
    const response=await proxyExecutionSurface(request,env,executionSurface,legacyFetch,externalFetch);
    // Service metadata uses canonical apex URLs. The internal Cloud upstream
    // can no longer identify its service from the legacy host, so attach the
    // existing UI chrome at this canonical boundary without decorating assets
    // or repeating chrome already provided upstream.
    if(executionSurface.id==='cloud'&&typeof HTMLRewriter==='function'&&response.headers.get('x-ekodi-shell')!=='v2')return injectEkodiShell(response,'cloud');
    if(executionSurface.id==='video')return withVideoSecurityHeaders(response);
    return executionSurface.id==='lab'?injectEkodiTenantReadability(response):response;
  }
  // Reserved Research paths must never fall through to an authenticated workspace
  // or public-person fallback when this worker is built with a stale route registry.
  // A missing registry/binding must fail closed instead of rendering '내 운영공간'.
  if(path==='/research'||path.startsWith('/research/'))return serviceUnavailable('research-route-unavailable');
  if(PUBLIC_PERSON_PATH_RE.test(path))return proxyBinding(request,env?.MY,'','person-public-profile');
  if(PERSON_DIGITAL_CARD_PATH_RE.test(path))return proxyBinding(request,env?.MY,'','person-digital-card');
  if(path===SURFACE_PREFIXES.my)return canonicalSlashRedirect(request,SURFACE_PREFIXES.my);
  if(path.startsWith(`${SURFACE_PREFIXES.my}/`))return proxyBinding(request,env?.MY,SURFACE_PREFIXES.my,'my');
  if(path===SURFACE_PREFIXES.auth)return canonicalSlashRedirect(request,SURFACE_PREFIXES.auth);
  if(path.startsWith(`${SURFACE_PREFIXES.auth}/`)){
    const documentRedirect=authAssetDocumentRedirect(request,path);if(documentRedirect)return documentRedirect;
    return serveCanonicalAuth(request,env);
  }
  // Control has its own canonical Admin URL. Route before /admin/* shell fallback.
  if(path==='/admin/control'||path==='/admin/control/'){
    const headers={'cache-control':'no-store','x-content-type-options':'nosniff',
      'x-robots-tag':'noindex, nofollow, noarchive',
      'x-ekodi-route':'control-surface','x-ekodi-canonical-surface':'control',
      'x-ekodi-canonical-path':'/admin/control'};
    if(!['GET','HEAD'].includes(request.method))
      return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
    if(path==='/admin/control/'){
      const target=new URL(request.url);target.pathname='/admin/control';
      return new Response(null,{status:308,headers:{...headers,location:target.toString()}});
    }
    if(typeof legacyFetch!=='function')return serviceUnavailable('control');
    const source=new URL(request.url);source.pathname='/control';
    const response=await legacyFetch(cloneRequest(request,source));
    const routed=new Response(response.body,response);
    for(const [key,value]of Object.entries(headers))routed.headers.set(key,value);
    return routed;
  }
  // Privileged tenant-recovery page owns its canonical path before admin shell fallback.
  if(path==='/admin/site-admins'||path==='/admin/site-admins/'||path==='/site-admin-bootstrap.js'||path==='/admin/people'||path==='/admin/people/'||path==='/admin/people/script'){
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{allow:'GET, HEAD','cache-control':'no-store'}});
    if(typeof legacyFetch!=='function')return serviceUnavailable('site-admin-bootstrap');
    const response=await legacyFetch(request);
    const routed=new Response(response.body,response);
    routed.headers.set('cache-control','no-store');
    routed.headers.set('x-content-type-options','nosniff');
    routed.headers.set('x-robots-tag','noindex, nofollow, noarchive');
    return routed;
  }
  // This exact admin entry is a route alias, not a new admin screen.
  // Intercept before proxyAdminShell rewrites every nested /admin/* path to legacy '/'.
  if(/^\/admin\/desktop\/bootstrap(?:\/|\/index\.html)?$/.test(path)){
    const headers={
      'cache-control':'no-store',
      'x-content-type-options':'nosniff',
      'x-robots-tag':'noindex, nofollow, noarchive',
      'x-ekodi-route':'desktop-bootstrap-canonical',
      'x-ekodi-canonical-surface':'admin',
      'x-ekodi-canonical-path':'/admin/status/devices',
    };
    if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:{...headers,allow:'GET, HEAD'}});
    return new Response(null,{status:307,headers:{...headers,location:'/admin/status/devices'}});
  }
  if(path===SURFACE_PREFIXES.admin)return canonicalSlashRedirect(request,SURFACE_PREFIXES.admin);
  if(path.startsWith(`${SURFACE_PREFIXES.admin}/`)){
    if(typeof legacyFetch!=='function')return serviceUnavailable('admin');
    if(adminRuntimeRequest(path))return proxyAdminRuntime(request,legacyFetch);
    return proxyAdminShell(request,legacyFetch);
  }
  if(path===PERSONAL_FINANCE_CONTROL_PATH)return proxyPersonalFinanceAdminControl(request,env);
  if(path==='/mcp'||path.startsWith('/api/')||path==='/api'||path.startsWith('/webhooks/')||path==='/health'||path==='/.well-known/oauth-protected-resource'){
    return proxyBinding(request,env?.CONTROL_API,'','system');
  }
  // Human-readable digital-card alias. Known EKODI services and system paths are
  // resolved above this point, so a short personal handle cannot shadow them.
  if(shortDigitalCardHandle(path))return proxyBinding(request,env?.MY,'','person-digital-card-short');
  return null;
}
export const EKODI_CANONICAL_SURFACES=Object.freeze({
  host:CANONICAL_HOST,
  public:'/',
  publicPerson:'/@{handle}',
  user:'/my',
  admin:'/admin',
  auth:'/auth',
  shell:'/shell',
  api:'/api',
  mcp:'/mcp',
  webhooks:'/webhooks',
  health:'/health',
  systemPaths:SYSTEM_PATHS,
});
