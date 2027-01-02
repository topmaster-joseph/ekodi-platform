import { realtimeTenantFromPath } from './realtime-tenant-registry.js';
import { turnstileEscalationHeaders, verifyTurnstileEscalation } from './turnstile-abuse-guard.js';

const MUTATION_METHODS = new Set(['POST','PUT','PATCH','DELETE']);
const BLOCKED_METHODS = new Set(['TRACE','CONNECT']);
const STANDARD_BODY_LIMIT = 8 * 1024 * 1024;
const LARGE_MEDIA_BODY_LIMIT = 32 * 1024 * 1024;
const MAX_QUERY_LENGTH = 8192;
const PUBLIC_CACHEABLE_API_PATHS = new Set(['/api/public/preview/map','/api/seonammedi/page-data','/api/seonammedi/timeline','/api/seonammedi/channels','/api/seonammedi/content']);
const PUBLIC_CACHEABLE_API_PATTERNS = [/^\/api\/seonammedi\/channels\/\d+\/preview$/,/^\/api\/seonammedi\/notices\/\d+\/image\/\d+$/];
const SELF_PROTECTED_PUBLIC_WRITE_PATHS = new Set(['/api/seonammedi/voices']);
const SELF_PROTECTED_PUBLIC_WRITE_PATTERNS = [/^\/api\/seonammedi\/voices\/\d+\/replies$/];
const encoder = new TextEncoder();

function classifyPath(pathname=''){
  const path=String(pathname||'').toLowerCase();
  const admin=/(^|\/)admin(?:\/|$)/.test(path);
  const auth=path==='/auth'||path.startsWith('/auth/')||path.includes('/auth/');
  const api=path==='/api'||path.startsWith('/api/')||path.includes('/api/');
  const live=path==='/live'||path.startsWith('/live/')||path.includes('/live/');
  const media=/\/(?:upload|uploads|media|recording|recordings)(?:\/|$)/.test(path);
  const publicCacheableApi=api&&(PUBLIC_CACHEABLE_API_PATHS.has(path)||PUBLIC_CACHEABLE_API_PATTERNS.some(pattern=>pattern.test(path)));
  const selfProtectedPublicWrite=SELF_PROTECTED_PUBLIC_WRITE_PATHS.has(path)||SELF_PROTECTED_PUBLIC_WRITE_PATTERNS.some(pattern=>pattern.test(path));
  const sensitive=(admin||auth||api)&&!selfProtectedPublicWrite;
  return {admin,auth,api,live,media,sensitive,publicCacheableApi,selfProtectedPublicWrite,surface:admin?'admin':auth?'auth':api?'api':live?'live':'public'};
}

async function digest(value){
  const bytes=encoder.encode(String(value||'unknown'));
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return [...new Uint8Array(hash)].map(v=>v.toString(16).padStart(2,'0')).join('');
}

async function identityFor(request){
  const authorization=String(request.headers.get('authorization')||'');
  if(authorization.startsWith('Bearer ')){
    const token=authorization.slice(7).trim();
    if(token.length>=16)return 'session:'+await digest(token);
  }
  const ip=String(request.headers.get('cf-connecting-ip')||request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()||'unknown');
  const ua=String(request.headers.get('user-agent')||'unknown').slice(0,160);
  return 'network:'+await digest(ip+'|'+ua);
}

async function limiterResult(binding,key){
  if(!binding?.limit)return {available:false,allowed:false};
  try{
    const result=await binding.limit({key});
    return {available:true,allowed:result?.success!==false};
  }catch(error){
    console.error('EKODI platform security limiter unavailable',error);
    return {available:false,allowed:false};
  }
}

function securityError(message,code,status,retryAfter='',extraHeaders={}){
  const headers=new Headers({'content-type':'application/json; charset=utf-8','cache-control':'no-store',...extraHeaders});
  if(retryAfter)headers.set('retry-after',retryAfter);
  return new Response(JSON.stringify({error:message,code}),{status,headers});
}

function requestBodyLimit(pathInfo){
  return pathInfo.media||pathInfo.live?LARGE_MEDIA_BODY_LIMIT:STANDARD_BODY_LIMIT;
}

function contentLengthTooLarge(request,limit){
  const raw=request.headers.get('content-length');
  if(!raw)return false;
  const value=Number(raw);
  return Number.isFinite(value)&&value>limit;
}

function isDocumentResponse(response){
  const type=String(response.headers.get('content-type')||'').toLowerCase();
  return type.includes('text/html')||type.includes('application/json');
}

export async function enforcePlatformRequestSecurity(request,env={}){
  const method=String(request.method||'GET').toUpperCase();
  const url=new URL(request.url);
  const pathInfo=classifyPath(url.pathname);

  if(BLOCKED_METHODS.has(method)){
    return securityError('허용되지 않은 HTTP 메서드입니다.','PLATFORM_METHOD_BLOCKED',405);
  }
  if(url.search.length>MAX_QUERY_LENGTH){
    return securityError('요청 주소의 조회 조건이 허용 범위를 초과했습니다.','PLATFORM_QUERY_TOO_LARGE',414);
  }
  if(MUTATION_METHODS.has(method)&&contentLengthTooLarge(request,requestBodyLimit(pathInfo))){
    return securityError('요청 본문이 허용 크기를 초과했습니다.','PLATFORM_BODY_TOO_LARGE',413);
  }
  if(!MUTATION_METHODS.has(method))return null;

  const identity=await identityFor(request);
  if(pathInfo.sensitive){
    const result=await limiterResult(env.PLATFORM_SENSITIVE_RATE_LIMITER,method+':'+pathInfo.surface+':'+identity);
    if(!result.available){
      if(String(env.ENVIRONMENT||'').toLowerCase()!=='production')return null;
      console.error('EKODI sensitive edge protection unavailable',{path:url.pathname,ray:request.headers.get('cf-ray')||''});
      return securityError('보안 보호장치가 일시적으로 사용할 수 없습니다.','PLATFORM_SECURITY_UNAVAILABLE',503,'30');
    }
    if(!result.allowed){
      console.warn('EKODI sensitive edge rate limit exceeded',{path:url.pathname,ray:request.headers.get('cf-ray')||''});
      return securityError('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.','PLATFORM_SENSITIVE_RATE_LIMITED',429,'60');
    }
    return null;
  }

  const result=await limiterResult(env.PLATFORM_PUBLIC_WRITE_RATE_LIMITER,method+':public:'+identity);
  if(!result.available){
    if(pathInfo.selfProtectedPublicWrite){
      console.warn('EKODI self-protected public write proceeding with application safeguards',{path:url.pathname,ray:request.headers.get('cf-ray')||''});
      return null;
    }
    if(String(env.ENVIRONMENT||'').toLowerCase()==='production'){
      console.error('EKODI public write edge protection unavailable',{path:url.pathname,ray:request.headers.get('cf-ray')||''});
      return securityError('보안 보호장치가 일시적으로 사용할 수 없습니다.','PLATFORM_SECURITY_UNAVAILABLE',503,'30');
    }
    return null;
  }
  if(!result.allowed){
    const challenge=await verifyTurnstileEscalation(request,env);
    if(challenge.success){
      console.info('EKODI public write rate limit escalated through verified Turnstile',{path:url.pathname,ray:request.headers.get('cf-ray')||''});
      return null;
    }
    console.warn('EKODI public write rate limit exceeded',{path:url.pathname,ray:request.headers.get('cf-ray')||'',turnstile:challenge.reason});
    return securityError('요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.','PLATFORM_PUBLIC_WRITE_RATE_LIMITED',429,'60',turnstileEscalationHeaders(env));
  }
  return null;
}

// SITE-MYPAGE-TABS-001 (2026-12-19): 모든 사이트의 마이페이지 「사이트관리」 탭이 그 사이트 관리자 화면을 탭 바로 아래
// 같은 출처 프레임으로 연다. 그래서 등록 목록 대신 /{사이트}/admin 형태 전체(+ /ekodibiz/trade/admin)를 받는다. 최고관리자 화면(/admin)과
// 인증·API·셸 경로는 제외. 같은 출처 iframe 탐색(sec-fetch-*)일 때만 frame-ancestors 'self' — 더 넓어지지 않는다.
export const SITE_ADMIN_FRAME_ROOT=/^\/(?!(?:admin|auth|api|workspace-api|shell|my|checkin)(?:\/|$))[a-z0-9][a-z0-9-]{0,60}(?:\/trade)?\/admin(?:\/[a-z0-9._~%-]+)*\/?$/i;
export function isFirstPartySiteAdminFrame(url,request,headers){
  return url.hostname.toLowerCase()==='ekodi.kr'
    && ['GET','HEAD'].includes(String(request.method||'GET').toUpperCase())
    && SITE_ADMIN_FRAME_ROOT.test(url.pathname)
    && String(request.headers.get('sec-fetch-dest')||'').toLowerCase()==='iframe'
    && String(request.headers.get('sec-fetch-site')||'').toLowerCase()==='same-origin'
    && /^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||''));
}
// CHURCH-MYPAGE-STUDIO-FRAME-001 (2026-12-20, owner request): 에코디교회 마이페이지 「방송설정」 탭이 EKODI Live
// 방송 준비실(/live/church/?mode=studio&embed=church-mypage)을 탭 바로 아래 같은 출처 프레임으로 연다.
// 그 한 주소만, GET/HEAD HTML만, 브라우저가 같은 출처 iframe 탐색이라고 알릴 때만 frame-ancestors 'self'.
// 다른 출처나 embed 없는 스튜디오 주소는 계속 DENY. 진행자 권한 확인은 스튜디오가 그대로 한다.
export function isFirstPartyChurchStudioFrame(url,request,headers){
  return url.hostname.toLowerCase()==='ekodi.kr'
    && ['GET','HEAD'].includes(String(request.method||'GET').toUpperCase())
    && url.pathname==='/live/church/'
    && url.searchParams.get('mode')==='studio'
    && url.searchParams.get('embed')==='church-mypage'
    && String(request.headers.get('sec-fetch-dest')||'').toLowerCase()==='iframe'
    && String(request.headers.get('sec-fetch-site')||'').toLowerCase()==='same-origin'
    && /^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||''));
}
// SITE-MYPAGE-LIVE-SETTINGS-001 (2026-12-24): 각 사이트 마이페이지 사이트관리 「방송설정」·「채널설정」이
// 그 사이트 방송 준비실(등록된 라이브 주소 + ?mode=studio&embed=my)을 같은 출처 프레임으로 연다. 조건은 교회 규칙과 같다.
export function isFirstPartySiteStudioFrame(url,request,headers){
  return url.hostname.toLowerCase()==='ekodi.kr'
    && ['GET','HEAD'].includes(String(request.method||'GET').toUpperCase())
    && Boolean(realtimeTenantFromPath(url.pathname))
    && url.searchParams.get('mode')==='studio'
    && url.searchParams.get('embed')==='my'
    && String(request.headers.get('sec-fetch-dest')||'').toLowerCase()==='iframe'
    && String(request.headers.get('sec-fetch-site')||'').toLowerCase()==='same-origin'
    && /^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||''));
}
// ADMIN-SITE-REAL-SCREEN-001 (2026-12-27 소유자 지시): 최고관리자 「사이트별 기능」이 각 사이트 마이페이지의 실제 「사이트관리」 화면
// (/{사이트}/my/?tab=site&embed=admin 또는 /{사이트}/?view=my&tab=site&embed=admin)을 같은 출처 프레임으로 연다. 다른 주소·다른 출처는 계속 DENY.
export function isFirstPartySiteMyFrame(url,request,headers){
  const q=url.searchParams,site='^/(?!(?:admin|auth|api|workspace-api|shell|my|checkin)(?:/|$))[a-z0-9][a-z0-9-]{0,60}(?:/trade)?';
  return url.hostname.toLowerCase()==='ekodi.kr'
    && ['GET','HEAD'].includes(String(request.method||'GET').toUpperCase())
    && q.get('tab')==='site'&&q.get('embed')==='admin'
    && (new RegExp(site+'/my/?$','i').test(url.pathname)||(q.get('view')==='my'&&new RegExp(site+'/?$','i').test(url.pathname)))
    && String(request.headers.get('sec-fetch-dest')||'').toLowerCase()==='iframe'
    && String(request.headers.get('sec-fetch-site')||'').toLowerCase()==='same-origin'
    && /^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||''));
}
// SITE-CHROME-UNIFY-001 (2026-12-31): 마이페이지 「사이트관리」 탭은 그 사이트 관리 화면을 같은 출처 프레임으로 연다.
// 보안 설정이 프레임을 모두 막아 둔 사이트(동행·인쇄·뮤직 등)에서 그 화면이 열리지 않던 문제를 여기서 한 번에 바로잡는다.
/** 마이페이지 문서인가(/{사이트}/my, /{사이트}/mypage, ?view=my). */
export function isSiteMyPageDocument(url) {
  if (url.hostname !== 'ekodi.kr') return false;
  return /^\/(?!(?:admin|auth|api|workspace-api|shell|my|checkin)(?:\/|$))[a-z0-9][a-z0-9-]{0,60}(?:\/trade)?\/(?:my|mypage)\/?$/i.test(url.pathname)
    || (url.searchParams.get('view') === 'my' && /^\/(?!(?:admin|auth|api|workspace-api|shell|my|checkin)(?:\/|$))[a-z0-9][a-z0-9-]{0,60}(?:\/trade)?\/?$/i.test(url.pathname));
}
// MYPAGE-STUDIO-DEVICE-001 (2027-01-03): 바깥 문서가 카메라·마이크를 막으면 그 안 프레임의 방송 준비실(진행화면·방송설정)은
// 브라우저에서 허용해도 켜지지 않는다. 방송 준비실이 등록된 사이트의 마이페이지 문서에만 같은 출처(self)로 허용한다.
export const LIVE_STUDIO_DEVICE_POLICY='camera=(self), microphone=(self), display-capture=(self), geolocation=(), usb=()';
export function isLiveSiteMyPageDocument(url) {
  if (!isSiteMyPageDocument(url)) return false;
  const root = url.pathname.replace(/\/(?:my|mypage)\/?$/i, '').replace(/\/$/, '');
  return Boolean(realtimeTenantFromPath(`${root}/live/`));
}
/** 마이페이지가 자기 사이트 관리 화면(같은 출처)을 프레임으로 열 수 있게 frame-src 에 'self' 만 더한다. 다른 출처는 넓히지 않는다. */
export function allowOwnFramesInCsp(csp = '') {
  const value = String(csp || '').trim();
  if (!value) return value;
  const find = (name) => new RegExp(`(?:^|;)\\s*${name}(?:\\s+([^;]*))?(?=;|$)`, 'i').exec(value);
  const frame = find('frame-src') || find('child-src');
  if (frame) {
    if (/'self'/.test(frame[1] || '')) return value;
    if (!find('frame-src')) return `${value.replace(/;\s*$/, '')}; frame-src 'self' ${(frame[1] || '').replace(/'none'/g, '').trim()}`.trim();
    return value.replace(/((?:^|;)\s*frame-src)(?:\s+([^;]*))?(?=;|$)/i, (_, head, list = '') => `${head} 'self' ${list.replace(/'none'/g, '').trim()}`.trimEnd());
  }
  const fallback = find('default-src');
  return !fallback || /'self'/.test(fallback[1] || '') ? value : `${value.replace(/;\s*$/, '')}; frame-src 'self'`;
}
export function sameOriginFrameCsp(csp=''){
  const value=String(csp||'').trim();
  if(!value)return "frame-ancestors 'self'";
  return /(?:^|;)\s*frame-ancestors\b/i.test(value)
    ? value.replace(/(^|;)(\s*)frame-ancestors\b[^;]*/i,"$1$2frame-ancestors 'self'")
    : `${value.replace(/;\s*$/,'')}; frame-ancestors 'self'`;
}

const UNUSED_DEVICE_FEATURES=', browsing-topics=(), bluetooth=(), serial=(), hid=(), midi=(), magnetometer=()';

// EKODI-HSTS-PRELOAD-PREP-001 (owner decision 2026-11-21: 준비까지만).
// Browser HSTS preload inclusion is effectively irreversible for months and binds every
// subdomain host of the apex to HTTPS. Turning HSTS_PRELOAD_ENABLED on is the only change left; it
// must not be flipped until scripts/check-hsts-preload-readiness.mjs reports no errors
// and the owner approves the hstspreload.org submission.
export const HSTS_PRELOAD_ENABLED=false;
export const STRICT_TRANSPORT_SECURITY=`max-age=31536000; includeSubDomains${HSTS_PRELOAD_ENABLED?'; preload':''}`;

export function applyPlatformSecurityHeaders(response,request){
  const secured=new Response(response.body,response);
  const url=new URL(request.url);
  const info=classifyPath(url.pathname);
  const headers=secured.headers;

  headers.set('Strict-Transport-Security',STRICT_TRANSPORT_SECURITY);
  headers.set('X-Content-Type-Options','nosniff');
  headers.set('X-Permitted-Cross-Domain-Policies','none');
  headers.set('Origin-Agent-Cluster','?1');
  if(!headers.has('Referrer-Policy'))headers.set('Referrer-Policy',info.sensitive?'no-referrer':'strict-origin-when-cross-origin');
  const responseCsp=String(headers.get('Content-Security-Policy')||'');
  const firstPartyAdminEmbed=url.hostname.toLowerCase()==='ekodi.kr'
    && url.searchParams.get('embed')==='admin'
    && /^\/ekodimall\/(?:assets\/)?free-ops(?:\.html)?\/?$/i.test(url.pathname)
    && /(?:^|;)\s*frame-ancestors\s+https:\/\/ekodi\.kr(?:\s*;|$)/i.test(responseCsp);
  // Only the same-origin EKODI Church Online viewer can frame the Church Live
  // *document*. The upstream Church Page must opt in with frame-ancestors 'self'.
  // Never loosen unrelated pages or the studio/admin view.
  const firstPartyChurchLiveViewer=url.hostname.toLowerCase()==='ekodi.kr'
    && ['GET','HEAD'].includes(request.method.toUpperCase())
    && url.searchParams.get('embed')==='church-online'
    && url.searchParams.get('mode')==='viewer'
    && /^(?:\/ekodichurch\/live\/(?:index\.html)?|\/live\/church\/)$/i.test(url.pathname)
    && /^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||''))
    && /(?:^|;)\s*frame-ancestors\s+'self'\s*(?:;|$)/i.test(responseCsp);
  // ADMIN-SITE-EMBED-001: the platform admin (ekodi.kr/admin › 사이트관리) shows a
  // registered site's own admin page in a same-origin frame. Only those admin roots,
  // only GET/HEAD HTML documents, and only when the browser itself reports a
  // same-origin iframe navigation. frame-ancestors becomes 'self', never wider.
  const firstPartySiteAdminFrame=isFirstPartySiteAdminFrame(url,request,headers)||isFirstPartyChurchStudioFrame(url,request,headers)||isFirstPartySiteStudioFrame(url,request,headers)||isFirstPartySiteMyFrame(url,request,headers);
  if(firstPartySiteAdminFrame){
    headers.set('X-Frame-Options','SAMEORIGIN');
    headers.set('Content-Security-Policy',sameOriginFrameCsp(responseCsp));
    headers.append('Vary','Sec-Fetch-Dest');
  }
  else if(firstPartyChurchLiveViewer)headers.set('X-Frame-Options','SAMEORIGIN');
  else if(firstPartyAdminEmbed)headers.delete('X-Frame-Options');
  else if(!headers.has('X-Frame-Options'))headers.set('X-Frame-Options','DENY');
  if(isSiteMyPageDocument(url)&&headers.has('Content-Security-Policy')&&/^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||'')))
    headers.set('Content-Security-Policy',allowOwnFramesInCsp(headers.get('Content-Security-Policy')));
  // EKODI-SECURITY-HEADERS-002: device APIs no EKODI page uses are switched off for every
  // page and every embedded frame (Topics ad tracking, Bluetooth, USB-serial, HID, MIDI,
  // magnetometer). Accelerometer/gyroscope stay untouched for YouTube 360 embeds.
  if(isLiveSiteMyPageDocument(url)&&/^text\/html(?:;|$)/i.test(String(headers.get('Content-Type')||'')))
    headers.set('Permissions-Policy',LIVE_STUDIO_DEVICE_POLICY+UNUSED_DEVICE_FEATURES);
  if(!headers.has('Permissions-Policy')){
    headers.set('Permissions-Policy',(info.live
      ? LIVE_STUDIO_DEVICE_POLICY
      : 'camera=(), microphone=(), display-capture=(), geolocation=(), usb=()')+UNUSED_DEVICE_FEATURES);
  }
  // Every HTML document is isolated from cross-site openers (tabnabbing, XS-leaks).
  // same-origin-allow-popups keeps OAuth and payment popups working.
  if((info.admin||info.auth||isDocumentResponse(secured))&&!headers.has('Cross-Origin-Opener-Policy'))headers.set('Cross-Origin-Opener-Policy','same-origin-allow-popups');
  // JSON is never legitimately loaded cross-site without CORS (<script>/<img>): forbid it.
  if(/^application\/(?:[a-z.+-]*\+)?json\b/i.test(String(headers.get('Content-Type')||''))&&!headers.has('Cross-Origin-Resource-Policy'))headers.set('Cross-Origin-Resource-Policy','same-origin');
  if(info.sensitive){
    headers.set('X-Robots-Tag','noindex, nofollow, noarchive');
    const personalized=Boolean(String(request.headers.get('authorization')||'').trim()||String(request.headers.get('cookie')||'').trim());
    const safePublicRead=info.publicCacheableApi&&!personalized&&['GET','HEAD'].includes(String(request.method||'GET').toUpperCase());
    if(isDocumentResponse(secured)&&!safePublicRead){
      // Preserve an already strict private + no-store policy (e.g. owner-
      // frozen regional 404s). Replacing it with plain no-store weakens the
      // explicit privacy signal and breaks the protected release verifier.
      // All other sensitive documents still normalize to no-store, including
      // any upstream public-cache or partial private-only directives.
      const current=String(headers.get('cache-control')||'');
      const directives=new Set(current.toLowerCase().split(',').map(value=>value.trim()));
      const ownerPrivateHold=headers.get('x-ekodi-route')==='regional-private-hold'&&
        headers.get('x-ekodi-region-publication')==='private-owner-release-required';
      if(!ownerPrivateHold||!directives.has('private')||!directives.has('no-store')||directives.has('public'))
        headers.set('Cache-Control','no-store');
    }
  }
  headers.delete('X-Powered-By');
  headers.set('X-EKODI-Security-Policy','platform-edge-v2');
  headers.set('X-EKODI-Security-Surface',info.surface);
  return secured;
}

export const PLATFORM_SECURITY_CONSTANTS=Object.freeze({
  STANDARD_BODY_LIMIT,
  LARGE_MEDIA_BODY_LIMIT,
  MAX_QUERY_LENGTH,
  PUBLIC_CACHEABLE_API_PATHS:Object.freeze([...PUBLIC_CACHEABLE_API_PATHS]),
  PUBLIC_CACHEABLE_API_PATTERNS:Object.freeze(PUBLIC_CACHEABLE_API_PATTERNS.map(pattern=>String(pattern))),
  SELF_PROTECTED_PUBLIC_WRITE_PATHS:Object.freeze([...SELF_PROTECTED_PUBLIC_WRITE_PATHS]),
});
