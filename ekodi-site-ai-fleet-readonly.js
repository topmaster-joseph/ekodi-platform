// Read-only EKODI site-AI fleet overview; site improvement is not AI activation proof.
import { roleCanManageSite } from './site-chrome-runtime.js';
import { siteAiDeskSubjectFor } from './site-ai-desk-ui.js';
const clean=(v,max=120)=>String(v??'').trim().slice(0,max);
const DAY=/^\d{4}-\d{2}-\d{2}$/;
const SHA=/^[0-9a-f]{40}$/i;
const STATES=new Set(['claimed','queued','running','cloud_dispatched','completed','failed','blocked','no_change','production_verified','staging','merged','awaiting_release']);
function eligibleSite(site){
  if(!site||site.class!=='workspace_user_site'||site.lifecycleState==='retired'||site.visibility==='archive-only'||/^(planned|preparing|pending)/i.test(clean(site.migrationState,40)))return false;
  try{
    const url=new URL(site.canonicalUrl);
    return url.origin==='https://ekodi.kr'&&!url.search&&!url.hash&&!url.username&&!url.password&&/^\/[a-z0-9-]+\/?$/i.test(url.pathname);
  }catch{return false;}
}
function latestRunRows(rows){
  const map=new Map();
  for(const row of Array.isArray(rows)?rows.slice(0,100):[]){
    if(!row||typeof row!=='object')continue;
    const siteId=clean(row.site_id,100),day=clean(row.run_day,20);
    if(!siteId||!DAY.test(day))continue;
    const current=map.get(siteId);
    if(!current||day>current.runDay){
      const state=clean(row.state,40).toLowerCase();
      map.set(siteId,Object.freeze({
        runDay:day,
        state:STATES.has(state)?state:'unknown',
        taskRef:/^[a-z0-9_.-]{8,160}$/i.test(clean(row.task_id,160))?clean(row.task_id,160):'',
        pr:Number.isSafeInteger(row.pull_request_number)&&row.pull_request_number>0?row.pull_request_number:null,
        mergeSha:SHA.test(clean(row.merge_sha,40))?clean(row.merge_sha,40):null,
        // This ledger is an operator report, not an independent production receipt.
        productionVerified:false,
      }));
    }
  }
  return map;
}
export function projectSiteAiFleet(registry={},rows=[],{ledgerAvailable=false}={}){
  const sites=(Array.isArray(registry.existingWorkspaceSites)?registry.existingWorkspaceSites:[])
    .filter(eligibleSite).slice(0,100);
  const latest=latestRunRows(rows);
  const entries=sites.map(site=>{
    const url=new URL(site.canonicalUrl);
    const improvement=ledgerAvailable?latest.get(clean(site.id,100))||null:null;
    return Object.freeze({
      siteId:clean(site.id,100),
      name:clean(site.name,120)||clean(site.id,100),
      // URL is a locator; never an authorization/tenant identity.
      detailPath:url.pathname.replace(/\/$/,'')+'/admin/services',
      workspaceIdVerified:false,
      siteAiRegistrationVerified:false,
      siteAiRunningVerified:false,
      siteAiStatus:'unverified',
      improvementLedgerStatus:ledgerAvailable?'available':'unavailable',
      lastImprovement:improvement,
    });
  });
  return Object.freeze({
    contract:'ekodi.site-ai.fleet-readonly.v1',
    integration:'observation_only',
    verifiedLiveAgents:null,
    verifiedLiveAgentsAvailable:false,
    workspaceAuthorizationVerified:false,
    ledgerAvailable:ledgerAvailable===true,
    siteCount:entries.length,
    entries:Object.freeze(entries),
  });
}
// ---------------------------------------------------------------------------
// 사이트 AI 실검증 (2026-12-06 지시: "사이트별 AI 가동 미검증을 모두 검증하고 한 줄로 자세한 상태").
// 사이트 AI = 각 사이트 관리자 화면의 「사이트 AI」(호출형, 관리자 본인 AI 계정 사용).
// 운영 DB에서 다섯 가지를 직접 확인한다: ① 활성 사이트 등록 ② 사이트 AI 데스크 가동(전체·사이트 정책)
// ③ 사이트 AI를 부를 수 있는 사이트 관리자 수 ④ 실제 AI 실행 실증(관리자 AI가 응답해 만든 제안)
// ⑤ 최근 작업 기록. 확인하지 못한 항목은 추측하지 않고 '확인 실패'로 남긴다.
export const SITE_AI_VERIFIED_STATUSES=Object.freeze({
  active:'가동 중',ready:'가동 준비 완료',no_admin:'사이트 관리자 미지정(최고관리자 사용 가능)',paused:'일시정지',
  disabled:'전체 정지',not_registered:'사이트 미등록',check_failed:'확인 실패',
});
const DAY_MS=86400000;
const fmtDay=iso=>{const t=Date.parse(iso||'');return Number.isFinite(t)?new Date(t+9*3600000).toISOString().slice(0,10):''};
async function firstRow(db,sql,args){try{return await db.prepare(sql).bind(...args).first()}catch{return undefined}}
async function allRows(db,sql,args){try{const r=await db.prepare(sql).bind(...args).all();return Array.isArray(r?.results)?r.results:undefined}catch{return undefined}}

export function siteAiStatusLine(v){
  const parts=[];
  if(v.status==='not_registered')return '운영 DB에 활성 사이트로 등록되어 있지 않아 사이트 AI를 열 수 없습니다.';
  if(v.status==='check_failed')return '운영 DB 확인에 실패했습니다(확인필요).';
  parts.push(v.status==='disabled'?'전체 사이트 AI 정지':v.status==='paused'?'일시정지'+(v.pausedReason?'('+v.pausedReason+')':''):'데스크 가동');
  parts.push(v.adminCount==null?'관리자 확인 실패':v.adminCount===0?'사이트 관리자 0명(최고관리자는 사용 가능)':'관리자 '+v.adminCount+'명');
  parts.push(v.lastAiRunAt?'AI 실행 '+fmtDay(v.lastAiRunAt)+(v.lastAiProvider?'('+v.lastAiProvider+')':''):'AI 실행 기록 없음');
  parts.push('30일 제안 '+(v.proposals30d??0)+'·적용 '+(v.applied30d??0)+'·개발요청 '+(v.buildRequests30d??0));
  if(v.openBuildRequests)parts.push('진행 중 '+v.openBuildRequests+'건');
  if(v.lastActivityAt)parts.push('최근 활동 '+fmtDay(v.lastActivityAt));
  return parts.join(' · ');
}

export async function verifySiteAiFleet(env={},fleet={}){
  const db=env?.DB;
  const globalOn=String(env?.SITE_AI_DESK_ENABLED??'true').trim().toLowerCase()!=='false';
  const since=new Date(Date.now()-30*DAY_MS).toISOString();
  const entries=[];
  for(const entry of Array.isArray(fleet.entries)?fleet.entries:[]){
    const siteKey=siteAiDeskSubjectFor({id:entry.siteId});
    const path=clean(entry.detailPath,120).replace(/\/admin\/services$/,'').replace(/^\//,'');
    const candidates=[...new Set([siteKey,clean(entry.siteId,80).toLowerCase(),path.toLowerCase()].filter(Boolean))];
    const v={siteKey,checkedAt:new Date().toISOString(),status:'check_failed',adminCount:null,lastAiRunAt:null,lastAiProvider:null,
      proposals30d:0,applied30d:0,buildRequests30d:0,openBuildRequests:0,lastActivityAt:null,pausedReason:''};
    if(!db?.prepare){entries.push(Object.freeze({...entry,siteAiVerification:Object.freeze({...v,statusKo:SITE_AI_VERIFIED_STATUSES[v.status],line:siteAiStatusLine(v)})}));continue}
    let tenant;
    for(const slug of candidates){
      const row=await firstRow(db,'SELECT id,slug,status FROM customer_tenants WHERE slug=? LIMIT 1',[slug]);
      if(row===undefined){tenant=undefined;break}
      if(row&&row.status==='active'){tenant=row;break}
      tenant=null;
    }
    if(tenant===undefined){entries.push(Object.freeze({...entry,siteAiVerification:Object.freeze({...v,statusKo:SITE_AI_VERIFIED_STATUSES.check_failed,line:siteAiStatusLine(v)})}));continue}
    if(!tenant){v.status='not_registered';entries.push(Object.freeze({...entry,siteAiVerification:Object.freeze({...v,statusKo:SITE_AI_VERIFIED_STATUSES[v.status],line:siteAiStatusLine(v)})}));continue}
    const key=clean(tenant.slug,80);
    v.siteKey=siteAiDeskSubjectFor({id:key})||key;
    const grants=await allRows(db,'SELECT role,enabled FROM customer_access_grants WHERE tenant_id=?',[tenant.id]);
    v.adminCount=grants===undefined?null:grants.filter(g=>Number(g.enabled)===1&&roleCanManageSite(g.role)).length;
    const policy=await firstRow(db,'SELECT enabled,reason FROM site_ai_site_policy WHERE site_key=?',[v.siteKey]);
    const siteOn=!policy||Number(policy.enabled)===1;
    v.pausedReason=policy&&!siteOn?clean(policy.reason,80):'';
    const ai=await firstRow(db,"SELECT provider,created_at FROM site_ai_proposals WHERE site_key=? AND provider<>'' ORDER BY created_at DESC LIMIT 1",[v.siteKey]);
    if(ai){v.lastAiRunAt=ai.created_at;v.lastAiProvider=clean(ai.provider,40)}
    const counts=await allRows(db,'SELECT status,COUNT(*) AS c FROM site_ai_proposals WHERE site_key=? AND created_at>=? GROUP BY status',[v.siteKey,since])||[];
    for(const row of counts){const c=Number(row.c||0);v.proposals30d+=c;if(row.status==='applied')v.applied30d+=c}
    const builds=await allRows(db,'SELECT verdict,COUNT(*) AS c FROM site_ai_change_requests WHERE site_key=? AND created_at>=? GROUP BY verdict',[v.siteKey,since])||[];
    for(const row of builds){const c=Number(row.c||0);v.buildRequests30d+=c;if(row.verdict==='approved'||row.verdict==='needs_owner')v.openBuildRequests+=c}
    const act=await firstRow(db,'SELECT MAX(created_at) AS at FROM site_ai_activity_log WHERE site_key=?',[v.siteKey]);
    v.lastActivityAt=act?.at||v.lastAiRunAt||null;
    if(!globalOn)v.status='disabled';
    else if(!siteOn)v.status='paused';
    else if(v.adminCount===0)v.status='no_admin';
    else if(v.lastAiRunAt&&Date.parse(v.lastAiRunAt)>=Date.now()-30*DAY_MS)v.status='active';
    else v.status=v.adminCount==null?'check_failed':'ready';
    entries.push(Object.freeze({...entry,siteAiRegistrationVerified:true,siteAiRunningVerified:v.status==='active',siteAiStatus:v.status,
      siteAiVerification:Object.freeze({...v,statusKo:SITE_AI_VERIFIED_STATUSES[v.status],line:siteAiStatusLine(v)})}));
  }
  const tally={};for(const e of entries){const s=e.siteAiVerification?.status||'check_failed';tally[s]=(tally[s]||0)+1}
  return Object.freeze({...fleet,entries:Object.freeze(entries),verification:Object.freeze({contract:'ekodi.site-ai.fleet-verification.v1',
    checkedAt:new Date().toISOString(),tally:Object.freeze(tally),
    meaning:'가동 중=최근 30일 관리자 AI 실제 실행 실증 · 가동 준비 완료=사이트 등록·데스크 가동·관리자 지정 확인(호출 대기)'})});
}

export async function readSiteAiFleet(env={},registry={}){
  const db=env?.DB;
  if(!db?.prepare)return projectSiteAiFleet(registry,[],{ledgerAvailable:false});
  try{
    const result=await db.prepare(`SELECT site_id,run_day,state,task_id,pull_request_number,merge_sha
      FROM ekodi_site_improvement_runs ORDER BY run_day DESC LIMIT 100`).all();
    if(!Array.isArray(result?.results))return await verifySiteAiFleet(env,projectSiteAiFleet(registry,[],{ledgerAvailable:false}));
    return await verifySiteAiFleet(env,projectSiteAiFleet(registry,result.results,{ledgerAvailable:true}));
  }catch{
    return projectSiteAiFleet(registry,[],{ledgerAvailable:false});
  }
}
