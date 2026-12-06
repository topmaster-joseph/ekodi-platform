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

export async function activate({fetchImpl=fetch,key,reason}){
  if(!/^sb_secret_/.test(String(key||'')))throw new Error('POINTS_PRODUCTION_SERVICE_KEY_REQUIRED');
  const out=[];
  for(const step of ['site','rule']){
    const p=PILOT[step];
    const proposed=await rpc(fetchImpl,key,'ekodi_points_admin_propose',{p_actor:PROPOSER,p_kind:p.kind,
      p_target:p.target,p_proposed:p.proposed,p_reason:reason,p_request_key:`pilot-church-${step}-20261207`});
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
    const result=await activate({key:process.env.POINTS_PRODUCTION_SERVICE_KEY,
      reason:'Pilot 에코디교회 activity-time points. Owner instruction 2026-12-07 01:56 KST, executed by Claude.'});
    console.log(JSON.stringify({pilot:'church',result}));
  }catch(error){console.error(`::error::POINTS_PILOT_ACTIVATION_FAILED ${String(error?.message||error).slice(0,160)}`);process.exit(2);}
}
