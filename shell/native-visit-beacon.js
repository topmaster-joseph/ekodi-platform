(()=>{
'use strict';
if(window.__EKODI_NATIVE_VISIT_BEACON_BOOTED)return;
window.__EKODI_NATIVE_VISIT_BEACON_BOOTED=true;

// Native footer-only sites already have a shared read-only stats projection.
// Their view telemetry uses the existing site-scoped endpoint, never raw paths,
// IP addresses, account identities or user-agent values.
const sent=new Set();
function send(detail){
  if(window.__EKODI_SHELL_BOOTED)return; // Full Shell already records this visit.
  if(navigator.globalPrivacyControl===true||navigator.doNotTrack==='1')return;
  const surface=String(document.documentElement.dataset.ekodiShellSurface||document.body?.dataset?.ekodiShellSurface||'').toLowerCase();
  // Same rule as the shared footer: any declared non-private surface counts.
  if(!surface||['admin','data','document','form','control','auth','my'].includes(surface))return;
  const siteId=String(detail?.siteId||'').trim().toLowerCase();
  if(!/^[a-z0-9][a-z0-9-]{0,63}$/.test(siteId))return;
  let url;
  try{url=new URL(String(detail?.scope||''));}catch{return;}
  if(url.origin!=='https://ekodi.kr'||url.pathname!=='/api/telemetry/public-summary')return;
  const sitePath=url.searchParams.get('site_path')||'';
  if(sitePath&&!/^[a-z0-9-]+(?:\/[a-z0-9-]+)?$/.test(sitePath))return;
  const key=siteId+'|'+sitePath;
  if(sent.has(key))return;
  sent.add(key);
  const day=new Date().toISOString().slice(0,10);
  const storageKey='ekodi_traffic_daily:'+siteId+':'+day;
  let sid='';
  try{sid=localStorage.getItem(storageKey)||'';}catch{}
  if(!sid)try{sid=sessionStorage.getItem(storageKey)||'';}catch{}
  if(!/^[A-Za-z0-9_-]{16,96}$/.test(sid)){
    try{sid=crypto.randomUUID().replace(/-/g,'_');}
    catch{
      const bytes=new Uint8Array(18);crypto.getRandomValues(bytes);
      sid=[...bytes].map(byte=>byte.toString(16).padStart(2,'0')).join('');
    }
    for(const storage of [localStorage,sessionStorage]){
      try{storage.setItem(storageKey,sid);break;}catch{}
    }
  }
  const payload=JSON.stringify({sid,site_id:siteId,site_path:sitePath,surface});
  const endpoint='https://ekodi.kr/api/telemetry/visit';
  try{if(navigator.sendBeacon?.(endpoint,payload))return;}catch{}
  try{fetch(endpoint,{method:'POST',mode:'cors',credentials:'omit',keepalive:true,headers:{'content-type':'text/plain;charset=UTF-8'},body:payload}).catch(()=>{});}catch{}
}
// AUTH-UNUSED-HANDOFF-ERASE-20261231: a page that never consumes the one-time login value kept it in the
// address bar (seen on /mnubiz), where a copied link could carry it. Pages that do consume it read it while
// loading; whatever is still there 15 s after load is unused, so remove only those fields.
function eraseUnusedLoginHandoff(){
  try{
    const hash=new URLSearchParams(location.hash.replace(/^#/,''));
    if(!hash.has('ekodi_token'))return false;
    hash.delete('ekodi_token');hash.delete('ekodi_type');
    const rest=hash.toString();
    history.replaceState(history.state,'',location.pathname+location.search+(rest?'#'+rest:''));
    return true;
  }catch{return false;}
}
function scheduleHandoffErase(done){
  if(window.__EKODI_HANDOFF_ERASE_SCHEDULED||!location.hash.includes('ekodi_token='))return;
  window.__EKODI_HANDOFF_ERASE_SCHEDULED=true;
  const start=()=>setTimeout(()=>{if(eraseUnusedLoginHandoff())done?.();},15000);
  if(document.readyState==='complete')start();else window.addEventListener('load',start,{once:true});
}
scheduleHandoffErase();
window.addEventListener('ekodi:footer-traffic-ready',event=>send(event.detail));
})();
