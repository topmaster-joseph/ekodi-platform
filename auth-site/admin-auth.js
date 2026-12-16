import { ekodiAuthLock } from './auth-lock.js?v=20261215-1';
const runtime=(()=>{
  const origin=location.origin;
  if(origin==='https://ekodi.kr')return{environment:'production',apiOrigin:'https://ekodi.kr',authOrigin:origin};
  if(origin==='https://ekodi-shared-site-staging.ekodi-development.workers.dev')return{environment:'staging',apiOrigin:'https://ekodi-auth-api-staging.ekodi-development.workers.dev',authOrigin:origin};
  if(origin==='https://ekodi-platform-development.ekodi-development.workers.dev')return{environment:'development',apiOrigin:origin,authOrigin:origin};
  if(origin==='http://127.0.0.1:4173'||origin==='http://localhost:4173')return{environment:'development',apiOrigin:'http://127.0.0.1:8791',authOrigin:origin};
  return{environment:'unsupported',apiOrigin:'',authOrigin:''};
})();
const ADMIN_API=runtime.apiOrigin;
const params=new URLSearchParams(location.search);
const directEntry=params.get('direct')==='1';
const preopenedRequested=directEntry&&params.get('bridge')==='preopened';
const directBridgeRoot=document.documentElement;
if(preopenedRequested)directBridgeRoot.dataset.adminDirectBridge='1';
const CANONICAL_AUTH_ORIGIN=runtime.authOrigin;
const GOOGLE_BRIDGE_ORIGIN=runtime.authOrigin;
const defaultReturn=runtime.environment==='production'?'https://ekodi.kr/admin/':runtime.authOrigin?runtime.authOrigin+'/admin/':'https://ekodi.kr/admin/';
const rawReturn=params.get('return_to')||defaultReturn;
const safeReturn=(()=>{try{const u=new URL(rawReturn);if(u.protocol!=='https:'&&!/^http:\/\/(localhost|127\.0\.0\.1)(?::\d+)?$/.test(u.origin))return defaultReturn;if(runtime.environment!=='production'&&u.origin===runtime.authOrigin&&u.pathname.startsWith('/admin'))return u.href;if(u.origin==='https://ekodi.kr'&&u.pathname.startsWith('/admin'))return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/ai'||u.pathname==='/ai/'))return u.href;if(u.origin==='https://ekodi.kr'&&u.pathname==='/edu/teach/'&&!u.search&&!u.hash)return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/edu/study/live/'||u.pathname==='/edu/study/live/present/'||u.pathname==='/edu/study/live/unlock/'||u.pathname==='/edu/study/live/docs/'||u.pathname==='/edu/study/live/screen-share/'||u.pathname==='/edu/study/live/guide/'||u.pathname==='/edu/study/live/guide/stats.html'||u.pathname==='/edu/study/live/guide/feedback.html'))return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/tax'||u.pathname==='/tax/'))return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/live/admin'||u.pathname==='/live/admin/'||u.pathname.startsWith('/live/admin/')))return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/insurance/admin'||u.pathname==='/insurance/admin/'))return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/ekodimall/admin'||u.pathname==='/ekodimall/admin/'||u.pathname.startsWith('/ekodimall/admin/')))return u.href;if(u.origin==='https://ekodi.kr'&&(u.pathname==='/ekodibiz/doraji'||u.pathname==='/ekodibiz/doraji/'||u.pathname.startsWith('/ekodibiz/doraji/'))&&u.pathname!=='/ekodibiz/doraji/api'&&!u.pathname.startsWith('/ekodibiz/doraji/api/'))return u.href;return defaultReturn}catch{return defaultReturn}})();
const $=id=>document.getElementById(id);
$('serviceName').textContent='EKODI 관리자';
$('serviceBadge').textContent='관리자 전용';

const ua=String(navigator.userAgent||'');
const isAndroid=/Android/i.test(ua);
const isEmbeddedWebView=/\bwv\b|;\s*wv\)|ChatGPT|FBAN|FBAV|Instagram|KAKAOTALK|NAVER\(inapp|Line\//i.test(ua);
let preopenedBridgeWindow=null;
let resolvePreopenedBridge=null;
const preopenedBridgeReady=preopenedRequested?new Promise(resolve=>{resolvePreopenedBridge=resolve}):Promise.resolve(null);

function show(id,on=true){$(id)?.classList.toggle('hide',!on)}
function clearDirectFallback(message='등록된 관리자 Google 계정을 선택해 주세요.'){if(directEntry)directBridgeRoot.dataset.adminDirectBridge='prompt';notice(message)}
function revealDirectFallback(message='Google 계정 선택창이 자동으로 열리지 않았습니다. 아래 Google 로그인 버튼을 눌러 주세요.'){if(directEntry)directBridgeRoot.dataset.adminDirectBridge='fallback';notice(message,'error')}
function progress(text){notice(text,'loading')}
function notice(text,type=''){const el=$('authStatus');el.textContent=text;el.className=`notice${type?` ${type}`:''}`;el.classList.remove('hide')}
async function request(path,options={}){const headers={...(options.headers||{})};if(options.body&&!headers['content-type'])headers['content-type']='application/json';const r=await fetch(`${ADMIN_API}${path}`,{...options,headers,cache:'no-store'});const text=await r.text();let data={};try{data=text?JSON.parse(text):{}}catch{}if(!r.ok)throw Object.assign(new Error(data.error||`http_${r.status}`),{status:r.status,data});return data}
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
function requestGoogleCredential(config,challenge){
  const state=newBridgeState();
  const target=new URL('/auth/google-origin-bridge',GOOGLE_BRIDGE_ORIGIN);
  target.searchParams.set('client_id',config.clientId);target.searchParams.set('nonce',challenge.nonce);target.searchParams.set('state',state);target.searchParams.set('auto','1');
  const popup=window.open(target.href,'ekodi_google_origin_bridge','popup,width=520,height=680,resizable=yes,scrollbars=yes');
  if(!popup)return Promise.reject(Object.assign(new Error('google_popup_blocked'),{code:'GOOGLE_POPUP_BLOCKED'}));
  const pending=waitForBridgeCredential(popup,challenge,state);
  try{popup.focus()}catch{}
  return pending
}
async function waitForPreopenedBridge(timeoutMs=6000){
  if(preopenedBridgeWindow)return preopenedBridgeWindow;
  let timeout=0;
  try{
    return await Promise.race([preopenedBridgeReady,new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Object.assign(new Error('google_preopened_bridge_not_ready'),{code:'GOOGLE_PREOPENED_BRIDGE_NOT_READY'})),timeoutMs)})]);
  }finally{if(timeout)clearTimeout(timeout)}
}
async function requestPreopenedGoogleCredential(config,challenge){
  const popup=await waitForPreopenedBridge();
  if(!popup)throw Object.assign(new Error('google_preopened_bridge_missing'),{code:'GOOGLE_PREOPENED_BRIDGE_NOT_READY'});
  try{if(popup.closed)throw Object.assign(new Error('google_bridge_closed'),{code:'GOOGLE_BRIDGE_CLOSED'})}catch(error){if(error?.code)throw error}
  const state=newBridgeState();
  const pending=waitForBridgeCredential(popup,challenge,state);
  popup.postMessage({type:'ekodi-google-origin-bridge-start',clientId:config.clientId,nonce:challenge.nonce,state},GOOGLE_BRIDGE_ORIGIN);
  try{popup.focus()}catch{}
  return pending
}
if(preopenedRequested){
  window.addEventListener('message',event=>{
    if(event.origin!==GOOGLE_BRIDGE_ORIGIN||!event.source)return;
    const data=event.data||{};
    if(data.type!=='ekodi-google-origin-bridge-ready')return;
    preopenedBridgeWindow=event.source;
    if(closePreopenedOnReady){try{event.source.close()}catch{}return}
    resolvePreopenedBridge?.(event.source);
    resolvePreopenedBridge=null;
  });
}
// 중앙 세션이 그대로 이어질 때는 미리 열어 둔 다리 창이 필요 없다. 지금 닫거나,
// 아직 준비 중이면 준비되는 즉시 닫아 떠 있는 팝업을 남기지 않는다.
let closePreopenedOnReady=false;
function closePreopenedBridgeForCentralLogin(){
  if(!preopenedRequested)return;
  closePreopenedOnReady=true;
  try{if(preopenedBridgeWindow&&!preopenedBridgeWindow.closed)preopenedBridgeWindow.close()}catch{}
}
async function completeGoogleLogin(credential,challenge){
  notice('로그인 중입니다… 관리자 Google 계정과 허용목록을 확인하고 있습니다.','loading');
  const result=await request('/api/google/login',{method:'POST',body:JSON.stringify({credential,nonce:challenge.nonce})});
  if(!result.token)throw new Error('admin_session_missing');
  // Verify the issued token against the canonical auth API before returning to Admin.
  // This prevents a silent login loop when session persistence or routing has failed.
  const verified=await request('/api/session',{headers:{authorization:`Bearer ${result.token}`}});
  if(verified.authenticated!==true)throw new Error('admin_session_not_ready');
  // Store the verified token only for this origin and tab before same-tab navigation.
  // Keep the existing fragment fallback when sessionStorage is unavailable.
  try{sessionStorage.setItem('ekodi-auth-token',result.token)}catch{}
  navigateToAdmin(result);
}
function renderOriginBridgeButton(host,config,challenge){
  const button=document.createElement('button');button.type='button';button.className='google-btn';button.textContent='Google 계정으로 계속하기';
  button.addEventListener('click',async()=>{button.disabled=true;show('googleRetry',false);try{const proof=await requestGoogleCredential(config,challenge);await completeGoogleLogin(proof.credential,challenge)}catch(e){
    const expired=e?.status===400&&/만료|이미 사용/.test(String(e?.data?.error||''));if(expired){notice('Google 로그인 확인 시간이 지나 새 인증 요청을 준비합니다. 잠시만 기다려 주세요.','error');setTimeout(prepare,350);return}
    const bridgeProblem=['GOOGLE_POPUP_BLOCKED','GOOGLE_BRIDGE_TIMEOUT','GOOGLE_BRIDGE_CLOSED'].includes(e?.code);notice(bridgeProblem?'Google 인증 창을 열지 못했거나 닫혔습니다. 다시 시도해 주세요.':loginFailureMessage(e),'error');button.disabled=false;show('googleRetry',true)
  }});host.append(button);
}
function loginFailureMessage(error){
  if(error?.status===401||error?.message==='admin_session_not_ready')return 'Google 인증 후 관리자 세션 검증에 실패했습니다 (HTTP 401). 인증 서버 상태를 확인해 주세요.';
  if(error?.status===403&&error?.data?.code==='GOOGLE_ACCOUNT_NOT_ALLOWED')return'이 Google 계정은 EKODI 관리자 허용목록에 없습니다. 등록된 관리자 계정을 선택해 주세요.';
  if(error?.status===403)return error?.data?.error||'이 Google 계정은 EKODI 관리자 권한이 없습니다.';
  if(error?.status===503)return'Google 관리자 인증 서버가 준비되지 않았습니다. 잠시 후 다시 시도해 주세요.';
  return error?.data?.error||'관리자 인증을 완료하지 못했습니다. 다시 시도해 주세요.';
}
function currentAuthUrl(){const u=new URL(location.href);u.hash='';return u.href}
function androidChromeIntent(url){const plain=String(url).replace(/^https:\/\//i,'');return `intent://${plain}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url)};end`}
function renderExternalBrowserGate(message='이 앱 안의 브라우저에서는 Google 로그인이 안정적으로 지원되지 않습니다.'){
  const host=$('googleButtonHost');host.replaceChildren();
  const link=document.createElement('a');link.className='google-btn';link.textContent=isAndroid?'Chrome에서 관리자 로그인 열기':'기본 브라우저에서 관리자 로그인 열기';
  const authUrl=currentAuthUrl();link.href=isAndroid?androidChromeIntent(authUrl):authUrl;if(!isAndroid){link.target='_blank';link.rel='noopener noreferrer external';}host.append(link);
  notice(`${message} 외부 브라우저에서 다시 열면 인증 후 관리자 화면으로 자동 이동합니다.`,'error');show('googleRetry',false);
}
function preparationFailureMessage(error){
  if(error?.data?.code==='AUTH_STORE_DAILY_LIMIT'){
    let reset='';try{if(error.data.retryAt)reset=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(error.data.retryAt));}catch{}
    return reset?'관리자 인증 저장소의 일일 사용량 한도에 도달했습니다. '+reset+' 이후 다시 시도해 주세요.':'관리자 인증 저장소의 일일 사용량 한도에 도달했습니다. 저장소 한도가 초기화된 뒤 다시 시도해 주세요.';
  }
  if(error?.status===503)return error?.data?.error||'관리자 Google 인증 서버가 준비되지 않았습니다. 잠시 후 다시 시도해 주세요.';
  return '관리자 Google 인증 준비에 실패했습니다. 잠시 후 다시 시도해 주세요.';
}
function showNavigationFallback(targetHref){
  const host=$('googleButtonHost');host.replaceChildren();const link=document.createElement('a');link.className='google-btn';link.href=targetHref;link.textContent='인증 완료 · 관리자 화면 열기';link.rel='noreferrer';host.append(link);
  notice('Google 인증은 완료됐지만 자동 화면 이동이 지연되고 있습니다. 아래 버튼을 한 번 누르면 관리자 화면으로 이어집니다.','error');
}
// Owner report 2026-12-07: when the admin session is completed without the
// pre-opened Google bridge (existing session), tell that popup to close itself.
function dismissPreopenedBridge(){
  const popup=preopenedBridgeWindow;if(!popup)return;
  try{if(!popup.closed)popup.postMessage({type:'ekodi-google-origin-bridge-dismiss'},GOOGLE_BRIDGE_ORIGIN)}catch{}
}
function navigateToAdmin(result){
  dismissPreopenedBridge();
  const target=new URL(safeReturn);target.hash=new URLSearchParams({ekodi_admin_token:result.token}).toString();const targetHref=target.href;
  progress('로그인 완료 · 관리자 화면을 여는 중입니다…');
  const authHref=location.href;window.setTimeout(()=>{if(location.href===authHref)showNavigationFallback(targetHref)},1200);
  try{location.replace(targetHref)}catch{try{location.assign(targetHref)}catch{showNavigationFallback(targetHref)}}
}
async function prepare(){
  const host=$('googleButtonHost');host.replaceChildren();show('googleRetry',false);
  if(params.get('via')==='ekodi'){
    const config=await request('/api/ekodi/admin/config').catch(()=>null);
    if(config?.enabled&&config.identityOrigin===CANONICAL_AUTH_ORIGIN){
      progress('로그인 중입니다… EKODI 계정 확인 후 관리자 권한을 검증합니다.');
      return;
    }
  }
  notice('관리자 전용 Google 인증을 준비하고 있습니다.');
  if(isEmbeddedWebView){if(directEntry)directBridgeRoot.dataset.adminDirectBridge='fallback';renderExternalBrowserGate();return;}
  try{
    if(!ADMIN_API||!CANONICAL_AUTH_ORIGIN)throw Object.assign(new Error('unsupported_admin_auth_environment'),{code:'UNSUPPORTED_ADMIN_AUTH_ENVIRONMENT'});
    const [config,challenge]=await Promise.all([request('/api/google/config'),request('/api/google/challenge',{method:'POST'})]);
    if(!config.clientId||!challenge.nonce)throw new Error('admin_google_not_ready');
    if(location.origin!==CANONICAL_AUTH_ORIGIN)throw Object.assign(new Error('unexpected_admin_auth_origin'),{code:'UNEXPECTED_ADMIN_AUTH_ORIGIN'});
    if(config.identityOrigin&&config.identityOrigin!==location.origin)throw Object.assign(new Error('identity_origin_mismatch'),{code:'IDENTITY_ORIGIN_MISMATCH'});
    if(preopenedRequested){
      notice('Google 계정 선택창을 여는 중입니다.');
      try{
        const proof=await requestPreopenedGoogleCredential(config,challenge);
        await completeGoogleLogin(proof.credential,challenge);
        return;
      }catch(e){
        console.warn('admin preopened google bridge',e);
        const expired=e?.status===400&&/만료|이미 사용/.test(String(e?.data?.error||''));
        if(expired){revealDirectFallback('Google 로그인 확인 시간이 지나 새 인증 요청을 준비합니다. 아래 버튼을 눌러 다시 시도해 주세요.');renderOriginBridgeButton(host,config,challenge);show('googleRetry',true);return;}
        const bridgeProblem=['GOOGLE_PREOPENED_BRIDGE_NOT_READY','GOOGLE_POPUP_BLOCKED','GOOGLE_BRIDGE_TIMEOUT','GOOGLE_BRIDGE_CLOSED'].includes(e?.code);
        renderOriginBridgeButton(host,config,challenge);
        revealDirectFallback(bridgeProblem?'Google 계정 선택창을 자동으로 연결하지 못했습니다. 아래 버튼을 눌러 계속해 주세요.':loginFailureMessage(e));
        show('googleRetry',true);
        return;
      }
    }
    renderOriginBridgeButton(host,config,challenge);
    clearDirectFallback('등록된 관리자 Google 계정을 선택해 주세요. Google 인증창에서 계정을 선택하면 관리자 화면으로 자동 이동합니다.');
  }catch(e){console.error('admin central auth',e);if(directEntry)directBridgeRoot.dataset.adminDirectBridge='fallback';notice(preparationFailureMessage(e),'error');show('googleRetry',true)}
}
$('googleRetry').addEventListener('click',prepare);
// Alternative provider entry is optional. Only the EKODI Person bridge may
// create an Admin session; merely having an OAuth user never opens /admin.
const EKODI_BRIDGE_INTENT='ekodi-admin-alternative-login-pending';
const EKODI_SUPABASE_URL='https://renzehysxirjilvdxacv.supabase.co';
const EKODI_SUPABASE_PUBLISHABLE_KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_';
function alternativeLoginUrl(){
  const callback=new URL('/auth/',CANONICAL_AUTH_ORIGIN);
  callback.searchParams.set('site','admin');
  callback.searchParams.set('via','ekodi');
  callback.searchParams.set('return_to',safeReturn);
  const login=new URL('/auth/',CANONICAL_AUTH_ORIGIN);
  login.searchParams.set('site','portal');
  login.searchParams.set('return_to',callback.href);
  return login.href;
}
async function completeEkodiAdminLogin(){
  const sdk=await import('./auth-supabase.js?v=2.120.0');
  const client=sdk.createClient(EKODI_SUPABASE_URL,EKODI_SUPABASE_PUBLISHABLE_KEY,{
    auth:{lock:ekodiAuthLock,persistSession:true,detectSessionInUrl:false}
  });
  const {data,error}=await client.auth.getSession();
  if(error||!data?.session?.access_token)throw new Error('ekodi_auth_session_required');
  progress('로그인 중입니다… 관리자 권한을 확인하고 있습니다.');
  const challenge=await request('/api/ekodi/admin/challenge',{method:'POST'});
  if(!challenge.nonce)throw new Error('ekodi_admin_challenge_missing');
  const result=await request('/api/ekodi/admin/login',{
    method:'POST',
    headers:{authorization:`Bearer ${data.session.access_token}`},
    body:JSON.stringify({nonce:challenge.nonce,returnTo:safeReturn})
  });
  if(!result.token)throw new Error('ekodi_admin_session_missing');
  const verified=await request('/api/session',{
    headers:{authorization:`Bearer ${result.token}`}
  });
  if(verified.authenticated!==true)throw new Error('ekodi_admin_session_not_ready');
  progress('로그인 완료 · 관리자 화면을 여는 중입니다…');
  try{sessionStorage.setItem('ekodi-auth-token',result.token)}catch{}
  navigateToAdmin(result);
}
// No duplicate login (owner decision 2026-12-04): when this browser already holds a
// central EKODI session, the admin console continues with it directly (no new Google
// prompt); ?switch=1 still offers 「다른 계정으로 로그인」. The server
// accepts it only when EKODI's registry shows the current session was made by the
// registered Google account, and re-checks super-admin platform authority; sensitive
// actions keep the fresh Google step-up.
const ADMIN_CENTRAL_SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
// The browser cannot tell which login path made the central session (EKODI's Google
// login issues an email session); the server checks EKODI's login_identities registry
// and refuses anything that is not the registered Google account.
function centralGoogleAccount(){
  try{
    const raw=JSON.parse(localStorage.getItem(ADMIN_CENTRAL_SESSION_KEY)||'null');const d=raw?.currentSession||raw;
    if(!d?.access_token&&!d?.refresh_token)return null;
    const email=String(d.user?.email||'').trim().toLowerCase();
    return email?{email}:null;
  }catch{return null}
}
async function continueWithCentralGoogle(){
  try{await completeEkodiAdminLogin();return true}catch(error){
    notice(error?.data?.error||'중앙 로그인 계정으로 관리자 확인을 하지 못했습니다. 아래 Google 로그인으로 진행해 주세요.','error');
    return false;
  }
}
async function offerCentralGoogleContinue(){
  // Owner decision 2026-12-04: already logged in → go straight to the admin console.
  // ?switch=1 keeps the "다른 계정으로 로그인" path (the Google button below).
  if(!centralAdminConsoleTarget(safeReturn)||params.get('switch')==='1'||params.get('via')==='ekodi')return false;
  const central=centralGoogleAccount();if(!central)return false;
  // Owner request 2026-12-12: say what is happening while the console opens.
  const host=$('googleButtonHost');host?.replaceChildren();
  progress(`로그인 중입니다… ${central.email} 계정을 확인하고 있습니다.`);
  let config=null;try{config=await request('/api/ekodi/admin/config')}catch{}
  if(!config?.enabled||config.identityOrigin!==CANONICAL_AUTH_ORIGIN)return false;
  progress(`로그인 중입니다… ${central.email} 계정으로 이미 로그인되어 있어 관리자 화면으로 바로 이동합니다.`);
  closePreopenedBridgeForCentralLogin();
  return continueWithCentralGoogle();
}
// The central EKODI admin console stays Google-only; operator screens that borrow the
// admin realm (education instructor, cooperative, tax, live …) also accept every login
// path linked to the same EKODI account. The server enforces the same split.
function centralAdminConsoleTarget(href){
  try{const u=new URL(href);const host=u.hostname.toLowerCase();
    if(host!=='ekodi.kr'&&u.origin!==CANONICAL_AUTH_ORIGIN)return true;
    return u.pathname==='/admin'||u.pathname.startsWith('/admin/');
  }catch{return true}
}
async function showEkodiAlternative(){
  if(centralAdminConsoleTarget(safeReturn))return;
  let config=null;
  try{config=await request('/api/ekodi/admin/config')}catch{}
  if(!config?.enabled||config.identityOrigin!==CANONICAL_AUTH_ORIGIN)return;
  const host=$('googleButtonHost');
  const button=document.createElement('button');
  button.type='button';button.className='google-btn';
  button.textContent='카카오·네이버 등 연결된 EKODI 계정으로 로그인';
  button.id='ekodiAlternateLogin';
  button.addEventListener('click',async()=>{
    button.disabled=true;
    if(params.get('via')==='ekodi'){
      try{await completeEkodiAdminLogin()}catch(error){
        notice(error?.data?.error||'EKODI 계정에 관리자 권한이 없거나 인증이 만료되었습니다. 다시 로그인해 주세요.','error');
        button.disabled=false;
      }
      return;
    }
    try{sessionStorage.setItem(EKODI_BRIDGE_INTENT,'1')}catch{}
    location.assign(alternativeLoginUrl());
  });
  host.insertAdjacentElement('afterend',button);
  if(params.get('via')==='ekodi'){
    // An explicit, same-tab login request triggers one automatic callback.
    // Without that marker, an ordinary sign-out does not re-login by itself.
    let pending=false;
    try{pending=sessionStorage.getItem(EKODI_BRIDGE_INTENT)==='1';
      sessionStorage.removeItem(EKODI_BRIDGE_INTENT);}catch{}
    if(pending)button.click();
  }
}
show('signedOut',true);show('signedIn',false);
if(!await offerCentralGoogleContinue()){await prepare();await showEkodiAlternative();}
