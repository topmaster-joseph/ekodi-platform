import { ekodiAuthLock } from './auth-lock.js?v=20261215-1';
import { isLoginBusy, lockLogin, unlockLogin, watchGoogleButton } from './login-lock.js?v=20261107-login-lock-1';
import { ensureMemberConsent } from './member-consent.js?v=20261203-member-consent-1';
const SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
const IDENTITY=`${SUPABASE_URL}/functions/v1/identity-api`;
const WORKSPACE_KEY_RE=/^[a-z]+:[a-zA-Z0-9:_-]+$/;
const timeout=(promise,ms,label)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(label||'timeout')),ms))]);
function fetchTimed(url,options={},ms=10000){const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),ms);return fetch(url,{...options,signal:controller.signal}).finally(()=>clearTimeout(timer))}

const realms={
  portal:{name:'EKODI',returnTo:'https://ekodi.kr/',open:true,kind:'portal'},
  seonammedi:{name:'서남권국립의대',returnTo:'https://seonammedi.kr/',origins:['https://seonammedi.kr','https://www.seonammedi.kr','https://xn--3e0b8b58jw4co4mnpll3k.kr','https://www.xn--3e0b8b58jw4co4mnpll3k.kr'],open:true,kind:'seonammedi'},
  space:{name:'EKODI 운영공간',returnTo:'https://ekodi.kr/',origins:['https://ekodi.kr'],open:true,kind:'space'},
  'my':{name:'My EKODI',returnTo:'https://ekodi.kr/my/',open:true,kind:'my'},
  ai:{name:'EKODI AI',returnTo:'https://ekodi.kr/ai/',origins:['https://ekodi.kr'],open:true,kind:'ai'},
  community:{name:'Community',returnTo:'https://ekodi.kr/community/',open:true,kind:'community'},
  singles:{name:'EKODI 동행',returnTo:'https://ekodi.kr/singles/',origins:['https://ekodi.kr'],open:true,kind:'singles'},
  church:{name:'EKODI Church',returnTo:'https://ekodi.kr/ekodichurch/',origins:['https://ekodi.kr'],open:true,kind:'church'},
  biz:{name:'EKODI Biz',returnTo:'https://ekodi.kr/ekodibiz/',open:true,kind:'biz'},
  print:{name:'에코디인쇄',returnTo:'https://ekodi.kr/print/',origins:['https://ekodi.kr'],open:true,kind:'print'},
  gongbang:{name:'에코디공방',returnTo:'https://ekodi.kr/gongbang/',origins:['https://ekodi.kr'],open:true,kind:'gongbang'},
  trade:{name:'EKODI Trading',returnTo:'https://ekodi.kr/ekodibiz/trade/',open:true,kind:'trade'},
  mall:{name:'EKODI Mall',returnTo:'https://ekodi.kr/ekodimall',origins:['https://ekodi.kr'],open:true,kind:'mall'},
  pay:{name:'EKODI Pay',returnTo:'https://ekodi.kr/ekodipay/',open:true,kind:'pay'},
  books:{name:'EKODI Books',returnTo:'https://ekodi.kr/books/',open:true,kind:'books'},
  funding:{name:'에코디 펀딩',returnTo:'https://ekodi.kr/funding/studio',origins:['https://ekodi.kr'],open:true,kind:'funding'},
  lab:{name:'EKODI Lab',returnTo:'https://ekodi.kr/ekodilab/',open:true,kind:'lab'},
  mission:{name:'EKODI Mission',returnTo:'https://ekodi.kr/ekodimission/',adminReturnTo:'https://ekodi.kr/ekodimission/admin',origins:['https://ekodi.kr'],open:true,kind:'mission'},
  edu:{name:'EKODI Education',returnTo:'https://ekodi.kr/edu/',open:true,kind:'edu'},
  learn:{name:'EKODI Learning Fabric',returnTo:'https://ekodi.kr/learn',origins:['https://ekodi.kr'],open:true,kind:'learn',operatingModel:'public-service'},
  media:{name:'EKODI Media',returnTo:'https://ekodi.kr/media/',open:true,kind:'media'},
  social:{name:'EKODI Social',returnTo:'https://ekodi.kr/social/',open:true,kind:'social'},
  energy:{name:'Energy AI',returnTo:'https://ekodi.kr/energy/',open:true,kind:'energy'},
  work:{name:'에코디워크 · 구인구직',returnTo:'https://ekodi.kr/work',origins:['https://ekodi.kr'],open:true,kind:'work'},
  messenger:{name:'EKODI Messenger',returnTo:'https://ekodi.kr/messenger',open:true,kind:'messenger'},
  invest:{name:'EKODI Investment',returnTo:'https://ekodi.kr/invest/',open:true,kind:'invest'},
  support:{name:'EKODI Support AI',returnTo:'https://ekodi.kr/support/',open:true,kind:'support'},
  publishing:{name:'에코디출판',returnTo:'https://ekodi.kr/publishing/',open:true,kind:'publishing'},
  management:{name:'에코디경영',returnTo:'https://ekodi.kr/management/',origins:['https://ekodi.kr'],open:true,kind:'management'},
  money:{name:'EKODI Money',returnTo:'https://ekodi.kr/money/',origins:['https://ekodi.kr'],open:true,kind:'money'},
  mail:{name:'EKODI Mail',returnTo:'https://ekodi.kr/mail',open:true,kind:'mail'},
  live:{name:'EKODI Live',returnTo:'https://ekodi.kr/live',open:true,kind:'live'},
  cloud:{name:'EKODI Cloud',returnTo:'https://ekodi.kr/cloud/',open:true,kind:'cloud'},
  cafe:{name:'EKODI Cafe',returnTo:'https://ekodi.kr/cafe/',open:true,kind:'cafe'},
  // 청계면상인회: site=cgma logins (관리자 /cgma/admin/*, 정회원 등) return to the exact CGMA page they started
  // from (AUTH-RETURN-CONTINUITY-001). Without this realm they fell back to the portal and landed on the homepage.
  // 협동조합(희년세상·열린유통): /jubilee, /open 관리자·조합원 로그인은 출발한 협동조합 화면으로 돌아간다.
  // 이 realm이 없으면 portal로 처리되어 에코디 첫화면(https://ekodi.kr/)에 떨어졌다(2026-11-04).
  coop:{name:'협동조합',returnTo:'https://ekodi.kr/business-coop/',origins:['https://ekodi.kr'],open:true,kind:'coop'},
  cgma:{name:'청계면상인회',returnTo:'https://ekodi.kr/cgma/',origins:['https://ekodi.kr','https://cgma.or.kr','https://www.cgma.or.kr'],open:true,kind:'cgma'},
  'cgma-client':{name:'청계면상인회',returnTo:'https://ekodi.kr/cgma/client/',origins:['https://ekodi.kr','https://cgma.or.kr','https://cgma.ekodi.kr'],open:false,kind:'cgma-client'},
  'jadam-client':{name:'자담치킨 목포대점 고객관리',returnTo:'https://ekodi.kr/jadam/marketing/',origins:['https://jadam.ai.ekodi.kr','https://jadam.ekodi.kr'],open:false,kind:'jadam-client'},
  'pizzamaru-client':{name:'피자마루 목포대점 고객관리',returnTo:'https://ekodi.kr/pizzamaru/marketing/',origins:['https://pizzamaru.ai.ekodi.kr','https://pizzamaru.ekodi.kr'],open:false,kind:'pizzamaru-client'},
  'yogurt-client':{name:'요거트퍼플 목포대점 고객관리',returnTo:'https://ekodi.kr/yogurt/marketing/',origins:['https://yogurt.ai.ekodi.kr','https://yogurt.ekodi.kr'],open:false,kind:'yogurt-client'}
};
const params=new URLSearchParams(location.search);
const site=params.get('site')||'portal';
const DIRECT_LOGIN=params.get('direct')==='1'&&params.get('manage')!=='1'&&params.get('review')!=='1';
const CHOOSE_ACCOUNT=site==='seonammedi'&&params.get('select_account')==='1';
const SWITCH_ACCOUNT_REQUESTED=params.get('switch')==='1';
const CHURCH_CHOOSE_ACCOUNT=site==='church'&&params.get('select_account')==='1';
// Store administrators must be able to choose the explicitly delegated Google identity.
const SPACE_CHOOSE_ACCOUNT=site==='space'&&params.get('select_account')==='1';
// 동행: 저장된 로그인으로 자동 진행하지 않고 매번 Google 계정을 고르게 한다(2026-10-28).
const SINGLES_CHOOSE_ACCOUNT=site==='singles'&&params.get('select_account')==='1';
// Platform admin tools (/admin/site-admins, /admin/people) let the operator pick the
// Google account explicitly instead of reusing whatever provider session is stored.
const ADMIN_TOOL_CHOOSE_ACCOUNT=site==='portal'&&params.get('select_account')==='1';
const PREOPENED_BRIDGE=DIRECT_LOGIN&&!CHOOSE_ACCOUNT&&params.get('bridge')==='preopened'&&!SPACE_CHOOSE_ACCOUNT;
const GOOGLE_BRIDGE_ORIGIN=location.origin;
if(PREOPENED_BRIDGE)document.documentElement.dataset.adminDirectBridge='1';
const EXPECTED_ACCOUNT=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(params.get('expected_account')||'').trim())?String(params.get('expected_account')).trim().toLowerCase():'';
const FORCE_ACCOUNT=params.get('force_account')==='1'&&Boolean(EXPECTED_ACCOUNT);
const requestedWorkspaceRaw=String(params.get('workspace')||'').trim();
const REQUESTED_WORKSPACE=requestedWorkspaceRaw.length<=180&&WORKSPACE_KEY_RE.test(requestedWorkspaceRaw)?requestedWorkspaceRaw:'';
async function manifestRealm(id){
  if(!id)return null;
  try{
    const response=await fetchTimed('https://ekodi.kr/shell/manifest.json',{cache:'no-store'},5000);
    if(!response.ok)return null;
    const manifest=await response.json();
    const service=manifest?.services?.find(item=>item.id===id);
    if(!service?.url)return null;
    const serviceUrl=new URL(service.url);
    if(serviceUrl.protocol!=='https:')return null;
    return {name:service.name||service.shortName||id,returnTo:serviceUrl.href,origins:[serviceUrl.origin],open:true,kind:id,operatingModel:service.operatingModel||'',userAccessPolicy:service.userAccessPolicy||null};
  }catch{return null}
}
function implicitEkodiRealm(id){
  const value=String(id||'').trim().toLowerCase();
  if(!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value)||value==='portal')return null;
  // Unknown realm IDs cannot mint new production web subdomains; use registered manifest or portal.
  return null;
}
// A realm listed above needs no manifest lookup; asking anyway delayed the login buttons.
const manifestConfig=Object.hasOwn(realms,site)?null:await manifestRealm(site);
const baseConfig=realms[site]||manifestConfig||implicitEkodiRealm(site)||realms.portal;
const config={...baseConfig,operatingModel:manifestConfig?.operatingModel||baseConfig.operatingModel||'',userAccessPolicy:manifestConfig?.userAccessPolicy||baseConfig.userAccessPolicy||null};
const commonServiceEntry=config.operatingModel==='shared-service';
function safeReturn(raw){
  const fallback=new URL(config.kind==='mission'&&DIRECT_LOGIN&&config.adminReturnTo?config.adminReturnTo:config.returnTo);
  if(!raw)return fallback.href;
  try{
    const target=new URL(raw);
    const allowedOrigins=new Set(config.origins||[fallback.origin]);
    const hostname=target.hostname.toLowerCase();
    const cgmaPlatform=config.kind==='cgma-client'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/cgma'||target.pathname.startsWith('/cgma/'));
    const coopPlatform=config.kind==='coop'&&target.origin==='https://ekodi.kr'&&['/jubilee','/open','/business-coop','/jubilee-distribution','/open-distribution'].some(root=>target.pathname===root||target.pathname.startsWith(root+'/'));
    const seonammediCanonical=config.kind==='seonammedi'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/seonammedi'||target.pathname.startsWith('/seonammedi/'));
    // A site-specific login may return only to that site's registered host or canonical mount.
    // Never silently accept /my or another EKODI workspace as a SeonamMedi return target.
    const prefix=fallback.pathname.replace(/\/$/,'');
    const sameCanonicalPath=target.origin==='https://ekodi.kr'&&fallback.origin==='https://ekodi.kr'&&(prefix?(target.pathname===prefix||target.pathname.startsWith(prefix+'/')):(config.kind==='space'||(config.kind==='portal'&&target.pathname==='/')));
    // Provider-independent admin handoff is a single fixed, same-origin
    // callback, never an arbitrary external admin redirect.
    const adminReturn=config.kind==='portal'&&target.origin==='https://ekodi.kr'
      &&target.pathname==='/auth/'&&target.searchParams.get('site')==='admin'
      &&target.searchParams.get('via')==='ekodi'
      &&target.searchParams.get('return_to')?.startsWith('https://ekodi.kr/admin/')
      &&![...target.searchParams.keys()].some(key=>!['site','via','return_to'].includes(key));
    const adminToolReturn=config.kind==='portal'&&target.origin==='https://ekodi.kr'
      &&['/admin/site-admins','/admin/site-admins/','/admin/people','/admin/people/'].includes(target.pathname);
    // Guro resident petition (member history / committee admin) returns to its own same-origin page.
    const guroReturn=config.kind==='portal'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/guro'||target.pathname.startsWith('/guro/'));
    // Shared QR attendance (/checkin) returns to the scanned check-in or staff QR page (EKODI-PRESENCE-QR-001).
    const checkinReturn=config.kind==='portal'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/checkin'||target.pathname.startsWith('/checkin/'));
    // Regional admin workspaces (청계잇다·청계패스) send site=portal&direct=1 and must come back
    // to the admin page that asked for login, not the EKODI home (owner report 2026-12-08).
    const regionAdminReturn=config.kind==='portal'&&target.origin==='https://ekodi.kr'&&['/cheonggye/admin','/cgpass/admin'].some(root=>target.pathname===root||target.pathname.startsWith(root+'/'));
    // AUTH-RETURN-PREVIOUS-PAGE-001 (2026-12-19 소유자 지시): 모든 사이트는 로그인 후 에코디 첫화면·마이에코디가 아니라 직전 페이지로 돌아간다.
    // 따로 정해진 영역이 없는 로그인(portal — 경영동문회·목포노회·매장 등 등록되지 않은 사이트, 링크에 site가 없던 로그인)은 같은 출처
    // 에코디 화면이면 그 화면으로 돌아간다. 로그인 화면(/auth)·플랫폼 관리 콘솔(/admin, 자체 관리자 로그인)·내부 주소는 제외.
    const previousPage=config.kind==='portal'&&target.origin==='https://ekodi.kr'&&!PREVIOUS_PAGE_BLOCKED.test(target.pathname);
    const internalEkodi=adminReturn||adminToolReturn||guroReturn||regionAdminReturn||checkinReturn||(config.kind==='seonammedi'?seonammediCanonical:(config.kind==='cgma-client'?cgmaPlatform:(config.kind==='coop'?coopPlatform:sameCanonicalPath)));
    const trustedLegacy=target.origin!=='https://ekodi.kr'&&allowedOrigins.has(target.origin);
    // 실시간 영상채팅(/meet/<site>/): any EKODI site login returns to the meeting page that asked for it.
    const meetReturn=target.origin==='https://ekodi.kr'&&/^\/meet\/(?:[a-z0-9][a-z0-9-]{0,40}\/?)?$/.test(target.pathname);
    // Short public paths (/mission, /church) are the canonical brand URLs since 2026-11-29; accept them as the same site.
    const missionShort=config.kind==='mission'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/mission'||target.pathname.startsWith('/mission/'));
    const churchShort=config.kind==='church'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/church'||target.pathname.startsWith('/church/'));
    const missionPath=config.kind!=='mission'||missionShort||meetReturn||(target.origin==='https://ekodi.kr'&&(target.pathname==='/ekodimission'||target.pathname.startsWith('/ekodimission/')));
    const churchLive=config.kind==='church'&&target.origin==='https://ekodi.kr'&&(target.pathname==='/live/church'||target.pathname.startsWith('/live/church/'));
    const churchPath=config.kind!=='church'||churchLive||churchShort||meetReturn||(target.origin==='https://ekodi.kr'&&(target.pathname==='/ekodichurch'||target.pathname.startsWith('/ekodichurch/')));
    if(target.protocol!=='https:'||target.username||target.password||(!trustedLegacy&&!internalEkodi&&!churchLive&&!missionShort&&!churchShort&&!meetReturn&&!previousPage)||!missionPath||!churchPath)return fallback.href;
    target.hash='';
    if(previousPage&&!(trustedLegacy||internalEkodi||churchLive||missionShort||churchShort||meetReturn))PREVIOUS_PAGE_ONLY.add(target.href);
    return target.href;
  }catch{return fallback.href}
}
// 직전 페이지 복귀 대상에서 빼는 주소. PREVIOUS_PAGE_ONLY: 이 규칙으로만 허용된 같은 출처 화면 — 그 화면은 이 로그인 화면이 저장한
// 로그인 세션을 그대로 쓰므로 일회용 토큰을 주소에 붙이지 않는다(routeTarget).
const PREVIOUS_PAGE_BLOCKED=/^\/(?:auth|admin|api|workspace-api|shell)(?:\/|$)/i;
const PREVIOUS_PAGE_ONLY=new Set();
const RETURN_TO=safeReturn(params.get('return_to')||params.get('returnTo'));
// 다중 로그인 규칙(헌법 3A-1, v1.27.8): 일반 사용자 화면에서는 어떤 방식도 자동으로 띄우지 않고
// 켜진 모든 로그인 방식(Google·카카오·네이버·이메일)을 나란히 보여 준다. 자동 Google 선택창은 관리자 경로만.
const ADMIN_DIRECT_TARGET=(()=>{try{return /\/admin(?:\/|$)/.test(new URL(RETURN_TO).pathname)}catch{return false}})();
function cancelledLoginTarget(){
  const target=new URL(RETURN_TO);
  if(CHOOSE_ACCOUNT)target.searchParams.delete('compose');
  return target.href;
}
const $=id=>document.getElementById(id);
const show=(id,on=true)=>$(id)?.classList.toggle('hide',!on);
function notice(text,type=''){const el=$('authStatus');if(!el)return;el.textContent=text;el.className=`notice${type?` ${type}`:''}`;el.classList.remove('hide')}
let googleWatch=null;
let preopenedBridgeWindow=null;
let resolvePreopenedBridge=null;
const preopenedBridgeReady=PREOPENED_BRIDGE?new Promise(resolve=>{resolvePreopenedBridge=resolve}):Promise.resolve(null);
function newBridgeState(){return(crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')).replace(/[^a-zA-Z0-9._-]/g,'')}
function waitForBridgeCredential(popup,challenge,state){
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(error,data)=>{if(settled)return;settled=true;window.removeEventListener('message',onMessage);clearTimeout(timer);clearInterval(watch);try{if(!popup.closed)popup.close()}catch{};error?reject(error):resolve(data)};
    const onMessage=event=>{if(event.origin!==GOOGLE_BRIDGE_ORIGIN||event.source!==popup)return;const data=event.data||{};if(data.type!=='ekodi-google-origin-bridge'||data.state!==state||data.nonce!==challenge.nonce||!data.credential)return;finish(null,data)};
    window.addEventListener('message',onMessage);
    const timer=setTimeout(()=>finish(Object.assign(new Error('google_bridge_timeout'),{code:'GOOGLE_BRIDGE_TIMEOUT'})),120000);
    const watch=setInterval(()=>{try{if(popup.closed)finish(Object.assign(new Error('google_bridge_closed'),{code:'GOOGLE_BRIDGE_CLOSED'}))}catch{}},500);
  })
}
async function waitForPreopenedBridge(timeoutMs=6000){
  if(preopenedBridgeWindow)return preopenedBridgeWindow;
  let timer=0;
  try{return await Promise.race([preopenedBridgeReady,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Object.assign(new Error('google_preopened_bridge_not_ready'),{code:'GOOGLE_PREOPENED_BRIDGE_NOT_READY'})),timeoutMs)})])}
  finally{if(timer)clearTimeout(timer)}
}
async function requestPreopenedGoogleCredential(challenge){
  const popup=await waitForPreopenedBridge();
  if(!popup)throw Object.assign(new Error('google_preopened_bridge_missing'),{code:'GOOGLE_PREOPENED_BRIDGE_NOT_READY'});
  try{if(popup.closed)throw Object.assign(new Error('google_bridge_closed'),{code:'GOOGLE_BRIDGE_CLOSED'})}catch(error){if(error?.code)throw error}
  const state=newBridgeState();
  const pending=waitForBridgeCredential(popup,challenge,state);
  popup.postMessage({type:'ekodi-google-origin-bridge-start',clientId:challenge.clientId,nonce:challenge.nonce,state},GOOGLE_BRIDGE_ORIGIN);
  try{popup.focus()}catch{}
  return pending
}
if(PREOPENED_BRIDGE){
  window.addEventListener('message',event=>{
    if(event.origin!==GOOGLE_BRIDGE_ORIGIN||!event.source)return;
    const data=event.data||{};
    if(data.type!=='ekodi-google-origin-bridge-ready')return;
    preopenedBridgeWindow=event.source;
    resolvePreopenedBridge?.(event.source);
    resolvePreopenedBridge=null;
  });
}

let createClient;
try{
  ({createClient}=await timeout(import('./auth-supabase.js?v=2.120.0'),6000,'supabase_cdn_timeout'));
}catch(firstError){
  console.warn('Supabase primary CDN failed, using fallback',firstError);
  try{({createClient}=await timeout(import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm'),6000,'supabase_fallback_timeout'));}
  catch(error){
    console.error('Supabase client unavailable',error);
    $('serviceName').textContent=window.EKODI_LOGIN_SITE_NAME||config.name;
    $('serviceBadge').textContent='연결 실패';
    notice('로그인 모듈을 불러오지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.','error');
    show('googleRetry',true);show('cancelSignedOut',true);
    $('googleRetry').onclick=()=>location.reload();
    throw error;
  }
}

const sb=createClient(SUPABASE_URL,PUBLISHABLE_KEY,{auth:{detectSessionInUrl:true,persistSession:true,lock:ekodiAuthLock}});
let routing=false;
let handlingCredential=false;
let lastHandoffError=null;

$('serviceName').textContent=window.EKODI_LOGIN_SITE_NAME||config.name;
$('serviceBadge').textContent='EKODI';
$('signedOutCopy').textContent=commonServiceEntry?`${config.name}의 실제 기능은 로그인한 무료회원 이상에게 제공됩니다. 로그인 후 원래 이용하던 서비스 위치로 돌아갑니다.`:'EKODI에서 한 번 로그인하면 다른 EKODI 서비스에서도 같은 로그인 상태를 사용합니다.';
show('signedOut',true);show('signedIn',false);show('reviewConsole',false);show('membershipPanel',false);show('identityPanel',false);show('workspacePanel',false);show('requestActions',false);show('freeActions',false);show('approvedActions',false);

async function session(){
  const result=await timeout(sb.auth.getSession(),3500,'session_timeout');
  if(result.error)throw result.error;
  return result.data.session;
}
async function identity(path,options={}){
  const {authenticated=false,session:knownSession=null,...fetchOptions}=options;
  const headers={apikey:PUBLISHABLE_KEY,...(fetchOptions.headers||{})};
  if(authenticated){
    const s=knownSession||await session();
    if(!s)throw new Error('login_required');
    headers.Authorization=`Bearer ${s.access_token}`;
  }
  if(fetchOptions.body&&!headers['content-type'])headers['content-type']='application/json';
  const response=await fetchTimed(`${IDENTITY}${path}`,{...fetchOptions,headers,cache:'no-store'},10000);
  const text=await response.text();let data={};try{data=text?JSON.parse(text):{}}catch{}
  if(!response.ok)throw Object.assign(new Error(data.error||`identity_${response.status}`),{status:response.status,data});
  return data;
}
function loadGoogleLibrary(){
  if(window.google?.accounts?.id)return Promise.resolve();
  return timeout(new Promise((resolve,reject)=>{
    const existing=document.querySelector('script[data-ekodi-google-identity]');
    if(existing){
      if(window.google?.accounts?.id){resolve();return}
      existing.addEventListener('load',resolve,{once:true});
      existing.addEventListener('error',()=>reject(new Error('google_library_failed')),{once:true});
      return;
    }
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';script.async=true;script.defer=true;script.dataset.ekodiGoogleIdentity='true';
    script.addEventListener('load',resolve,{once:true});script.addEventListener('error',()=>reject(new Error('google_library_failed')),{once:true});document.head.append(script);
  }),7000,'google_library_timeout');
}
function trustedSpaceAdminTarget(raw){
  if(site!=='space'||!raw)return null;
  try{
    const target=new URL(raw);
    if(target.protocol!=='https:'||target.username||target.password||target.origin!=='https://ekodi.kr')return null;
    if(!/^\/[a-z0-9-]+\/admin(?:\/|$)/i.test(target.pathname))return null;
    target.hash='';
    return target;
  }catch{return null}
}
function unwrapSpaceMyRelay(target){
  if(site!=='space'||target.origin!=='https://ekodi.kr'||!(target.pathname==='/my'||target.pathname.startsWith('/my/')))return null;
  if(String(target.searchParams.get('from')||'').toLowerCase()!=='space')return null;
  return trustedSpaceAdminTarget(target.searchParams.get('return_to'));
}
function postLoginTarget(){
  const target=new URL(RETURN_TO);
  const directSpaceAdmin=trustedSpaceAdminTarget(target.href);
  if(directSpaceAdmin)return directSpaceAdmin;
  const relayedSpaceAdmin=unwrapSpaceMyRelay(target);
  if(relayedSpaceAdmin)return relayedSpaceAdmin;
  const isPlatformMy=target.origin==='https://ekodi.kr'&&(target.pathname==='/my'||target.pathname.startsWith('/my/'));
  if(isPlatformMy&&!['my','portal'].includes(site))return new URL(config.returnTo);
  return target;
}
function seonamBoardFormReturn(target){return target.pathname==='/board'||target.pathname.startsWith('/board/')}
function routeTarget(proof){
  if(!proof?.tokenHash)throw new Error('identity_handoff_missing');
  const target=postLoginTarget();
  // Only the independent board (/board/*) has a server-side form-POST receiver.
  // Other SeonamMedi pages (/, /?admin_view=…, /?compose=notice) are static and
  // answer POST with HTTP 405, so they receive the one-use token in the fragment.
  if(site==='seonammedi'&&target.origin!=='https://ekodi.kr'&&seonamBoardFormReturn(target)){
    target.hash='';
    const form=document.createElement('form');
    form.method='POST';
    form.action=target.href;
    form.hidden=true;
    const fields={ekodi_auth_return:'1',ekodi_token:proof.tokenHash,ekodi_type:proof.type||'email'};
    for(const [name,value] of Object.entries(fields)){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=String(value||'');form.append(input)}
    document.body.append(form);
    form.submit();
    return;
  }
  if(target.origin===location.origin&&PREVIOUS_PAGE_ONLY.has(target.href)){location.assign(target.href);return;}
  target.hash=new URLSearchParams({ekodi_token:proof.tokenHash,ekodi_type:proof.type||'email'}).toString();
  location.assign(target.href);
}
// AUTH-RETURN-STALL-001 (2026-12-26 소유자 보고: 「원래 보던 화면으로 돌아갑니다」에서 멈춤): 휴대폰 통신이 끊겨 일회용 토큰 요청이
// 서버에 닿지 않으면 화면이 그대로 멈췄다. 선교회·교회 화면과 직전 페이지 복귀 화면은 같은 출처에 저장된 로그인을 그대로 읽으므로 토큰 없이 돌아가도 된다.
const SHARED_RETURN_WAIT_MS=4000;
function sharedSessionTarget(){
  const target=postLoginTarget();
  if(target.origin!==location.origin)return null;
  return ['mission','church'].includes(site)||PREVIOUS_PAGE_ONLY.has(target.href)?target:null;
}
let awaitingAccountChoice=false;
async function handoffExistingSession(s){
  if(awaitingAccountChoice)return false;
  if(routing)return true;
  routing=true;
  lastHandoffError=null;
  // MEMBER-CONSENT-001 (owner request 2026-12-03): whichever login method was used, the
  // EKODI ID agrees to the terms (and optionally enters profile details) once per consent
  // version before returning to the original page. ?consent=1 reopens it to change choices.
  const consent=await ensureMemberConsent(s,{force:params.get('consent')==='1'});
  if(consent==='declined'){
    routing=false;
    try{await timeout(sb.auth.signOut({scope:'local'}),5000,'consent_decline_signout_timeout')}catch(error){console.warn('consent decline signout',error);try{localStorage.removeItem('sb-renzehysxirjilvdxacv-auth-token')}catch{}}
    location.assign(cancelledLoginTarget());
    return true;
  }
  $('serviceBadge').textContent='인증 완료';
  show('googleButtonHost',false);show('googleRetry',false);show('cancelSignedOut',false);
  const who=String(s?.user?.email||'').trim();
  const busyText=who?`${who} 계정으로 로그인되어 있습니다. 원래 보던 화면으로 돌아갑니다. 로그인 중이니 다른 버튼을 누르지 마세요.`:'로그인이 확인되었습니다. 원래 보던 화면으로 돌아갑니다. 로그인 중이니 다른 버튼을 누르지 마세요.';
  lockLogin('',busyText);
  document.documentElement.setAttribute('data-ekodi-login-routing','1');
  const access=$('accessStatus');if(access){access.textContent=busyText;access.className='notice busy';}
  try{
    const direct=sharedSessionTarget();
    let proof;
    try{proof=await timeout(identity('/session/handoff',{method:'POST',authenticated:true,session:s}),direct?SHARED_RETURN_WAIT_MS:12000,'handoff_timeout')}
    catch(error){
      // 서버가 거절한 경우(status 있음)는 기존 복구 절차로 보내고, 응답이 없을 때만 저장된 로그인으로 바로 돌아간다.
      if(!direct||error?.status)throw error;
      console.warn('central session handoff stalled; returning with the shared session',error);
      location.assign(direct.href);
      return true;
    }
    routeTarget(proof);
    return true;
  }catch(error){
    routing=false;
    lastHandoffError=error;
    document.documentElement.removeAttribute('data-ekodi-login-routing');
    unlockLogin();
    console.error('central session handoff',error);
    return false;
  }
}
function recoverableStaleSession(error){
  return Boolean(error&&(error.status===401||error.status===409||error.message==='login_required'||error.message==='session_identity_mismatch'));
}
async function clearStaleSession(){
  routing=false;
  try{
    await timeout(sb.auth.signOut({scope:'local'}),5000,'stale_session_clear_timeout');
  }catch(error){
    console.warn('stale central session signout',error);
    try{localStorage.removeItem('sb-renzehysxirjilvdxacv-auth-token')}catch{}
  }
  lastHandoffError=null;
  routing=false;
}
function showRetry(message){
  routing=false;
  unlockLogin();
  $('serviceBadge').textContent='다시 시도';
  show('googleButtonHost',false);show('googleRetry',true);show('cancelSignedOut',true);
  notice(message,'error');
}
async function handleCredential(response,challenge){
  if(handlingCredential)return;
  if(!response?.credential){showRetry('Google 로그인이 완료되지 않았습니다. 다시 시도해 주세요.');return;}
  handlingCredential=true;
  googleWatch?.settle();
  $('serviceBadge').textContent='확인 중';
  show('googleButtonHost',false);show('googleRetry',false);show('cancelSignedOut',false);
  lockLogin('Google','Google 로그인 중입니다. 계정을 확인한 뒤 원래 보던 화면으로 돌아갑니다.');
  try{
    const proof=await identity('/google/exchange',{method:'POST',body:JSON.stringify({credential:response.credential,nonce:challenge.nonce})});
    const {error}=await timeout(sb.auth.verifyOtp({token_hash:proof.tokenHash,type:proof.type||'email'}),10000,'verify_timeout');
    if(error)throw error;
    const s=await session();
    if(!s)throw new Error('session_not_created');
    handlingCredential=false;
    if(!(await handoffExistingSession(s)))throw new Error('session_handoff_failed');
  }catch(error){
    handlingCredential=false;
    console.error('central identity',error);
    const message=error.message==='challenge_expired_or_used'?'Google 로그인 시간이 만료되었습니다. 다시 시도해 주세요.':error.message==='identity_conflict'?'이 Google 계정은 다른 EKODI 사용자에 연결되어 있습니다. 관리자 확인이 필요합니다.':'Google 로그인을 완료하지 못했습니다. 다시 시도해 주세요.';
    showRetry(message);
  }
}
const CHOOSE_TEXT='사용하실 로그인 방식을 선택해 주세요.';
function googleSkeleton(){
  const box=document.createElement('div');box.className='login-skeleton';box.setAttribute('aria-hidden','true');
  box.append(document.createElement('span'));
  return box;
}
async function renderGoogle(){
  const host=$('googleButtonHost');host.replaceChildren();host.append(googleSkeleton());show('googleButtonHost',true);show('googleRetry',false);show('cancelSignedOut',false);
  $('serviceBadge').textContent='로그인';if(!isLoginBusy())notice(CHOOSE_TEXT);
  document.documentElement.dataset.loginEntry='choose';
  // Load Google's library alongside the challenge, not after it.
  if(!PREOPENED_BRIDGE)loadGoogleLibrary().catch(()=>{});
  try{
    const challenge=await identity('/challenge',{method:'POST'});
    if(PREOPENED_BRIDGE){
      notice('Google 계정 선택창을 여는 중입니다.');
      try{
        const proof=await requestPreopenedGoogleCredential(challenge);
        await handleCredential({credential:proof.credential},challenge);
        return;
      }catch(error){
        console.warn('preopened Google bridge fallback',error);
        document.documentElement.dataset.adminDirectBridge='fallback';
      }
    }
    await loadGoogleLibrary();
    window.google.accounts.id.disableAutoSelect?.();
    window.google.accounts.id.initialize({client_id:challenge.clientId,nonce:challenge.nonce,auto_select:false,use_fedcm_for_button:false,button_auto_select:false,ux_mode:'popup',context:'signin',...(EXPECTED_ACCOUNT?{login_hint:EXPECTED_ACCOUNT}:{}),callback:r=>void handleCredential(r,challenge)});
    const googleButtonOptions={type:'standard',theme:'outline',size:'large',text:'continue_with',shape:'rectangular',logo_alignment:'left',width:Math.min(390,Math.max(260,host.clientWidth||340)),use_fedcm_for_button:true};
    if(CHOOSE_ACCOUNT)googleButtonOptions.use_fedcm_for_button=false;
    if(CHURCH_CHOOSE_ACCOUNT)googleButtonOptions.use_fedcm_for_button=false;
    if(SPACE_CHOOSE_ACCOUNT)googleButtonOptions.use_fedcm_for_button=false;
    if(SINGLES_CHOOSE_ACCOUNT)googleButtonOptions.use_fedcm_for_button=false;
    if(ADMIN_TOOL_CHOOSE_ACCOUNT)googleButtonOptions.use_fedcm_for_button=false;
    host.replaceChildren();
    window.google.accounts.id.renderButton(host,googleButtonOptions);
    googleWatch=watchGoogleButton(host,()=>handlingCredential)||googleWatch;
    if(CHOOSE_ACCOUNT)show('cancelSignedOut',true);
    if(CHURCH_CHOOSE_ACCOUNT)show('cancelSignedOut',true);
    if(SPACE_CHOOSE_ACCOUNT)show('cancelSignedOut',true);
    if(SINGLES_CHOOSE_ACCOUNT)show('cancelSignedOut',true);
    if(ADMIN_TOOL_CHOOSE_ACCOUNT)show('cancelSignedOut',true);
    // The other methods are usable while Google loads: never talk over one that is signing in.
    if(isLoginBusy())return;
    if(DIRECT_LOGIN&&!ADMIN_DIRECT_TARGET){
      notice('사용하실 로그인 방식을 선택해 주세요.');
    }else if(DIRECT_LOGIN){
      notice('Google 계정 선택창을 여는 중입니다.');
      window.google.accounts.id.prompt(notification=>{
        if(notification?.isNotDisplayed?.()||notification?.isSkippedMoment?.())notice('Google 계정 선택창을 바로 열 수 없습니다. 아래 Google 버튼으로 계속해 주세요.');
      });
    }else notice((CHOOSE_ACCOUNT||CHURCH_CHOOSE_ACCOUNT||SPACE_CHOOSE_ACCOUNT||SINGLES_CHOOSE_ACCOUNT||ADMIN_TOOL_CHOOSE_ACCOUNT)?'사용할 계정의 로그인 방식을 선택해 주세요.':CHOOSE_TEXT);
  }catch(error){
    console.error('prepare central identity',error);
    if(PREOPENED_BRIDGE)document.documentElement.dataset.adminDirectBridge='fallback';
    showRetry('Google 로그인을 준비하지 못했습니다. 다시 시도해 주세요.');
  }
}
async function prepare(){
  routing=false;
  show('signedOut',true);show('signedIn',false);show('googleRetry',false);show('cancelSignedOut',false);
  let existing=null;
  try{existing=await session()}catch(error){console.warn('central session bootstrap',error)}
  if(CHOOSE_ACCOUNT){await renderGoogle();return}
  if(CHURCH_CHOOSE_ACCOUNT){await renderGoogle();return}
  if(SPACE_CHOOSE_ACCOUNT){await renderGoogle();return}
  if(SINGLES_CHOOSE_ACCOUNT){await renderGoogle();return}
  if(ADMIN_TOOL_CHOOSE_ACCOUNT){await renderGoogle();return}
  if(existing){
    if(FORCE_ACCOUNT&&String(existing.user?.email||'').trim().toLowerCase()!==EXPECTED_ACCOUNT){await clearStaleSession();await renderGoogle();return}
    // Owner decision 2026-12-04 (supersedes 2026-11-09): an existing EKODI login goes straight
    // to the requested menu/page. The account choice is offered only when explicitly asked
    // for with ?switch=1 (e.g. "다른 계정으로 로그인").
    if(!PREOPENED_BRIDGE&&SWITCH_ACCOUNT_REQUESTED){askContinueOrSwitch(existing);return}
    await continueExistingSession(existing);
    return;
  }
  await renderGoogle();
}
function askContinueOrSwitch(existing){
  awaitingAccountChoice=true;
  const who=String(existing?.user?.email||'').trim();
  $('serviceBadge').textContent='계정 확인';
  show('signedOut',false);show('signedIn',true);
  const email=$('accountEmail');if(email)email.textContent=who||'로그인된 계정';
  const status=$('accessStatus');
  if(status){status.textContent=`${who||'현재'} 계정으로 로그인되어 있습니다. 이 계정으로 계속할까요, 다른 계정으로 로그인할까요?`;status.className='notice';}
  show('accountChoice',true);
  const go=$('continueSignedIn'),other=$('switchAccount');
  if(go)go.onclick=async()=>{awaitingAccountChoice=false;show('accountChoice',false);await continueExistingSession(existing);if(!routing){show('signedIn',false);show('signedOut',true);}};
  if(other)other.onclick=async()=>{
    awaitingAccountChoice=false;
    show('accountChoice',false);
    try{await timeout(sb.auth.signOut({scope:'local'}),5000,'switch_account_signout_timeout')}catch(error){console.warn('switch account signout',error);try{localStorage.removeItem('sb-renzehysxirjilvdxacv-auth-token')}catch{}}
    window.google?.accounts?.id?.disableAutoSelect?.();
    routing=false;
    show('signedIn',false);show('signedOut',true);
    $('serviceBadge').textContent='계정 선택';
    await renderGoogle();
    // 3A-1: 계정 전환 뒤에도 켜진 모든 로그인 방식(카카오·네이버·이메일 등)을 다시 보여 준다.
    window.dispatchEvent(new CustomEvent('ekodi:auth-signed-out'));
    notice('사용할 계정의 로그인 방식을 선택해 주세요.');
  };
  go?.focus?.();
}
async function continueExistingSession(existing){
  {
    if(await handoffExistingSession(existing))return;
    if(recoverableStaleSession(lastHandoffError)){
      $('serviceBadge').textContent='복구 중';
      notice('이전 로그인 연결을 새로 고칩니다. Google 계정으로 다시 확인해 주세요.');
      await clearStaleSession();
      await renderGoogle();
      return;
    }
    showRetry('기존 로그인 연결을 완료하지 못했습니다. 네트워크를 확인한 뒤 다시 시도해 주세요.');
    return;
  }
}

$('googleRetry')?.addEventListener('click',prepare);
$('cancelSignedOut')?.addEventListener('click',()=>location.assign(cancelledLoginTarget()));
$('cancelSignedIn')?.addEventListener('click',()=>location.assign(RETURN_TO));
$('logout')?.addEventListener('click',async()=>{
  try{await timeout(sb.auth.signOut(),8000,'logout_timeout')}catch(error){console.warn(error)}
  // A church/mission logout must never re-run automatic central-session handoff.
  if(site==='church'||site==='mission'){
    window.google?.accounts?.id?.disableAutoSelect?.();
    location.replace(config.returnTo);
    return;
  }
  await prepare();
});

await prepare();
sb.auth.onAuthStateChange((event,s)=>{
  if(SINGLES_CHOOSE_ACCOUNT&&event!=='SIGNED_OUT')return;
  if(SPACE_CHOOSE_ACCOUNT&&event!=='SIGNED_OUT')return;
  if((event==='SIGNED_IN'||event==='TOKEN_REFRESHED')&&s&&!routing&&!handlingCredential&&!CHOOSE_ACCOUNT&&!CHURCH_CHOOSE_ACCOUNT)queueMicrotask(()=>void handoffExistingSession(s));
  if(event==='SIGNED_OUT'){routing=false;}
});