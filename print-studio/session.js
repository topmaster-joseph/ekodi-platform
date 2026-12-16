/* EKODI Print · 로그인 유지 (2026-12-11).
   EKODI 통합 세션(access token 1시간)이 만료돼도 refresh token이 살아 있으면 조용히 갱신해,
   이미 로그인한 사용자에게 다시 「로그인」을 묻지 않는다(공통 규칙). 같은 키·같은 형식으로만 저장하고,
   다른 인쇄 스크립트에는 storage 이벤트로 알린다. 갱신 실패 시에는 기존 동작(로그인 버튼) 그대로. */
'use strict';
(()=>{
const API='https://renzehysxirjilvdxacv.supabase.co',KEY='sb_publishable_0QjB0WzZbjrd-FJ5D5cR7A_xUkXyOY_',SESSION='sb-renzehysxirjilvdxacv-auth-token';
const read=()=>{try{const raw=JSON.parse(localStorage.getItem(SESSION)||'null');return raw?.currentSession||raw?.session||raw||null;}catch{return null}};
const fresh=s=>!!(s?.access_token&&Number(s.expires_at||0)*1000>Date.now()+60000);
let timer=0;
async function refreshNow(){
  const s=read();
  if(!s?.refresh_token||fresh(s))return fresh(s);
  try{
    const r=await fetch(API+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:KEY,'content-type':'application/json'},body:JSON.stringify({refresh_token:s.refresh_token}),cache:'no-store',credentials:'omit'});
    const d=await r.json().catch(()=>({}));
    if(!r.ok||!d.access_token||!d.refresh_token)return false;
    const latest=read();
    if(fresh(latest))return true; /* 다른 탭이 먼저 갱신 */
    if(latest?.user?.id&&d.user?.id&&latest.user.id!==d.user.id)return false; /* 그 사이 계정이 바뀜 */
    const next={...(latest||s),...d,expires_at:Number(d.expires_at)||Math.floor(Date.now()/1000)+Number(d.expires_in||3600)};
    localStorage.setItem(SESSION,JSON.stringify(next));
    try{window.dispatchEvent(new StorageEvent('storage',{key:SESSION}));}catch{}
    return true;
  }catch{return false}
}
function guarded(){
  return navigator.locks?.request?navigator.locks.request('ekodi-auth-refresh',refreshNow):refreshNow();
}
function schedule(){
  clearTimeout(timer);const s=read();if(!s?.refresh_token)return;
  const ms=Math.max(5000,Number(s.expires_at||0)*1000-Date.now()-90000);
  timer=setTimeout(()=>guarded().finally(schedule),Math.min(ms,2147483000));
}
const ready=guarded().catch(()=>false).finally(schedule);
window.addEventListener('storage',e=>{if(e.key===SESSION||e.key===null)schedule();});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&!fresh(read()))guarded().finally(schedule);});
window.EKODIPrintSession=Object.freeze({ready});
})();
