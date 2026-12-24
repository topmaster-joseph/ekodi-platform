const url=new URL(location.href);
const params=url.searchParams;
const legacySiteAliases=Object.freeze({'mall-seller':'mall'});
const targetableWorkspaceSites=new Set(['cgma','marketing','biz','trade','mall','pay','books','church','lab','mission','community','edu','media','social','energy','messenger','invest']);
const privateClientSites=new Set(['cgma-client','jadam-client','pizzamaru-client','yogurt-client']);
const firstPartyClientSites=new Set(['ai','seonammedi','singles','management','coop']);

let changed=false;
const requestedSite=params.get('site');
if(requestedSite==='mall-seller'&&!params.get('return_to')&&!params.get('returnTo')){
  params.set('return_to','https://ekodi.kr/ekodimall/seller/');
  changed=true;
}
if(legacySiteAliases[requestedSite]){
  params.set('site',legacySiteAliases[requestedSite]);
  changed=true;
}
if(!params.get('return_to')&&params.get('returnTo')){
  params.set('return_to',params.get('returnTo'));
  params.delete('returnTo');
  changed=true;
}
// Always come back to the page the person was on (owner request 2026-11-07): when a login
// link did not carry return_to, use the EKODI page that opened this login screen. Each
// login module still validates the target against its own allowlist before redirecting.
if(!params.get('return_to')&&document.referrer){
  try{
    const from=new URL(document.referrer);
    const host=from.hostname.toLowerCase();
    if(from.protocol==='https:'&&!from.username&&!from.password&&(host==='ekodi.kr'||host.endsWith('.ekodi.kr'))&&!from.pathname.startsWith('/auth')){
      from.hash='';
      params.set('return_to',from.href);
      changed=true;
    }
  }catch{}
}
if(changed)history.replaceState({},document.title,url.href);

const manageMode=params.get('manage')==='1';
const reviewMode=params.get('review')==='1';
document.documentElement.dataset.identityManage=manageMode?'1':'0';
// Account selection is interactive, but it should still use the single-card login view.
// Only the identity management and review workspaces require the full layout.
document.documentElement.dataset.seamlessSso=manageMode||reviewMode?'0':'1';
const site=params.get('site')||'portal';
const targetedWorkspace=targetableWorkspaceSites.has(site)&&Boolean(params.get('workspace'));

function hasTrustedEkodiReturn(){
  const raw=params.get('return_to')||params.get('returnTo');
  if(!raw)return false;
  try{
    const target=new URL(raw);
    const hostname=target.hostname.toLowerCase();
    return target.protocol==='https:'&&!target.username&&!target.password&&(hostname==='ekodi.kr'||hostname.endsWith('.ekodi.kr'));
  }catch{return false}
}

let manifestPromise;
async function manifestService(id){
  if(!id)return null;
  try{
    manifestPromise ||= fetch('https://ekodi.kr/shell/manifest.json',{cache:'no-store'}).then(response=>response.ok?response.json():null).catch(()=>null);
    const manifest=await manifestPromise;
    return manifest?.services?.find(service=>service.id===id)||null;
  }catch{return null}
}
async function loadMarketingAuth(){
  try{return await import('./marketing-auth-hotfix.js?v=20261031-apex-return-1')}
  catch(error){console.warn('Versioned Marketing auth load failed; retrying canonical asset.',error);return await import('./marketing-auth-hotfix.js')}
}
async function loadClientAuth(){
  try{return await import('./client-auth.js?v=20261219-previous-page-1')}
  catch(error){console.warn('Versioned universal identity auth load failed; retrying canonical asset.',error);return await import('./client-auth.js')}
}

// Login screen paints immediately with a skeleton + spinner (index.html). These helpers
// retire the placeholder once a flow has rendered, and turn a stalled load into a clear message.
function clearLoginSkeleton(){
  document.querySelectorAll('#googleButtonHost [data-login-skeleton]').forEach(node=>node.remove());
  document.getElementById('authStatus')?.classList.remove('loading');
}
const loginSlowTimer=setTimeout(()=>{
  const status=document.getElementById('authStatus');
  if(status?.classList.contains('loading')){const line=document.createElement('span');line.append('연결이 평소보다 늦어지고 있습니다.',document.createElement('br'),'잠시만 더 기다려 주세요…');status.replaceChildren(line)}
},8000);
// Warm the optional email/password module in parallel; the later import() reuses this same module instance.
const emailPasswordPreload=(site!=='admin'&&params.get('ekodi_email_action')!=='reset')?import('./email-password.js?v=20261107-login-lock-1').catch(error=>{console.warn('email auth module unavailable',error);return null}):null;

// Naver/Kakao callbacks return here without site/return_to; the federated module restores them.
// Dormant providers never issue a callback, so this is a no-op until an operator enables one.
let federated=null;
try{federated=await import('./federated-login.js?v=20261107-login-lock-1')}catch(error){console.warn('federated login module unavailable',error)}
const federatedHandled=federated?await federated.handleCallback():false;

// LOGIN-DIRECT-CHOOSER-20261224: signed-out visitors get every login method at once. The
// Kakao/Naver/email lookups start here, next to (not after) the Google button.
const chooserOpen=!federatedHandled&&site!=='admin'&&params.get('ekodi_email_action')!=='reset';
const mountEmail=()=>emailPasswordPreload?.then(m=>m?.mountEmailPassword()).catch(error=>console.warn('email auth module unavailable',error));
const mountFederated=()=>federated?.renderLoginButtons().catch(error=>console.warn('federated buttons',error));
const chooseNow=chooserOpen&&!manageMode&&!reviewMode&&document.documentElement.dataset.loginEntry!=='passing';
if(chooseNow){
  const root=document.documentElement;
  root.dataset.loginMethods='loading';
  const reveal=()=>{root.dataset.loginMethods='ready';document.getElementById('methodSkeleton')?.remove()};
  // A slow lookup must not hold back the methods that did answer.
  Promise.race([Promise.allSettled([mountFederated(),mountEmail()]),new Promise(done=>setTimeout(done,4000))]).then(reveal);
}else document.getElementById('methodSkeleton')?.remove();

if(federatedHandled){/* the federated module owns this page load */}
else if(site!=='admin'&&params.get('ekodi_email_action')==='reset'){
  // A recovery OTP screen must run before regular session handoff/Google auto-login.
  const mounted=await import('./email-password.js?v=20261107-login-lock-1').then(m=>m.mountEmailPassword({resetOnly:true})).catch(()=>false);
  if(!mounted){
    const status=document.getElementById('authStatus');
    if(status){status.textContent='이메일 비밀번호 재설정은 현재 준비 중입니다. 기존 로그인 방식을 사용해 주세요.';status.className='notice warn'}
    const back=document.getElementById('cancelSignedOut');
    if(back){back.classList.remove('hide');back.addEventListener('click',()=>location.replace('/auth/'));}
  }
}
else if(site==='admin')await import('./admin-auth.js?v=20261204-direct-continue-1');
else if(site==='author')await import('./author-auth.js?v=20260816-author-ai-1');
else if(site==='business')await import('./business-auth.js?v=20260826-free-fallback-1');
else if(site==='mission')await loadClientAuth();
else if(privateClientSites.has(site))await loadClientAuth();
else if(site==='marketing'&&params.get('review')!=='1'&&!targetedWorkspace)await loadMarketingAuth();
else{
  const trustedEkodiReturn=hasTrustedEkodiReturn();
  // The service registry is only needed when nothing else already identifies the client flow.
  const knownClient=site==='portal'||firstPartyClientSites.has(site)||trustedEkodiReturn;
  const registryService=knownClient?null:await manifestService(site);
  const isRegistryUserService=Boolean(registryService?.id&&registryService?.url);
  // Login-identity management (Kakao/Naver/Google 계정 추가, 계정 병합) lives in auth.js only.
  if(!targetedWorkspace&&!manageMode&&site!=='marketing'&&(site==='portal'||isRegistryUserService||firstPartyClientSites.has(site)||trustedEkodiReturn))await loadClientAuth();
  else{
    await import('./auth.js?v=20261107-login-lock-1');
    if(targetedWorkspace)await import('./auth-workspace-target.js?v=20261101-live-church-return-1');
    if(site==='marketing')await import('./marketing-onboarding.js?v=20260817-workspace-label-1');
    await import('./membership-ui.js');
  }
}

// Additional sign-in paths for EKODI accounts (shown only when enabled; never on the admin console).
// chooseNow already started both lookups above.
if(!chooseNow){
if(!federatedHandled&&federated&&site!=='admin'&&params.get('ekodi_email_action')!=='reset')federated.renderLoginButtons().catch(error=>console.warn('federated buttons',error));
}
if(!federatedHandled&&federated&&site!=='admin')window.addEventListener('ekodi:auth-signed-out',()=>federated.renderLoginButtons().catch(error=>console.warn('federated buttons',error)));

// Optional EKODI Mail/password entry stays hidden until the identity backend
// confirms BOTH email ownership enforcement and EKODI Mail sender readiness.
if(!chooseNow){
if(!federatedHandled&&site!=='admin'&&params.get('ekodi_email_action')!=='reset'){
  import('./email-password.js?v=20261107-login-lock-1').then(m=>m.mountEmailPassword()).catch(error=>console.warn('email auth module unavailable',error));
}
}

clearTimeout(loginSlowTimer);
clearLoginSkeleton();

