// EKODI site-wide activity-time points (owner policy 2026-12-04, #6739).
// Loaded by the shared shell on every EKODI site for signed-in members.
// Reading, scrolling and moving between pages count; staying idle for one
// minute pauses. The database measures the time, decides whether the site and
// its "active" rule are enabled, applies the very low per-interval points and
// daily caps, and awards nothing when the site is not enabled.
// Members can turn it off: localStorage 'ekodi-points-presence' = 'off'.
import { createEkodiActivityTracker } from './points-active-client.js';

const OPT_KEY='ekodi-points-presence';
const SITE_PATTERN=/^[a-z0-9_-]{2,64}$/;
let tracker=null;

export function presenceOptedOut(storage=globalThis.localStorage){
  try{return storage?.getItem(OPT_KEY)==='off';}catch{return false;}
}

// Read the member's Supabase session that My EKODI already stored for this
// origin. Never refreshes or writes it; an expired token simply pauses.
export function readStoredSession(storage=globalThis.localStorage,now=Date.now()){
  try{
    for(let i=0;i<storage.length;i++){
      const key=storage.key(i)||'';
      if(!/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(key))continue;
      let parsed;try{parsed=JSON.parse(storage.getItem(key)||'null');}catch{continue;}
      const s=parsed?.currentSession||parsed?.session||parsed;
      const token=String(s?.access_token||'');
      const exp=Number(s?.expires_at||0);
      if(token&&s?.user?.id&&(!exp||exp*1000>now))return {access_token:token};
    }
  }catch{}
  return null;
}

export function parseMyConfig(text){
  const m=String(text||'').match(/^window\.EKODI_MY_CONFIG=(\{[\s\S]*\});?\s*$/);
  if(!m)return null;
  try{return JSON.parse(m[1]);}catch{return null;}
}

// Minimal Supabase-shaped adapter (no CDN bundle on every site).
export function restClient(cfg,{fetchImpl=globalThis.fetch,storage=globalThis.localStorage}={}){
  const base=String(cfg.supabaseUrl||'').replace(/\/$/,'');
  return {
    auth:{getSession:async()=>({data:{session:readStoredSession(storage)},error:null})},
    async rpc(name,args){
      const session=readStoredSession(storage);
      if(!session)return {data:null,error:{message:'POINTS_AUTH_REQUIRED'}};
      const res=await fetchImpl(`${base}/rest/v1/rpc/${name}`,{method:'POST',credentials:'omit',
        headers:{apikey:cfg.supabasePublishableKey,authorization:`Bearer ${session.access_token}`,'content-type':'application/json'},
        body:JSON.stringify(args)});
      const body=await res.json().catch(()=>null);
      if(!res.ok)return {data:null,error:{message:String(body?.message||body?.code||res.status)}};
      return {data:body,error:null};
    }
  };
}

// Small, dismissible progress badge (owner request 2026-12-08): shows the time
// to the next award and a short "+5P" note when the server credits points.
// Text only via textContent; hidden for members who closed it.
const BADGE_KEY='ekodi-points-badge';
const STEP_SECONDS=60;
export function progressText({observedSeconds,reason,active}={}){
  if(reason==='DAILY_CAP')return '오늘 이 사이트 포인트를 모두 모았어요';
  if(!active||reason==='PAUSED'||reason==='STALE_GAP')return '포인트 일시정지 · 화면을 움직이면 이어져요';
  const seen=Number.isFinite(observedSeconds)&&observedSeconds>=0?observedSeconds:0;
  const left=STEP_SECONDS-(seen%STEP_SECONDS);
  return `다음 5P까지 ${left}초`;
}
export function createProgressBadge({documentRef=globalThis.document,storage=globalThis.localStorage}={}){
  let el=null,text=null,timer=null;
  const off=()=>{try{return storage?.getItem(BADGE_KEY)==='off';}catch{return false;}};
  function ensure(){
    if(el||off()||!documentRef?.body||!documentRef.createElement)return el;
    el=documentRef.createElement('div');el.setAttribute('role','status');el.setAttribute('aria-live','polite');
    el.dataset.ekodiPointsBadge='v1';
    el.style.cssText='position:fixed;left:12px;bottom:12px;z-index:2147483000;display:flex;align-items:center;gap:6px;padding:6px 8px 6px 12px;border-radius:999px;background:rgba(24,60,51,.92);color:#fff;font:600 12px/1.2 system-ui,sans-serif;box-shadow:0 2px 8px rgba(0,0,0,.18);max-width:calc(100vw - 24px)';
    text=documentRef.createElement('span');el.appendChild(text);
    const close=documentRef.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','포인트 표시 닫기');
    close.style.cssText='border:0;background:transparent;color:#fff;font-size:15px;line-height:1;padding:0 4px;cursor:pointer';
    close.addEventListener('click',()=>{try{storage?.setItem(BADGE_KEY,'off');}catch{}el?.remove();el=null;});
    el.appendChild(close);documentRef.body.appendChild(el);
    return el;
  }
  return {
    progress(p){if(!ensure()||timer)return;text.textContent=progressText(p);},
    award(d){if(!ensure())return;const pts=Number(d?.points)||5;text.textContent=`+${pts}P 적립됐어요`;
      if(timer)clearTimeout(timer);timer=setTimeout(()=>{timer=null;},4000);},
    get element(){return el;}
  };
}

export async function startPresence({siteId,fetchImpl=globalThis.fetch,storage=globalThis.localStorage,documentRef=globalThis.document}={}){
  if(tracker||!SITE_PATTERN.test(String(siteId||''))||siteId==='my')return false;
  if(presenceOptedOut(storage)||!readStoredSession(storage))return false;
  const res=await fetchImpl('/my/config.js',{credentials:'same-origin',cache:'no-store'}).catch(()=>null);
  const cfg=parseMyConfig(res&&res.ok?await res.text():'');
  // Same gates as My EKODI: platform data and points must both be enabled.
  if(!cfg||cfg.pointsEnabled!==true||cfg.dataEnabled!==true||!/^https:\/\//.test(String(cfg.supabaseUrl||'')))return false;
  const badge=createProgressBadge({documentRef,storage});
  tracker=createEkodiActivityTracker({supabase:restClient(cfg,{fetchImpl,storage}),siteId,enabled:true,documentRef,
    onProgress:p=>badge.progress(p),onAward:d=>badge.award(d)});
  return tracker.start();
}

export function stopPresence(){tracker?.stop();tracker=null;}
