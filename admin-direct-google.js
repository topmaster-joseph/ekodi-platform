(()=>{
'use strict';
const BRIDGE_PATH='/auth/google-origin-bridge?wait=1';
function adminSurface(){
  const root=document.documentElement;
  const surface=String(root.dataset.ekodiSurface||root.dataset.ekodiUserSurface||'').toLowerCase();
  const ui=String(root.dataset.ekodiUiSurface||'').toLowerCase();
  return surface==='admin'||ui.includes('admin')||/(^|\/)admin(?:\/|$)/i.test(location.pathname);
}
function canonicalAuthUrl(anchor){
  const clicked=new URL(anchor.href,location.href);
  if(!/^https?:$/.test(clicked.protocol)||clicked.pathname!=='/auth/'&&clicked.pathname!=='/auth')return null;
  if(clicked.origin!==location.origin)return null;
  const url=new URL('/auth/',location.origin);
  for(const [key,value] of clicked.searchParams)url.searchParams.append(key,value);
  return url;
}
// 소유자 보고 2026-12-06: EKODI 에 이미 로그인한 관리자는 /auth 가 곧바로 콘솔로
// 보내므로, 미리 열어 둔 Google 다리 창이 갈 곳을 잃고 떠 있는 팝업으로 남는다.
// 그 경우 미리 열기를 건너뛴다. ?switch=1(다른 계정으로 로그인)은 그대로 연다.
const CENTRAL_SESSION_KEY='sb-renzehysxirjilvdxacv-auth-token';
function hasCentralSession(){
  try{
    const raw=JSON.parse(localStorage.getItem(CENTRAL_SESSION_KEY)||'null');const d=raw?.currentSession||raw;
    if(!d?.access_token&&!d?.refresh_token)return false;
    return Boolean(String(d.user?.email||'').trim());
  }catch{return false}
}
function openBridge(auth){
  const bridge=new URL(BRIDGE_PATH,auth.origin);
  return window.open(bridge.href,'ekodi_google_origin_bridge','popup,width=520,height=680,resizable=yes,scrollbars=yes');
}
// Owner request 2026-12-12: show that sign-in has started while /auth loads.
// (Kept here, not in admin-central-handoff.js, which has a first-path byte budget.)
document.addEventListener('click',event=>{
  if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  const link=event.target?.closest?.('#centralAdminLogin');if(!link)return;
  link.textContent='로그인 중…';link.setAttribute('aria-busy','true');
  const copy=document.getElementById('centralAdminLoginCopy');if(copy)copy.textContent='관리자 로그인 중입니다. 잠시만 기다려 주세요.';
});
window.addEventListener('pageshow',event=>{
  const link=document.getElementById('centralAdminLogin');
  if(event.persisted&&link?.getAttribute('aria-busy')==='true'){link.textContent='로그인';link.removeAttribute('aria-busy')}
});
document.addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||!adminSurface())return;
  const anchor=event.target?.closest?.('a[href]');
  if(!anchor||anchor.target&&anchor.target!=='_self')return;
  let auth;try{auth=canonicalAuthUrl(anchor)}catch{return}
  if(!auth)return;
  // Only the platform-admin handshake uses an eagerly opened bridge.
  // Church and all other site logins must use the normal first-party Google
  // account picker: preopening their bridge before auth can orphan the popup.
  if(auth.searchParams.get('site')!=='admin')return;
  const returnTo=auth.searchParams.get('return_to')||auth.searchParams.get('returnTo')||'';
  let adminReturn=false;try{adminReturn=/(^|\/)admin(?:\/|$)/i.test(new URL(returnTo,location.href).pathname)}catch{}
  if(!adminReturn)return;
  if(auth.searchParams.get('switch')!=='1'&&hasCentralSession())return;
  let popup=null;try{popup=openBridge(auth)}catch{}
  if(!popup)return;
  event.preventDefault();
  auth.searchParams.set('direct','1');
  auth.searchParams.set('bridge','preopened');
  try{popup.focus()}catch{}
  location.assign(auth.href);
},{capture:true});
})();