// Owner-instructed pilot activation through the points governance RPCs (#6739).
// Owner (2026-12-07 01:56 KST): "두번째도 나로, 규칙 켜줘" — propose as one of the
// owner's super-admin accounts and approve as the other. Uses the same
// propose/decide RPCs and audit trail as the admin console; never writes tables.
import {pathToFileURL} from 'node:url';

export const PILOT={
  site:{kind:'site',target:{site_id:'church'},proposed:{display_name:'에코디교회',enabled:true,daily_cap:100}},
  rule:{kind:'rule',target:{site_id:'church',rule_id:'active'},
    proposed:{points:5,daily_cap:50,daily_events:10,min_active_seconds:60,enabled:true}},
};
export const PROPOSER='ekodi-admin:joseph@ekodi.kr';
export const APPROVER='ekodi-admin:topmaster.joseph@gmail.com';
const ORIGIN='https://renzehysxirjilvdxacv.supabase.co';

export async function rpc(fetchImpl,key,name,args){
  const r=await fetchImpl(`${ORIGIN}/rest/v1/rpc/${name}`,{method:'POST',redirect:'manual',
    headers:{apikey:key,'content-type':'application/json',accept:'application/json'},body:JSON.stringify(args)});
  const text=await r.text();
  if(!r.ok){
    // PostgREST error fields carry SQL error text/codes, not secrets; strip emails.
    let e={};try{e=JSON.parse(text);}catch{}
    const msg=[e.code,e.message,e.details].filter(Boolean).join(' | ').replace(/\S+@\S+/g,'[email]').slice(0,300);
    throw new Error(`${name}_${r.status} ${msg}`);
  }
  return text?JSON.parse(text):null;
}

// Owner decision 2026-12-08 00:39 KST: every EKODI site, each with its own
// bounded activity-time rule (5 P per award, 10 awards and 50 P per day).
export function siteSteps(site){
  return {
    site:{kind:'site',target:{site_id:site.id},proposed:{display_name:site.name,enabled:true,daily_cap:100}},
    rule:{kind:'rule',target:{site_id:site.id,rule_id:'active'},proposed:{...PILOT.rule.proposed}},
  };
}
export function allSites(services){
  return (services||[]).filter(s=>/^[a-z0-9][a-z0-9_-]{1,63}$/.test(String(s.id||''))&&s.id!=='my'&&s.id!=='space')
    .map(s=>({id:s.id,name:String(s.name||s.id).slice(0,80)}));
}
// Tenant spaces (owner 2026-12-08 22:17 KST): valid ids not already a manifest service.
export function spaceSites(list,services){
  const taken=new Set((services||[]).map(s=>String(s.id||'')));
  return (list||[]).filter(s=>/^[a-z0-9][a-z0-9_-]{1,63}$/.test(String(s.id||''))&&!taken.has(s.id)&&s.id!=='my'&&s.id!=='space')
    .map(s=>({id:s.id,name:String(s.name||s.id).slice(0,80)}));
}
export async function activateAll({fetchImpl=fetch,key,reason,sites}){
  const out=[];
  for(const site of sites){
    const steps=siteSteps(site);
    out.push({site:site.id,result:await activate({fetchImpl,key,reason,steps,keyPrefix:`all-sites-${site.id}`})});
  }
  return out;
}
export async function activate({fetchImpl=fetch,key,reason,steps=PILOT,keyPrefix='pilot-church'}){
  if(!/^sb_secret_/.test(String(key||'')))throw new Error('POINTS_PRODUCTION_SERVICE_KEY_REQUIRED');
  const out=[];
  for(const step of ['site','rule']){
    const p=steps[step];
    const proposed=await rpc(fetchImpl,key,'ekodi_points_admin_propose',{p_actor:PROPOSER,p_kind:p.kind,
      p_target:p.target,p_proposed:p.proposed,p_reason:reason,p_request_key:keyPrefix==='pilot-church'?`pilot-church-${step}-20261207`:`${keyPrefix}-${step}-20261208`});
    const id=proposed?.request_id;
    if(!id)throw new Error(`${step}_REQUEST_ID_MISSING`);
    let decided=proposed;
    if(proposed?.status!=='applied'){
      decided=await rpc(fetchImpl,key,'ekodi_points_admin_decide',{p_actor:APPROVER,p_request_id:id,p_approve:true,
        p_note:'Owner second account approval (owner instruction 2026-12-07 01:56 KST)'});
    }
    if(decided?.status!=='applied')throw new Error(`${step}_NOT_APPLIED_${String(decided?.status||'unknown').toUpperCase()}`);
    out.push({step,request_id:id,status:decided.status});
  }
  return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv[2]==='all'){
      const {EKODI_SERVICE_MANIFEST}=await import('../ekodi-service-manifest.js');
      const result=await activateAll({key:process.env.POINTS_PRODUCTION_SERVICE_KEY,sites:allSites(EKODI_SERVICE_MANIFEST.services),
        reason:'All EKODI sites, per-site activity-time points (50 P/day each). Owner instruction 2026-12-08 00:39 KST, executed by Claude.'});
      console.log(JSON.stringify({scope:'all',sites:result.length,result}));
    }else if(process.argv[2]==='spaces'){
      const {readFileSync}=await import('node:fs');
      const cfg=JSON.parse(readFileSync(new URL('../config/points-space-sites.json',import.meta.url),'utf8'));
      const {EKODI_SERVICE_MANIFEST}=await import('../ekodi-service-manifest.js');
      const result=await activateAll({key:process.env.POINTS_PRODUCTION_SERVICE_KEY,sites:spaceSites(cfg.sites,EKODI_SERVICE_MANIFEST.services),
        reason:'Every EKODI tenant space, per-site activity-time points (50 P/day each). Owner instruction 2026-12-08 22:17 KST, executed by Claude.'});
      console.log(JSON.stringify({scope:'spaces',sites:result.length,result}));
    }else{
      const result=await activate({key:process.env.POINTS_PRODUCTION_SERVICE_KEY,
        reason:'Pilot 에코디교회 activity-time points. Owner instruction 2026-12-07 01:56 KST, executed by Claude.'});
      console.log(JSON.stringify({pilot:'church',result}));
    }
  }catch(error){console.error(`::error::POINTS_PILOT_ACTIVATION_FAILED ${String(error?.message||error).slice(0,160)}`);process.exit(2);}
}
