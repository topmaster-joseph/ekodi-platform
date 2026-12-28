import fs from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const CANONICAL_ORIGIN = 'https://ekodi.kr';
// Development staging verification (#6739): an explicit, fixed allowlist of the
// isolated development-account staging hosts. Selectable only when the runner
// declares EKODI_BROWSER_ENVIRONMENT=development; the default stays ekodi.kr.
const DEVELOPMENT_STAGING_ORIGINS = Object.freeze([
  'https://ekodi-admin-staging.ekodi-development.workers.dev',
  'https://ekodi-my-staging.ekodi-development.workers.dev',
]);
export function resolveBrowserOrigin(env=process.env){
  const requested=String(env.EKODI_BROWSER_ORIGIN||'').trim();
  if(!requested||requested===CANONICAL_ORIGIN) return CANONICAL_ORIGIN;
  if(env.EKODI_BROWSER_ENVIRONMENT!=='development'||!DEVELOPMENT_STAGING_ORIGINS.includes(requested)){
    const e=new Error('Browser origin must be ekodi.kr or an allowlisted development staging host');
    e.code='BROWSER_ORIGIN_FORBIDDEN'; throw e;
  }
  return requested;
}
const ORIGIN = resolveBrowserOrigin();
// Cloudflare Access service token, attached only to same-origin staging requests.
const STAGING_ACCESS = ORIGIN!==CANONICAL_ORIGIN && process.env.CF_ACCESS_CLIENT_ID && process.env.CF_ACCESS_CLIENT_SECRET
  ? Object.freeze({'cf-access-client-id':process.env.CF_ACCESS_CLIENT_ID,'cf-access-client-secret':process.env.CF_ACCESS_CLIENT_SECRET})
  : null;
export const VERIFIER_UA_TOKEN='EKODIVerifier/1';
const PROFILE = Object.freeze({
  'compact-mobile': { width:320, height:568, isMobile:true, hasTouch:true },
  'mobile-portrait': { width:390, height:844, isMobile:true, hasTouch:true },
  'mobile-landscape': { width:844, height:390, isMobile:true, hasTouch:true },
  tablet: { width:768, height:1024, isMobile:false, hasTouch:true },
  desktop: { width:1440, height:900, isMobile:false, hasTouch:false },
  // AUTH-INAPP-BROWSER-001 (2026-12-08): KakaoTalk in-app browsers, so 호환(카카오톡 내부 브라우저) is proven
  // in production rather than assumed. The UA strings follow real KakaoTalk builds (Android WebView / iOS WKWebView).
  'kakaotalk-android': { width:390, height:844, isMobile:true, hasTouch:true, userAgent:'Mozilla/5.0 (Linux; Android 14; SM-S921N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36;KAKAOTALK 2410560' },
  'kakaotalk-ios': { width:390, height:844, isMobile:true, hasTouch:true, userAgent:'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0' },
});
// EKODI-AUTH-BROWSER-001 (2026-12-03): opt-in authenticated verification for member pages.
// The one-time login token comes only from the job environment (never the task file),
// only a dedicated system verifier account is used, page text and screenshots are never
// recorded, and only the Supabase auth calls plus an explicit read RPC allowlist may POST.
const AUTH_SUPABASE_ORIGIN='https://renzehysxirjilvdxacv.supabase.co';
// current_site_activity_contexts: STABLE, no writes — the site admin's role lookup (2026-12-07, /cgma/admin/member proof).
// tenant_*_catalog_snapshot: STABLE snapshots the site admin shell reads to build its menu (2026-12-07).
export const AUTH_READ_RPCS=Object.freeze(['mnubiz_alumni_me','mnubiz_alumni_directory','current_site_activity_contexts','tenant_site_service_catalog_snapshot','tenant_ai_tool_catalog_snapshot']);
export function isAllowedAuthenticatedPost(rawUrl){
  let u; try{u=new URL(String(rawUrl||''));}catch{return false;}
  if(u.origin!==AUTH_SUPABASE_ORIGIN) return false;
  if(['/auth/v1/verify','/auth/v1/token','/auth/v1/logout'].includes(u.pathname)) return true;
  const m=u.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
  return Boolean(m&&AUTH_READ_RPCS.includes(m[1]));
}
// ACTIVITY-ROSTER-AUTH-BROWSER-001 (소유자 지시 2026-12-20 '에코디 브라우저로도 로그인 입력이 가능하도록 고도화'):
// 선교회 행사·신청자 화면은 같은 출처 게이트웨이(/mission/api/admin/activity-rpc)로 조회한다. 로그인 점검에서는
// 쓰기 없는 조회 함수만 통과시킨다(pg_proc 확인: INSERT/UPDATE/DELETE 없음). 저장·체크인·포인트·공유·발송은 계속 차단.
// 일부 Chromium 빌드는 postData()가 비어 있고 postDataBuffer()에만 본문이 있다.
export function requestBodyText(req){try{const t=req.postData();if(t!=null)return String(t);}catch{} try{const b=req.postDataBuffer?.();if(b)return Buffer.from(b).toString('utf8');}catch{} return '';}
export const AUTH_GATEWAY_READ_RPCS=Object.freeze(['activity_admin_snapshot','activity_admin_payment_snapshot','activity_admin_message_history','mission_christmas_2026_admin_snapshot']);
export function isAllowedAuthenticatedGatewayPost(rawUrl,postData){
  let u; try{u=new URL(String(rawUrl||''));}catch{return false;}
  if(u.origin!==CANONICAL_ORIGIN||u.pathname!=='/mission/api/admin/activity-rpc'||u.search) return false;
  let body; try{body=JSON.parse(String(postData||''));}catch{return false;}
  return Boolean(body&&typeof body==='object'&&!Array.isArray(body)&&AUTH_GATEWAY_READ_RPCS.includes(body.rpc));
}
// P0-VERIFY-HONESTY-001 (2026-12-07): logged-out checks blocked every Supabase RPC POST, so public
// pages that read through a read-only RPC rendered "불러오지 못했습니다" while the run still reported
// ok:true. Only anon-executable, write-free read RPCs (verified with pg_proc: no INSERT/UPDATE/DELETE)
// may pass; every other non-GET request stays blocked.
// print_price_from / print_price_quote: STABLE 판매가 조회 함수(쓰기 없음, 원가 비공개) — 소유자 요청 2026-12-09로 에코디 브라우저 검증 허용.
export const PUBLIC_READ_RPCS=Object.freeze(['cgma_assembly_2026_read','cgma_programs_public','print_price_from','print_price_quote']);
export function isAllowedPublicReadPost(rawUrl){
  let u; try{u=new URL(String(rawUrl||''));}catch{return false;}
  if(u.origin!==AUTH_SUPABASE_ORIGIN) return false;
  const m=u.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
  return Boolean(m&&PUBLIC_READ_RPCS.includes(m[1]));
}
// Marker ids (never page text) for a page that visibly failed to load its data.
export const VISIBLE_FAILURE_MARKERS=Object.freeze([
  ['load_failed',/불러오지 못했습니다|연결을 확인할 수 없습니다/],
  ['raw_undefined',/(^|[\s:>])undefined($|[\s<])/],
  ['raw_object',/\[object Object\]/],
  ['schema_missing',/PGRST20[0-9]|42P01/],
  ['plain_gateway_error',/owner admin unavailable|Internal Server Error|Bad Gateway/i],
]);
export function visibleFailureMarkers(text){
  const body=String(text||'');
  return VISIBLE_FAILURE_MARKERS.filter(([,re])=>re.test(body)).map(([id])=>id);
}
// CGMA-ACCOUNTING-WRITE-CANARY-001 (owner approval 2026-12-08): a logged-in canary may save and delete
// one entry in the sandbox year 2000 ledger (no Google Sheet tab) — nothing else. The accounting server
// enforces the same rule for the verifier account, so a wrong click cannot reach a real year.
export const CGMA_ACCOUNTING_CANARY_POLICY='cgma-accounting-canary-2000';
const CGMA_ACCOUNTING_API='/storage/api/control/storage/google/cheonggye-accounting';
// BBQCG-ADMIN-AUTH-BROWSER-001 (소유자 승인 2026-12-28): 비비큐 매장 관리 화면 로그인 점검. 이 점검에서만, 비비큐 매장의
// STABLE 조회 함수(쓰기 없음, pg_proc 확인)만 통과한다. 근무·급여·계약 저장은 모두 차단된다.
export const BBQCG_ADMIN_READ_POLICY='bbqcg-admin-read';
export const BBQCG_ADMIN_READ_RPCS=Object.freeze(['store_operating_space_snapshot','business_os_store_admin_snapshot','store_delivery_platform_admin_snapshot','delivery_commerce_admin_snapshot','store_user_site_admin_snapshot_v3','store_staff_year_snapshot','store_clock_admin_snapshot','store_employers_snapshot']);
function isAllowedBbqcgAdminRead(method,u,body){
  if(method!=='POST'||u.origin!==AUTH_SUPABASE_ORIGIN||u.search) return false;
  const m=u.pathname.match(/^\/rest\/v1\/rpc\/([a-z0-9_]+)$/);
  if(!m||!BBQCG_ADMIN_READ_RPCS.includes(m[1])) return false;
  try{const b=JSON.parse(String(body||''));return (b.p_slug??b.p_operating_slug??b.p_workspace_key)==='bbqcg';}catch{return false;}
}
export function isAllowedCanaryMutation(policy,method,rawUrl,body){
  let u; try{u=new URL(String(rawUrl||''));}catch{return false;}
  if(policy===BBQCG_ADMIN_READ_POLICY) return isAllowedBbqcgAdminRead(method,u,body);
  if(policy===GONGBANG_REQUEST_CANARY_POLICY) return isAllowedGongbangCanary(method,u,body);
  if(policy===GONGBANG_STAFF_CANARY_POLICY) return isAllowedGongbangStaffCanary(method,u,body);
  if(policy!==CGMA_ACCOUNTING_CANARY_POLICY) return false;
  if(u.origin!==ORIGIN||u.searchParams.get('year')!=='2000') return false;
  if(method==='POST') return u.pathname===CGMA_ACCOUNTING_API+'/entries';
  if(method==='DELETE') return new RegExp('^'+CGMA_ACCOUNTING_API.replace(/[/]/g,'\\/')+'\\/entries\\/[0-9a-f-]{36}$').test(u.pathname);
  return false;
}
// GONGBANG-REQUEST-CANARY-001 (owner instruction 2026-12-08 '에코디 브라우저로 직접해'): the logged-in
// system verifier may submit ONE Gongbang production request whose idea carries the '[EKODI 점검]' marker,
// and cancel its own still-'received' request — nothing else. RLS already limits the verifier to its own
// rows; the job deletes every verifier Gongbang row afterwards and proves zero remain.
export const GONGBANG_REQUEST_CANARY_POLICY='gongbang-request-canary';
export const GONGBANG_CANARY_MARKER='[EKODI 점검]';
// GONGBANG-STAFF-CANARY-001 (owner decision 2026-12-08 option 1): a job-scoped Gongbang staff verifier may read
// the staff lists and save a reply on exactly ONE request — the one the job seeded, whose id the job passes in
// EKODI_BROWSER_CANARY_TARGET — with a '[EKODI 점검]' note. Real member requests can never be written.
export const GONGBANG_STAFF_CANARY_POLICY='gongbang-staff-canary';
const STAFF_READ_RPCS=new Set(['/rest/v1/rpc/gongbang_admin_requests','/rest/v1/rpc/gongbang_admin_partners','/rest/v1/rpc/gongbang_staff_list']);
const REQUEST_STATUSES=new Set(['received','reviewing','answered','closed','cancelled']);
function canaryTarget(){ const v=String(process.env.EKODI_BROWSER_CANARY_TARGET||'').trim().toLowerCase(); return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(v)?v:''; }
function isAllowedGongbangStaffCanary(method,u,body){
  if(u.origin!==AUTH_SUPABASE_ORIGIN) return false;
  if(method==='POST'&&STAFF_READ_RPCS.has(u.pathname)){ const b=String(body||'').trim(); return b==='{}'||/^\{"p_limit":\d{1,3}\}$/.test(b); }
  if(method!=='PATCH'||u.pathname!=='/rest/v1/gongbang_requests') return false;
  const target=canaryTarget(); if(!target) return false;
  const keys=[...u.searchParams.keys()];
  if(keys.length!==1||u.searchParams.get('id')!=='eq.'+target) return false;
  let data; try{data=JSON.parse(String(body||''));}catch{return false;}
  return data&&!Array.isArray(data)&&Object.keys(data).sort().join(',')==='staff_note,status'&&REQUEST_STATUSES.has(data.status)
    &&typeof data.staff_note==='string'&&data.staff_note.startsWith(GONGBANG_CANARY_MARKER)&&data.staff_note.length<=200;
}
const MUTATION_POLICIES=new Set([CGMA_ACCOUNTING_CANARY_POLICY,GONGBANG_REQUEST_CANARY_POLICY,GONGBANG_STAFF_CANARY_POLICY,BBQCG_ADMIN_READ_POLICY]);
const UUID_RE=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function isAllowedGongbangCanary(method,u,body){
  if(u.origin!==AUTH_SUPABASE_ORIGIN||u.pathname!=='/rest/v1/gongbang_requests') return false;
  let data; try{data=JSON.parse(String(body||''));}catch{return false;}
  if(!data||typeof data!=='object'||Array.isArray(data)) return false;
  if(method==='POST') return typeof data.idea==='string'&&data.idea.startsWith(GONGBANG_CANARY_MARKER)&&data.status===undefined&&data.staff_note===undefined&&Number(data.quantity)===1;
  if(method==='PATCH'){
    const id=String(u.searchParams.get('id')||'').replace(/^eq\./,'');
    return u.searchParams.get('status')==='eq.received'&&UUID_RE.test(id)&&JSON.stringify(data)==='{"status":"cancelled"}';
  }
  return false;
}
function authHandoffHash(){
  const v=String(process.env.EKODI_BROWSER_AUTH_HANDOFF_HASH||'').trim();
  if(!/^[a-f0-9]{20,128}$/i.test(v)) fail('BROWSER_AUTH_HANDOFF_MISSING','Authenticated task requires a one-time handoff from the job environment');
  return v;
}
const ACTIONS = new Set(['goto','click','fill','select','press','waitFor','assertText','assertHidden','assertDisabled','assertTable','snapshot','screenshot','layoutAudit']);
// SITE-AI-SELF-INSPECTION-001 (2026-12-06): structure-only admin layout audit. Returns marker ids,
// counts, offsets and short UI control labels; never page text, field values or personal data.
export const LAYOUT_AUDIT_MARKERS=Object.freeze([
  ['managed_site_not_found',/managed_site_not_found/],
  ['frame_blocked',/ERR_BLOCKED_BY_RESPONSE|이\(가\) 차단됨|refused to connect/],
  ['raw_undefined',/(^|[\s:>])undefined($|[\s<])/],
  ['raw_object',/\[object Object\]/],
  ['raw_nan',/(^|\s)NaN(원|$|\s)/],
  ['load_failed',/데이터를 불러오지 못했습니다|불러오지 못했습니다/],
  ['schema_missing',/목회 데이터 기반 준비 필요|PGRST20[0-9]|42P01/],
  ['auth_wall',/ROLE_NOT_ALLOWED|CHURCH_STAFF_REQUIRED|권한이 없습니다|로그인이 필요합니다|교적부 보호/],
  ['still_loading',/확인하고 있습니다\.?$|불러오는 중입니다\.?$/],
]);
const SAFE_KEYS = new Set(['Enter','Tab','Escape','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Home','End','PageUp','PageDown','Space']);

const clean=(value,max=300)=>String(value??'').trim().slice(0,max);
const now=()=>new Date().toISOString();
/** Early, synthetic-only paint observers. No URLs, element details, user data or events leave this page. */
export function installSyntheticPaintObservers(){
  const metrics={lcpCandidateMs:null,layoutShiftSumToSettle:null};
  Object.defineProperty(window,'__EKODI_SYNTHETIC_PAINT__',{value:metrics,configurable:false});
  if(typeof PerformanceObserver!=='function')return;
  const supported=PerformanceObserver.supportedEntryTypes||[];
  if(supported.includes('largest-contentful-paint')){
    try{
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          if(Number.isFinite(entry.startTime)&&entry.startTime>=0)
            metrics.lcpCandidateMs=Math.round(entry.startTime);
        }
      }).observe({type:'largest-contentful-paint',buffered:true});
    }catch{}
  }
  if(supported.includes('layout-shift')){
    metrics.layoutShiftSumToSettle=0;
    try{
      new PerformanceObserver(list=>{
        for(const entry of list.getEntries()){
          if(!entry.hadRecentInput&&Number.isFinite(entry.value)&&entry.value>=0)
            metrics.layoutShiftSumToSettle=Math.round((metrics.layoutShiftSumToSettle+entry.value)*10000)/10000;
        }
      }).observe({type:'layout-shift',buffered:true});
    }catch{metrics.layoutShiftSumToSettle=null;}
  }
}

/** Numeric-only synthetic resource timing: bounded, no URLs or response bodies.
 * Initiator counts are browser categories, not precise CSS blocking diagnoses.
 * Captured after the short synthetic settle; never real-user RUM/p75. */
export function collectSyntheticResourceSummary(){
  if(typeof performance==='undefined'||typeof performance.getEntriesByType!=='function')return null;
  let entries;
  try{entries=performance.getEntriesByType('resource');}catch{return null;}
  if(!Array.isArray(entries))return null;
  const limit=500;
  const counts={script:0,link:0,css:0,img:0,fetch:0,xmlhttprequest:0,other:0};
  let maxDurationMs=null,observedBytes=0,bytesSamples=0;
  for(const entry of entries.slice(0,limit)){
    // Never access resource URLs, response bodies, elements or session state.
    const type=Object.prototype.hasOwnProperty.call(counts,entry.initiatorType)?entry.initiatorType:'other';
    counts[type]++;
    if(Number.isFinite(entry.duration)&&entry.duration>=0){
      const ms=Math.round(entry.duration);
      maxDurationMs=maxDurationMs===null?ms:Math.max(maxDurationMs,ms);
    }
    if(Number.isFinite(entry.transferSize)&&entry.transferSize>0){
      observedBytes+=entry.transferSize;
      bytesSamples++;
    }
  }
  return {
    observedCount:Math.min(entries.length,limit),
    truncated:entries.length>limit,
    initiatorCounts:counts,
    slowestDurationMs:maxDurationMs,
    observedTransferKiB:bytesSamples?Math.round(observedBytes/1024):null,
    transferSizeSamples:bytesSamples,
  };
}

/** Synthetic page.goto(domcontentloaded) timing only (excludes pacing/settle); not LCP or real-user p75. */
export function summarizeNativeNavigationPerformance(samples=[]) {
  const values=samples.map(s=>Number(s.elapsedMs)).filter(n=>Number.isFinite(n)&&n>=0).sort((a,b)=>a-b);
  if(!values.length)return {navigations:0,p50Ms:null,p95Ms:null,maxMs:null};
  const pct=p=>values[Math.min(values.length-1,Math.max(0,Math.ceil(p*values.length)-1))];
  return {navigations:values.length,p50Ms:pct(0.50),p95Ms:pct(0.95),maxMs:values.at(-1)};
}


function fail(code,message){ const e=new Error(message||code); e.code=code; throw e; }

/** Navigation guard: evaluated at the network interception layer, before a
 * redirect or popup document request can leave the owned browser. */
export function shouldBlockNativeTopLevelNavigation(rawUrl, allowedOrigin=ORIGIN) {
  try {
    const url=new URL(String(rawUrl??''));
    return !['https:','http:'].includes(url.protocol) || url.origin!==allowedOrigin ||
      Boolean(url.username||url.password);
  } catch { return true; }
}

/** Keep useful browser evidence without preserving authentication URLs, tokens,
 * emails or phone numbers. Sanitization happens BEFORE writing/returning JSON. */
export function redactNativeBrowserUrl(raw) {
  try {
    const value=String(raw??'');
    const relative=value.startsWith('/')&&!value.startsWith('//');
    const u=new URL(value, CANONICAL_ORIGIN);
    if(u.protocol!=='https:' && u.protocol!=='http:') return '[redacted-url]';
    let pathname=u.pathname;
    // Cloudflare challenges embed bearer-like nonces in path segments.
    if(pathname.startsWith('/cdn-cgi/challenge-platform/'))
      pathname='/cdn-cgi/challenge-platform/[redacted]';
    else pathname=pathname.split('/').map(segment=>{
      const decoded=segment.replace(/%[0-9a-f]{2}/ig,'');
      return (decoded.length>46 || /(?:token|session|credential|secret|key|auth|jwt)/i.test(decoded) &&
        decoded.length>16) ? '[redacted]' : segment;
    }).join('/');
    // Query values and fragments can contain state, one-time codes and PII.
    return (relative?'':u.origin)+pathname;
  } catch { return '[redacted-url]'; }
}
function redactNativeDiagnostic(value) {
  return String(value??'')
    .replace(/https?:\/\/[^\s"'<>]+/g, s=>redactNativeBrowserUrl(s))
    .replace(/(bearer\s+)[a-z0-9._~+/=-]+/gi,'$1[redacted]')
    .replace(/((?:api[-_]?key|access[-_]?token|refresh[-_]?token|client[-_]?secret|password|session|authorization)\s*[:=]\s*)[^\s,;]+/gi,'$1[redacted]')
    .replace(/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/gi,'[redacted-email]')
    .replace(/(?:\+82[\s-]?)?0?1\d[\s-]?\d{3,4}[\s-]?\d{4}/g,'[redacted-phone]');
}
export function sanitizeNativeBrowserFailure(error) {
  const code=/^[A-Z][A-Z0-9_]{2,64}$/.test(String(error?.code||''))?error.code:'BROWSER_WORKER_FAILED';
  return sanitizeNativeBrowserReceipt({ok:false,code,message:clean(error?.message||'Browser task failed',500),completedAt:now(),...(error?.diagnostics&&typeof error.diagnostics==='object'?{diagnostics:error.diagnostics}:{})});
}

export function sanitizeNativeBrowserReceipt(report) {
  const urlFields=new Set(['url','finalUrl','path','targetUrl']);
  const visit=(value,key='',depth=0)=>{
    if(depth>12) return '[redacted-depth]';
    if(typeof value==='string'){
      if(key==='canonicalOrigin') return value===CANONICAL_ORIGIN ? value : '[redacted-origin]';
      if(urlFields.has(key)) return redactNativeBrowserUrl(value);
      return redactNativeDiagnostic(value);
    }
    if(Array.isArray(value)) return value.map(item=>visit(item,'',depth+1));
    if(value&&typeof value==='object') return Object.fromEntries(
      Object.entries(value).map(([k,v])=>[k,visit(v,k,depth+1)]));
    return value;
  };
  return visit(report);
}


function safePath(value){
  const raw=clean(value,1200)||'/';
  let url;
  try { url=new URL(raw,ORIGIN); } catch { fail('BROWSER_URL_INVALID','Invalid browser target'); }
  if(url.origin!==ORIGIN) fail('BROWSER_ORIGIN_FORBIDDEN',ORIGIN===CANONICAL_ORIGIN?'Browser navigation must stay on canonical ekodi.kr':'Browser navigation must stay on the allowlisted staging origin');
  if(url.username||url.password) fail('BROWSER_USERINFO_FORBIDDEN','URL userinfo is forbidden');
  return url.pathname+url.search+url.hash;
}
function selector(value){
  const v=clean(value,300);
  if(!v) fail('BROWSER_SELECTOR_REQUIRED','Selector is required');
  return v;
}
function textValue(value,max=1000){ return String(value??'').slice(0,max); }

// assertTable (2026-12-07): checks a member list's shape — row count, sort order, a column's format — INSIDE the
// page and returns only counts and pass/fail. Cell values (names, phone numbers, amounts) never leave the browser
// context: not into the worker, the receipt, the log or a failure message. That is what lets the authenticated
// lane prove member-list behaviour without ever recording personal information.
const TABLE_PARSERS = new Set(['date','number','text']);
export function tableAssertion(item={}){
  const column=Number(item.column);
  if(!Number.isInteger(column)||column<0||column>30) fail('BROWSER_TABLE_COLUMN_INVALID','assertTable column must be 0..30');
  const order=item.order==null?'':clean(item.order,8);
  if(order&&order!=='asc'&&order!=='desc') fail('BROWSER_TABLE_ORDER_INVALID','assertTable order must be asc or desc');
  const parse=clean(item.parse,10)||'text';
  if(!TABLE_PARSERS.has(parse)) fail('BROWSER_TABLE_PARSE_INVALID','assertTable parse must be date, number or text');
  const cellPattern=item.cellPattern==null?'':String(item.cellPattern);
  if(cellPattern.length>120) fail('BROWSER_TABLE_PATTERN_INVALID','assertTable cellPattern is too long');
  if(cellPattern){ try{ new RegExp(cellPattern,'u'); }catch{ fail('BROWSER_TABLE_PATTERN_INVALID','assertTable cellPattern is not a valid pattern'); } }
  const minRows=item.minRows==null?1:Number(item.minRows), maxRows=item.maxRows==null?10000:Number(item.maxRows);
  if(!Number.isInteger(minRows)||!Number.isInteger(maxRows)||minRows<0||maxRows<minRows||maxRows>10000) fail('BROWSER_TABLE_ROWS_INVALID','assertTable minRows/maxRows invalid');
  return {type:'assertTable',selector:selector(item.selector),column,order,parse,cellPattern,minRows,maxRows};
}
// Runs in the page. Returns numbers only.
export function tableAssertionInPage(rows,spec){
  const key=(text)=>{
    if(spec.parse==='date'){const m=String(text).match(/(\d{2,4})\D+(\d{1,2})\D+(\d{1,2})/);if(!m)return null;const y=Number(m[1].length===2?'20'+m[1]:m[1]);return y*10000+Number(m[2])*100+Number(m[3]);}
    if(spec.parse==='number'){const d=String(text).replace(/[^\d.-]/g,'');return d===''?null:Number(d);}
    return String(text).trim();
  };
  const cells=rows.map(r=>{const c=(r.cells||r.children||[])[spec.column];return c?String(c.innerText??c.textContent??'').trim():null;});
  const missingCells=cells.filter(c=>c==null).length;
  const pattern=spec.cellPattern?new RegExp(spec.cellPattern,'u'):null;
  const patternMismatches=pattern?cells.filter(c=>c!=null&&!pattern.test(c)).length:0;
  let orderViolations=0,firstViolationRow=-1,unparsed=0;
  if(spec.order){
    const keys=cells.map(c=>c==null?null:key(c));unparsed=keys.filter(k=>k==null).length;
    const collator=new Intl.Collator('ko-KR',{numeric:true});
    for(let i=1;i<keys.length;i++){const a=keys[i-1],b=keys[i];if(a==null||b==null)continue;
      const cmp=typeof a==='number'&&typeof b==='number'?a-b:collator.compare(String(a),String(b));
      if(spec.order==='desc'?cmp<0:cmp>0){orderViolations++;if(firstViolationRow<0)firstViolationRow=i;}}
  }
  return {rows:rows.length,missingCells,patternMismatches,orderViolations,firstViolationRow,unparsed};
}
export function tableAssertionVerdict(spec,stats){
  const problems=[];
  if(stats.rows<spec.minRows||stats.rows>spec.maxRows) problems.push(`row count ${stats.rows} outside ${spec.minRows}..${spec.maxRows}`);
  if(stats.missingCells) problems.push(`${stats.missingCells} rows lack column ${spec.column}`);
  if(stats.patternMismatches) problems.push(`${stats.patternMismatches} cells do not match the expected format`);
  if(stats.unparsed) problems.push(`${stats.unparsed} cells could not be read as ${spec.parse}`);
  if(stats.orderViolations) problems.push(`${stats.orderViolations} rows out of ${spec.order} order (first at row ${stats.firstViolationRow})`);
  return problems;
}

export function normalizeTask(raw={}){
  const deviceProfile=clean(raw.deviceProfile,40)||'desktop';
  if(!PROFILE[deviceProfile]) fail('BROWSER_DEVICE_PROFILE_INVALID','Unsupported device profile');
  const actions=Array.isArray(raw.actions)?raw.actions:[];
  if(actions.length>30) fail('BROWSER_TOO_MANY_ACTIONS','Too many browser actions');
  const normalized=actions.map((item,index)=>{
    const type=clean(item?.type,40);
    if(!ACTIONS.has(type)) fail('BROWSER_ACTION_INVALID',`Unsupported browser action at ${index}`);
    if(type==='goto') return {type,path:safePath(item.path||item.url||'/')};
    if(type==='assertTable') return tableAssertion(item);
    if(type==='click') return {type,selector:selector(item.selector)};
    if(type==='fill') return {type,selector:selector(item.selector),value:textValue(item.value)};
    // Dropdown choice by option value only (no labels/indices): short safe token.
    if(type==='select'){ const v=String(item.value??''); if(!/^[a-z0-9_-]{1,40}$/i.test(v)) fail('BROWSER_ACTION_INVALID','select value must be a short option token'); return {type,selector:selector(item.selector),value:v}; }
    if(type==='press'){
      const key=clean(item.key,40);
      if(!SAFE_KEYS.has(key)) fail('BROWSER_KEY_INVALID','Unsupported key');
      return {type,selector:selector(item.selector),key};
    }
    if(type==='waitFor') return {type,selector:selector(item.selector),timeoutMs:Math.min(Math.max(Number(item.timeoutMs)||5000,100),15000)};
    if(type==='assertHidden'||type==='assertDisabled') return {type,selector:selector(item.selector)};
    if(type==='assertText') {
      const value=textValue(item.text,500);
      if(!value) fail('BROWSER_ASSERT_TEXT_REQUIRED','assertText requires text');
      return {type,text:value};
    }
    if(type==='screenshot') return {type,name:clean(item.name,80)||`shot-${index+1}`,fullPage:item.fullPage!==false};
    if(type==='layoutAudit') return {type,label:clean(item.label,60)||`audit-${index+1}`};
    return {type};
  });
  return {
    taskId:clean(raw.taskId,120)||`browser-${Date.now()}`,
    path:safePath(raw.path||'/'),
    deviceProfile,
    allowMutation:raw.allowMutation===true,
    authenticated:raw.authenticated===true,
    mutationPolicy:raw.authenticated===true&&MUTATION_POLICIES.has(raw.mutationPolicy)?raw.mutationPolicy:'',
    actions:normalized,
    timeoutMs:Math.min(Math.max(Number(raw.timeoutMs)||60000,5000),120000),
  };
}

async function readTask(){
  const file=clean(process.env.EKODI_BROWSER_TASK_FILE,1000);
  if(file) return JSON.parse(await fs.readFile(file,'utf8'));
  const json=process.env.EKODI_BROWSER_TASK_JSON;
  if(json) return JSON.parse(json);
  return { path:'/', deviceProfile:'desktop', actions:[{type:'snapshot'},{type:'screenshot',name:'default'}] };
}

async function ensureDir(dir){ await fs.mkdir(dir,{recursive:true}); }

export async function runTask(rawTask, options={}){
  const task=normalizeTask(rawTask);
  const artifactRoot=path.resolve(options.artifactRoot||process.env.EKODI_BROWSER_ARTIFACT_DIR||'artifacts/background-browser-worker');
  const taskDir=path.join(artifactRoot,task.taskId.replace(/[^a-zA-Z0-9._-]/g,'_'));
  await ensureDir(taskDir);
  const { chromium }=await import('playwright');
  // A GitHub-hosted isolated runner already includes signed system Chromium.
  // This explicit allowlist prevents arbitrary executable selection and avoids
  // downloading an additional browser for every read-only EKODI sandbox test.
  const runtimeBrowser=clean(process.env.EKODI_NATIVE_CHROME||'',180);
  if(runtimeBrowser&&!['/usr/bin/chromium','/usr/bin/google-chrome'].includes(runtimeBrowser))
    fail('BROWSER_EXECUTABLE_FORBIDDEN','Native browser path must be the installed runner Chromium');
  // Preserve canonical locked-down default browser startup exactly; the
  // allowlisted system Chromium is an opt-in, never a silent security fallback.
  const browser=runtimeBrowser
    ? await chromium.launch({headless:true,executablePath:runtimeBrowser})
    : await chromium.launch({headless:true});
  const device=PROFILE[task.deviceProfile];
  const context=await browser.newContext({
    viewport:{width:device.width,height:device.height},
    isMobile:device.isMobile,
    hasTouch:device.hasTouch,
    // EKODI-VERIFIER-UA-001: default profiles keep the honest HeadlessChrome identity plus the EKODI token,
    // so the Shared Site traffic governor does not shed its own release verification as a crawler.
    // In-app profiles (KakaoTalk) keep their exact UA: it is what the in-app detection reads, and it is
    // not a crawler UA.
    ...(device.userAgent?{userAgent:device.userAgent}:{userAgent:`Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/${browser.version()} Safari/537.36 ${VERIFIER_UA_TOKEN}`}),
    acceptDownloads:false,
  });
  const page=await context.newPage();
  // Install prior to each document request: getEntriesByType() cannot retrieve LCP.
  await page.addInitScript(installSyntheticPaintObservers);
  const consoleErrors=[],pageErrors=[],requestFailures=[],httpErrorResponses=[],blockedMutations=[],blockedExternalNavigations=[];
  const visibleFailures=[];
  const supabaseCalls=[],documentLoads=[];
  let quotaCircuit=null;
  page.on('console',msg=>{ if(msg.type()==='error') consoleErrors.push(clean(msg.text(),500)); });
  page.on('pageerror',err=>pageErrors.push({
    name:clean(err?.name||'Error',120),
    message:clean(err?.message||err,500),
    stack:clean(err?.stack||'',2400),
    url:clean(page.url(),500),
  }));
  page.on('requestfailed',req=>requestFailures.push({url:clean(req.url(),500),failure:clean(req.failure()?.errorText,200)}));
  page.on('request',req=>{
    try{const u=new URL(req.url());
      if(u.hostname.endsWith('.supabase.co')&&supabaseCalls.length<60)supabaseCalls.push(req.method()+' '+clean(u.pathname,120));
      if(req.isNavigationRequest()&&req.frame().parentFrame()===null&&documentLoads.length<20)documentLoads.push(clean(u.pathname,120));
    }catch{}
  });
  page.on('response',res=>{
    const status=res.status();
    if(status>=400){
      const row={url:clean(res.url(),500),status,statusText:clean(res.statusText(),120),resourceType:clean(res.request().resourceType(),80)};
      httpErrorResponses.push(row);
      // Auth error codes only (e.g. otp_expired); never tokens or bodies of other endpoints.
      if(/\/auth\/v1\/verify$/.test(new URL(res.url()).pathname))
        res.json().then(b=>{row.authError=clean(b?.error_code||b?.code||'',60);row.authMessage=clean(b?.msg||b?.message||'',160);}).catch(()=>{});
    }
    if(status===429 && new URL(res.url()).origin===ORIGIN){
      // Three layers can answer 429 (Cloudflare zone rule, edge traffic shield, traffic governor crawler shed).
      // Keep only their identifying, non-secret headers so the source of the 429 is knowable afterwards.
      const h=res.headers(),source={};
      for(const name of ['server','cf-ray','retry-after','x-ekodi-traffic-shield','x-ekodi-traffic-policy','x-ekodi-traffic-tier','x-ekodi-traffic-reasons','x-ekodi-service'])if(h[name])source[name]=clean(h[name],120);
      quotaCircuit={status,path:clean(new URL(res.url()).pathname,200),resourceType:clean(res.request().resourceType(),40),source};
    }
  });

  // Context routing covers both the initial tab and popups; page.route alone
  // cannot intercept every newly opened top-level document request.
  context.on('page',opened=>{if(opened!==page) opened.close().catch(()=>{});});
  await context.route('**/*',async route=>{
    const req=route.request();
    const method=req.method().toUpperCase();
    let mainFrameNavigation=false;
    if(req.isNavigationRequest()){
      try { mainFrameNavigation=req.frame().parentFrame()===null; }
      catch { mainFrameNavigation=true; } // popup's first document
    }
    if(mainFrameNavigation && shouldBlockNativeTopLevelNavigation(req.url())){
      // No URLs, query strings, host names or auth state enter the receipt.
      blockedExternalNavigations.push({code:'BROWSER_REDIRECT_ORIGIN_FORBIDDEN'});
      return route.abort('blockedbyclient');
    }
    if(quotaCircuit) return route.abort('blockedbyclient'); // CF-QUOTA-001: stop new production requests
    if(!task.allowMutation && !['GET','HEAD','OPTIONS'].includes(method)){
      // EKODI-AUTH-BROWSER-001: only Supabase auth calls and allowlisted read RPCs may pass.
      if(!(isAllowedCanaryMutation(task.mutationPolicy,method,req.url(),requestBodyText(req)) || (method==='POST' && ((task.authenticated && (isAllowedAuthenticatedPost(req.url()) || isAllowedAuthenticatedGatewayPost(req.url(),requestBodyText(req)))) || isAllowedPublicReadPost(req.url()))))){
        // ACTIVITY-ROSTER-AUTH-BROWSER-002: 막힌 요청의 경로·조회 함수 이름·본문 길이만 남긴다(본문 내용은 남기지 않음).
        let blockedPath='',blockedRpc='',bodyLength=-1;
        try{blockedPath=clean(new URL(req.url()).pathname,200);}catch{}
        try{const raw=requestBodyText(req)||null;bodyLength=raw==null?-1:String(raw).length;const name=JSON.parse(String(raw||'{}'))?.rpc;if(/^[a-z0-9_]{1,64}$/.test(String(name||'')))blockedRpc=String(name);}catch{}
        blockedMutations.push({method,url:clean(req.url(),500),path:blockedPath,rpc:blockedRpc,bodyLength});
        return route.abort('blockedbyclient');
      }
    }
    if(STAGING_ACCESS && new URL(req.url()).origin===ORIGIN)
      return route.continue({headers:{...req.headers(),...STAGING_ACCESS}});
    return route.continue();
  });

  const startedAt=now();
  const deadline=Date.now()+task.timeoutMs;
  // Omit query values, response bodies and credentials from the quota evidence.
  const quotaDetails=()=>quotaCircuit?' path='+quotaCircuit.path+' resource='+quotaCircuit.resourceType+(Object.keys(quotaCircuit.source||{}).length?' source='+JSON.stringify(quotaCircuit.source):''):'';
  const results=[];
  const screenshots=[];
  const recoveredNavigations=[];
  const navigationTimings=[];
  const remaining=()=>Math.max(100,deadline-Date.now());
  // Pace both desktop and mobile read-only navigation across canonical sites.
  // Avoid the previous 500ms desktop burst (12 registered routes) and keep
  // CF-QUOTA-001 immediate circuit break with no retry on 429 or Error 1027.
  let lastNavigationAt=0;
  const goto=async p=>{
    if(quotaCircuit) fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open before navigation'+quotaDetails()+'; no retry');
    if(Date.now()>=deadline) fail('BROWSER_TASK_TIMEOUT','Browser task timed out');
    const canonicalPath=safePath(p);
    const target=ORIGIN+canonicalPath;
    // Do not include the required Cloudflare request pacing in page-load metrics.
    let pacingWaitMs=0;
    for(let attempt=0;attempt<3;attempt++){
      const minimumGap=2200;
      const pause=Math.max(0,minimumGap-(Date.now()-lastNavigationAt));
      if(pause>0){
        const paceStartedAt=Date.now();
        await page.waitForTimeout(Math.min(pause,remaining()));
        pacingWaitMs+=Date.now()-paceStartedAt;
      }
      if(Date.now()>=deadline) fail('BROWSER_TASK_TIMEOUT','Browser task timed out');
      const documentReadyStartedAt=Date.now();
      const startingResponses=httpErrorResponses.length;
      const startingPageErrors=pageErrors.length;
      const startingConsoleErrors=consoleErrors.length;
      let response;
      try {
        response=await page.goto(target,{waitUntil:'domcontentloaded',timeout:Math.min(30000,remaining())});
      } catch(error) {
        if(blockedExternalNavigations.length) fail('BROWSER_REDIRECT_ORIGIN_FORBIDDEN','External top-level navigation blocked before request');
        if(quotaCircuit) fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open during navigation'+quotaDetails()+'; no retry');
        throw error;
      }
      const domContentLoadedElapsedMs=Date.now()-documentReadyStartedAt;
      lastNavigationAt=Date.now();
      if(new URL(page.url()).origin!==ORIGIN) fail('BROWSER_REDIRECT_ORIGIN_FORBIDDEN','Navigation escaped canonical origin');
      const status=response?.status()??null;
      if(status===429 || quotaCircuit)
        fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open: HTTP 429'+quotaDetails()+'; no retry or further requests');
      if(status!==null && status>=400) {
        const text=await page.locator('body').innerText({timeout:Math.min(2000,remaining())}).catch(()=>'');
        if(/Error 1027|temporarily rate limited|reached their plan limits/i.test(text.slice(0,2500)))
          fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open: Cloudflare 1027; no retry or further requests');
      }
      // Allow dynamic imports to settle only while the quota circuit remains closed.
      const settleStartedAt=Date.now();
      await page.waitForTimeout(Math.min(task.deviceProfile.includes('mobile')?650:250,remaining()));
      const settleWaitMs=Date.now()-settleStartedAt;
      if(quotaCircuit) fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open after navigation'+quotaDetails()+'; no retry');
      const transient=[502,503,504];
      const subresourceErrors=httpErrorResponses.slice(startingResponses).filter(item=>
        item.url.startsWith(ORIGIN+'/') && transient.includes(item.status));
      const transientStatus=transient.includes(status)?status:subresourceErrors[0]?.status;
      if(transientStatus){
        const record={path:canonicalPath,attempt:attempt+1,status:transientStatus,recovered:false,
          pageErrors:pageErrors.slice(startingPageErrors),
          httpErrors:httpErrorResponses.slice(startingResponses)};
        recoveredNavigations.push(record);
        if(attempt===2 || remaining()<4000) fail('BROWSER_NAVIGATION_THROTTLED',
          'Navigation '+canonicalPath+' returned transient HTTP '+transientStatus+' after bounded retry');
        // Keep an explicit recovery trail instead of contaminating the final page's
        // validation with a discarded navigation's errors.
        pageErrors.splice(startingPageErrors);
        consoleErrors.splice(startingConsoleErrors);
        httpErrorResponses.splice(startingResponses);
        const headerRetry=Number(response?.headers()?.['retry-after']||0);
        const backoff=Math.min(12000,Math.max(2500*(attempt+1),Number.isFinite(headerRetry)?headerRetry*1000:0));
        await page.waitForTimeout(Math.min(backoff,remaining()));
        continue;
      }
      if(status!==null && status>=400) fail('BROWSER_NAVIGATION_HTTP_ERROR','Navigation '+canonicalPath+' returned HTTP '+status);
      for(const record of recoveredNavigations) if(record.path===canonicalPath) record.recovered=true;
      // Read only numeric Navigation/Paint Timing entries; never collect URLs,
      // queries, resource names, user IDs, cookies or session details.
      const browserTiming=await page.evaluate(()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        const fcp=performance.getEntriesByType('paint').find(entry=>entry.name==='first-contentful-paint');
        const millis=value=>Number.isFinite(value)&&value>=0?Math.round(value):null;
        return {
          ttfbMs:nav?millis(nav.responseStart-nav.requestStart):null,
          domContentLoadedMs:nav?millis(nav.domContentLoadedEventEnd-nav.startTime):null,
          fcpMs:fcp?millis(fcp.startTime):null,
          // The 250/650ms synthetic settle is not a final page-lifetime LCP/CLS.
          lcpCandidateMs:Number.isFinite(window.__EKODI_SYNTHETIC_PAINT__?.lcpCandidateMs)
            ?window.__EKODI_SYNTHETIC_PAINT__.lcpCandidateMs:null,
          layoutShiftSumToSettle:Number.isFinite(window.__EKODI_SYNTHETIC_PAINT__?.layoutShiftSumToSettle)
            ?window.__EKODI_SYNTHETIC_PAINT__.layoutShiftSumToSettle:null,
        };
      }).catch(()=>({ttfbMs:null,domContentLoadedMs:null,fcpMs:null,lcpCandidateMs:null,layoutShiftSumToSettle:null}));
      // Synthetic Chromium only. This Performance API read adds no network
      // traffic; bounded counts and durations are all that leave the page.
      const resourceSummary=await page.evaluate(collectSyntheticResourceSummary).catch(()=>null);
      navigationTimings.push({path:canonicalPath,elapsedMs:domContentLoadedElapsedMs,
        pacingWaitMs,settleWaitMs,ttfbMs:browserTiming.ttfbMs,
        domContentLoadedMs:browserTiming.domContentLoadedMs,fcpMs:browserTiming.fcpMs,
        lcpCandidateMs:browserTiming.lcpCandidateMs,layoutShiftSumToSettle:browserTiming.layoutShiftSumToSettle,
        resourceSummary,attempts:attempt+1,status});
      return {url:page.url(),status};
    }
    fail('BROWSER_NAVIGATION_THROTTLED','Navigation '+canonicalPath+' exhausted attempts');
  };

  // Authenticated: the one-time token rides only in the first navigation's fragment; receipts drop fragments.
  try{
    results.push({type:'initial-goto',...(task.authenticated?{authenticated:true,...(await goto(task.path.split('#')[0]+'#ekodi_token='+authHandoffHash()+'&ekodi_type=magiclink'))}:await goto(task.path))});
    for(let i=0;i<task.actions.length;i++){
      if(quotaCircuit) fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open during browser actions'+quotaDetails()+'; no further requests');
      if(Date.now()>=deadline) fail('BROWSER_TASK_TIMEOUT','Browser task timed out');
      const action=task.actions[i];
      if(action.type==='goto'){ results.push({type:'goto',...(await goto(action.path))}); continue; }
      if(action.type==='click'){
        await page.locator(action.selector).first().click({timeout:Math.min(10000,remaining())});
        await page.waitForTimeout(200);
        if(new URL(page.url()).origin!==ORIGIN) fail('BROWSER_REDIRECT_ORIGIN_FORBIDDEN','Click navigation escaped canonical origin');
        results.push({type:'click',selector:action.selector,url:page.url()}); continue;
      }
      if(action.type==='select'){
        await page.locator(action.selector).first().selectOption(action.value,{timeout:Math.min(10000,remaining())});
        results.push({type:'select',selector:action.selector,value:action.value}); continue;
      }
      if(action.type==='fill'){
        await page.locator(action.selector).first().fill(action.value,{timeout:Math.min(10000,remaining())});
        results.push({type:'fill',selector:action.selector,valueLength:action.value.length}); continue;
      }
      if(action.type==='press'){
        await page.locator(action.selector).first().press(action.key,{timeout:Math.min(10000,remaining())});
        await page.waitForTimeout(150);
        if(new URL(page.url()).origin!==ORIGIN) fail('BROWSER_REDIRECT_ORIGIN_FORBIDDEN','Key navigation escaped canonical origin');
        results.push({type:'press',selector:action.selector,key:action.key,url:page.url()}); continue;
      }
      if(action.type==='waitFor'){
        await page.locator(action.selector).first().waitFor({state:'visible',timeout:Math.min(action.timeoutMs,remaining())});
        results.push({type:'waitFor',selector:action.selector,visible:true}); continue;
      }
      if(action.type==='assertTable'){
        await page.locator(action.selector).first().waitFor({state:'attached',timeout:Math.min(10000,remaining())}).catch(()=>{});
        const stats=await page.$$eval(action.selector,new Function('rows','spec','return ('+tableAssertionInPage.toString()+')(rows,spec)'),action);
        const counts={rows:Number(stats.rows)||0,missingCells:Number(stats.missingCells)||0,patternMismatches:Number(stats.patternMismatches)||0,orderViolations:Number(stats.orderViolations)||0,firstViolationRow:Number(stats.firstViolationRow),unparsed:Number(stats.unparsed)||0};
        const problems=tableAssertionVerdict(action,counts);
        if(problems.length) fail('BROWSER_ASSERT_TABLE_FAILED',`Table ${action.selector} column ${action.column}: ${problems.join('; ')}`);
        results.push({type:'assertTable',selector:action.selector,column:action.column,order:action.order||null,parse:action.parse,rows:counts.rows,passed:true});continue;
      }
      if(action.type==='assertHidden'||action.type==='assertDisabled'){
        // No hidden-or-disabled assertion may silently pass for a missing
        // control. These checks read DOM state only and cannot click, mutate,
        // navigate or download member data.
        const target=page.locator(action.selector).first();
        if(await target.count()!==1)fail('BROWSER_ASSERT_CONTROL_MISSING','Required control missing: '+action.selector);
        const passed=action.type==='assertHidden'?await target.isHidden():await target.isDisabled();
        if(!passed)fail('BROWSER_ASSERT_CONTROL_STATE_FAILED','Control is not '+(action.type==='assertHidden'?'hidden: ':'disabled: ')+action.selector);
        results.push({type:action.type,selector:action.selector,passed:true});continue;
      }
      if(action.type==='assertText'){
        const body=(await page.locator('body').innerText({timeout:Math.min(10000,remaining())})).slice(0,100000);
        if(!body.includes(action.text)) fail('BROWSER_ASSERT_TEXT_FAILED',`Expected text not found: ${action.text.slice(0,120)}`);
        results.push({type:'assertText',text:action.text,matched:true}); continue;
      }
      if(action.type==='snapshot'){
        let snap=null;
        for(let attempt=0;attempt<3;attempt++){
          try{
            await page.waitForLoadState('domcontentloaded',{timeout:Math.min(3000,remaining())}).catch(()=>{});
            snap=await page.evaluate(()=>({
              title:document.title,
              url:location.href,
              readyState:document.readyState,
              bodyText:(document.body?.innerText||'').slice(0,4000),
              userAiEntryCount:document.querySelectorAll('aside[data-ekodi-user-ai-entry],.ekodi-user-ai-entry').length,
              scrollWidth:document.documentElement.scrollWidth,
              clientWidth:document.documentElement.clientWidth,
              scrollHeight:document.documentElement.scrollHeight,
              clientHeight:document.documentElement.clientHeight,
            }));
            break;
          }catch(error){
            const transient=/Execution context was destroyed|Cannot find context/i.test(String(error?.message||error));
            if(!transient||attempt===2)throw error;
            await page.waitForTimeout(250);
          }
        }
        snap.visibleFailureMarkers=visibleFailureMarkers(snap.bodyText);
        if(snap.visibleFailureMarkers.length) visibleFailures.push({url:snap.url,markers:snap.visibleFailureMarkers});
        if(task.authenticated) snap.bodyText='[authenticated-redacted]';
        results.push({type:'snapshot',...snap,horizontalOverflow:snap.scrollWidth>snap.clientWidth+1}); continue;
      }
      if(action.type==='layoutAudit'){
        await page.waitForTimeout(400);
        const markerSources=LAYOUT_AUDIT_MARKERS.map(([id,re])=>[id,re.source,re.flags]);
        const audit=await page.evaluate(markerSources=>{
          const norm=t=>String(t||'').replace(/\s+/g,' ').trim();
          const body=(document.body?.innerText||'').slice(0,200000);
          const markers=markerSources.filter(([,src,flags])=>new RegExp(src,flags).test(body)).map(([id])=>id);
          const main=document.querySelector('main');const panel=document.getElementById('mainPanel');
          let offsetLeft=null,offsetRight=null,centered=false;
          if(main&&panel&&panel.offsetParent!==null){
            const m=main.getBoundingClientRect(),p=panel.getBoundingClientRect(),cs=getComputedStyle(main);
            offsetLeft=Math.round(p.left-(m.left+parseFloat(cs.paddingLeft||'0')));
            offsetRight=Math.round((m.right-parseFloat(cs.paddingRight||'0'))-p.right);
            centered=offsetLeft>48&&Math.abs(offsetLeft-offsetRight)<=24;
          }
          const navEls=[...document.querySelectorAll('[data-ekodi-admin-nav] a,[data-ekodi-admin-nav] span[data-admin-nav-group]')];
          const navLabels=navEls.map(el=>norm(el.textContent)).filter(Boolean);
          const navSeen=new Set();const duplicateNavKeys=[];
          for(const el of navEls){const label=norm(el.textContent);if(!label)continue;const key=(String(el.getAttribute('href')||'').match(/\/admin\/([a-z][a-z0-9-]*)/)||[])[1]||'';if(navSeen.has(label)){if(key)duplicateNavKeys.push(key);}else navSeen.add(label);}
          const dup=list=>{const c=new Map();for(const x of list)c.set(x,(c.get(x)||0)+1);return [...c].filter(([,n])=>n>1).map(([k])=>k.slice(0,24)).slice(0,10);};
          const controls=panel?[...panel.querySelectorAll('button,a.button')].filter(el=>!el.closest('table,tr,li,datalist')&&el.offsetParent!==null).map(el=>norm(el.textContent)).filter(t=>t&&t.length<=24):[];
          const frames=panel?panel.querySelectorAll('iframe').length:0;
          const panelTextLength=panel?norm(panel.innerText).length:0;
          return {markers,offsetLeft,offsetRight,centered,duplicateNavLabels:dup(navLabels),duplicateNavKeys:duplicateNavKeys.slice(0,10),duplicateControlLabels:dup(controls),iframes:frames,panelVisible:Boolean(panel&&panel.offsetParent!==null),panelTextLength,horizontalOverflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1,path:location.pathname};
        },markerSources);
        results.push({type:'layoutAudit',label:action.label,...audit}); continue;
      }
      if(action.type==='screenshot'){
        if(task.authenticated) fail('BROWSER_AUTH_SCREENSHOT_FORBIDDEN','Authenticated checks never record screenshots');
        const filename=`${String(i+1).padStart(2,'0')}-${action.name.replace(/[^a-zA-Z0-9._-]/g,'_')}.png`;
        const target=path.join(taskDir,filename);
        await page.screenshot({path:target,fullPage:action.fullPage});
        const stat=await fs.stat(target);
        screenshots.push({name:action.name,file:filename,bytes:stat.size});
        results.push({type:'screenshot',name:action.name,file:filename,bytes:stat.size});
      }
    }

    if(quotaCircuit) fail('CF_QUOTA_CIRCUIT_OPEN','CF-QUOTA-001 circuit open before success receipt'+quotaDetails()+'; no false PASS');
    if(blockedExternalNavigations.length) fail('BROWSER_REDIRECT_ORIGIN_FORBIDDEN','External top-level navigation blocked before request');
    if(task.authenticated){
      // Revoke the verifier's refresh tokens so nothing outlives this run.
      await page.evaluate(async origin=>{
        const key=Object.keys(localStorage).find(k=>/^sb-.*-auth-token$/.test(k));
        const token=key?JSON.parse(localStorage.getItem(key)||'{}').access_token:'';
        if(token) await fetch(origin+'/auth/v1/logout?scope=global',{method:'POST',headers:{authorization:'Bearer '+token,apikey:'sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_'}}).catch(()=>{});
        localStorage.clear();
      },AUTH_SUPABASE_ORIGIN).catch(()=>{});
      results.push({type:'auth-logout',attempted:true});
    }
    const finalUrl=page.url();
    if(new URL(finalUrl).origin!==ORIGIN) fail('BROWSER_FINAL_ORIGIN_FORBIDDEN','Final browser origin is not canonical');
    // P0-VERIFY-HONESTY-002 (2026-12-08): a page that answered 200 but visibly says its data failed to load
    // (불러오지 못했습니다·undefined·게이트웨이 평문 …) is not a pass in ANY lane. Decided once here, so every
    // workflow that runs this worker (deploy lanes, native smokes, logged-in checks) gets the same verdict.
    // Only marker ids and paths leave the browser — never page text.
    if(visibleFailures.length){
      const e=new Error('Page visibly failed: '+visibleFailures.map(v=>{try{return new URL(v.url).pathname+' ['+v.markers.join(',')+']';}catch{return '['+v.markers.join(',')+']';}}).join('; ').slice(0,400));
      e.code='BROWSER_VISIBLE_FAILURE';
      e.diagnostics={visibleFailures:visibleFailures.slice(0,10)};
      throw e;
    }
    const report={
      ok:true,
      policyId:'EKODI-BROWSER-WORKER-001',
      routingPolicy:'EKODI-VIRTUALIZATION-ROUTING-001',
      virtualizationProvider:'ekodi-background-browser-worker',
      virtualizationProviderType:'native',
      mode:'ekodi-owned-background-browser',
      taskId:task.taskId,
      startedAt,
      completedAt:now(),
      canonicalOrigin:ORIGIN,
      finalUrl,
      deviceProfile:task.deviceProfile,
      viewport:{width:device.width,height:device.height},
      headless:true,
      ephemeralContext:true,
      activeUserProfileReused:false,
      clipboardShared:false,
      hostInputInjection:false,
      allowMutation:task.allowMutation,
      authenticated:task.authenticated,
      blockedMutations,
      visibleFailures,
      blockedExternalNavigationCount:blockedExternalNavigations.length,
      recoveredNavigations,
      performance:summarizeNativeNavigationPerformance(navigationTimings),
      navigationTimings,
      results,
      screenshots,
      consoleErrors:consoleErrors.slice(0,20),
      pageErrors:pageErrors.slice(0,20),
      requestFailures:requestFailures.slice(0,20),
      httpErrorResponses:httpErrorResponses.slice(0,40),
      supabaseCalls,
      documentLoads,
    };
    const safeReport=sanitizeNativeBrowserReceipt(report);
    await fs.writeFile(path.join(taskDir,'result.json'),JSON.stringify(safeReport,null,2));
    return safeReport;
  } catch(error) {
    // Failure diagnostics without page text: where the browser ended, after which step, and which requests failed.
    try{ error.diagnostics={...(error.diagnostics&&typeof error.diagnostics==='object'?error.diagnostics:{}),finalUrl:page.url(),title:clean(await page.title().catch(()=>''),120),completedSteps:results.length,lastStep:results.at(-1)?.type||'',httpErrorResponses:httpErrorResponses.slice(0,20),pageErrorCount:pageErrors.length,blockedMutationCount:blockedMutations.length,blockedMutationSummary:blockedMutations.slice(0,6).map(b=>({method:b.method,path:b.path||'',rpc:b.rpc||'',bodyLength:b.bodyLength??-1})),requestFailures:requestFailures.slice(0,10),supabaseCalls:supabaseCalls.slice(0,20),
      // #pageState is the admin shell's own one-line status (code-generated, not member data) — tells "권한 없음" from "불러오는 중".
      pageState:clean(await page.locator('#pageState').first().textContent({timeout:1000}).catch(()=>''),160)}; }catch{}
    throw error;
  } finally {
    await context.close().catch(()=>{});
    await browser.close().catch(()=>{});
  }
}

const invoked=process.argv[1]&&path.resolve(process.argv[1])===path.resolve(fileURLToPath(import.meta.url));
if(invoked){
  // A malformed task file also needs the same redacted failure envelope.
  Promise.resolve().then(readTask).then(runTask)
    .then(result=>console.log(JSON.stringify(result)))
    .catch(error=>{
      console.error(JSON.stringify(sanitizeNativeBrowserFailure(error)));
      process.exitCode=1;
    });
}
