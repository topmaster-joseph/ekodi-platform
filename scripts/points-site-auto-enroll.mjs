// Automatic points enrollment for new sites and spaces (#6739).
// Owner instruction 2026-12-13 01:30 KST "자동으로 등록되도록 만들어": every new
// EKODI service or tenant space gets its own points site with the same bounded
// activity-time rule (5 P per minute, 50 P/day). Enrollment goes through the
// governance propose/decide RPCs (audit trail), never direct table writes.
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {activateAll,allSites,spaceSites,rpc,PROPOSER} from './points-pilot-governance.mjs';

const ORIGIN='https://renzehysxirjilvdxacv.supabase.co';
const ID=/^[a-z0-9][a-z0-9_-]{1,63}$/;
const compact=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');

async function get(fetchImpl,key,path){
  const r=await fetchImpl(`${ORIGIN}/rest/v1/${path}`,{redirect:'manual',headers:{apikey:key,accept:'application/json'}});
  if(!r.ok)throw new Error(`READ_${r.status}_${path.split('?')[0]}`);
  return r.json();
}

// Candidates: manifest services, the configured space list, and every active
// tenant. A tenant whose slug is another spelling of an existing site or
// service root (ekodi-church → ekodichurch) is the same site and is skipped.
export function enrollmentPlan({services=[],configured=[],exclude=[],tenants=[],existing=[]}){
  const have=new Set(existing.map(String));
  const roots=new Set(services.map(s=>{try{return compact(new URL(s.url).pathname.split('/').filter(Boolean)[0]);}catch{return '';}}).filter(Boolean));
  const skip=new Set(exclude.map(String));
  const known=new Set([...have].map(compact));
  const out=new Map();
  for(const s of [...allSites(services),...spaceSites(configured,services)])out.set(s.id,s);
  for(const t of tenants){
    const id=String(t.slug||'').toLowerCase();
    if(!ID.test(id)||skip.has(id)||String(t.status||'active')!=='active')continue;
    if(roots.has(compact(id))||(known.has(compact(id))&&!have.has(id)))continue;
    if(!out.has(id))out.set(id,{id,name:String(t.name||id).slice(0,80)});
  }
  return [...out.values()].filter(s=>!have.has(s.id)&&!skip.has(s.id)&&s.id!=='my'&&s.id!=='space');
}

// Anomaly detectors otherwise run only when a super admin opens the panel;
// run them on the same schedule so multi-site farming is flagged unattended.
export async function scan({fetchImpl=fetch,key}){
  const r=await rpc(fetchImpl,key,'ekodi_points_admin_scan',{p_actor:PROPOSER});
  const open=Array.isArray(r?.anomalies)?r.anomalies:[];
  return {new_findings:Number(r?.new_findings)||0,open:open.length,
    critical:open.filter(a=>a.severity==='critical').length,
    kinds:[...new Set(open.map(a=>a.kind))].sort()};
}

export async function run({fetchImpl=fetch,key,dryRun=false}){
  const cfg=JSON.parse(readFileSync(new URL('../config/points-space-sites.json',import.meta.url),'utf8'));
  const {EKODI_SERVICE_MANIFEST}=await import('../ekodi-service-manifest.js');
  const [tenants,existing]=await Promise.all([
    get(fetchImpl,key,'tenants?select=slug,name,status'),
    get(fetchImpl,key,'ekodi_point_sites?select=site_id'),
  ]);
  const plan=enrollmentPlan({services:EKODI_SERVICE_MANIFEST.services,configured:cfg.sites,exclude:cfg.exclude||[],
    tenants,existing:existing.map(r=>r.site_id)});
  if(dryRun||!plan.length)return {enrolled:[],planned:plan.map(s=>s.id)};
  const result=await activateAll({fetchImpl,key,sites:plan,
    reason:'Automatic points enrollment of a new EKODI site (owner instruction 2026-12-13 01:30 KST "자동으로 등록되도록 만들어").'});
  return {enrolled:result.map(r=>r.site),planned:plan.map(s=>s.id)};
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    const key=process.env.POINTS_PRODUCTION_SERVICE_KEY;
    const out=await run({key,dryRun:process.argv.includes('--dry-run')});
    const findings=process.argv.includes('--dry-run')?null:await scan({key});
    console.log(JSON.stringify({...out,anomalies:findings}));
    if(findings?.critical)console.log(`::warning::POINTS_CRITICAL_ANOMALIES ${findings.critical} open — review at https://ekodi.kr/admin`);
  }catch(error){console.error(`::error::POINTS_AUTO_ENROLL_FAILED ${String(error?.message||error).slice(0,160)}`);process.exit(2);}
}
