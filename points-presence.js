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

export async function startPresence({siteId,fetchImpl=globalThis.fetch,storage=globalThis.localStorage,documentRef=globalThis.document}={}){
  if(tracker||!SITE_PATTERN.test(String(siteId||''))||siteId==='my')return false;
  if(presenceOptedOut(storage)||!readStoredSession(storage))return false;
  const res=await fetchImpl('/my/config.js',{credentials:'same-origin',cache:'no-store'}).catch(()=>null);
  const cfg=parseMyConfig(res&&res.ok?await res.text():'');
  // Same gates as My EKODI: platform data and points must both be enabled.
  if(!cfg||cfg.pointsEnabled!==true||cfg.dataEnabled!==true||!/^https:\/\//.test(String(cfg.supabaseUrl||'')))return false;
  tracker=createEkodiActivityTracker({supabase:restClient(cfg,{fetchImpl,storage}),siteId,enabled:true,documentRef});
  return tracker.start();
}

export function stopPresence(){tracker?.stop();tracker=null;}
