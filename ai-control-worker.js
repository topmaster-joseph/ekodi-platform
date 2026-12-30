import {searchCommonsWeb,commonsWebContext} from './ai-commons-web-search.js';
import {approveAssistancePricebook,catalogFromApprovedPricebook,loadApprovedAssistancePricebook} from './support/assistance-pricebook.js';
import {merchantContractReadiness,normalizeMerchantQuote,quoteDigest,normalizeQuoteAcknowledgment,paymentReadiness} from './support/assistance-contract.js';
import {assistanceCatalogue,normalizeAssistanceRequest} from './support/assistance-catalog.js';
import {AI_CONTROL_POLICY,buildExecutionPlan,buildOriginSynthesisPrompt,createTaskId,evaluateTaskMissionPolicy,isOriginPreserved,normalizeTaskInput,resolveOriginResponseProvider,rolePrompt,summarizeRuns,taskOrigin} from './ai-control-core.js';
import {invokeProviderWithMeta,providerCapabilities,providerStatus} from './ai-control-provider-router.js';
import {AI_FREE_QUOTA_POLICY,configuredFreeProviderIds,ensureFreePoolDecisionAlert,freePoolSnapshot,hasAlternateZeroCostExecution,listOpenAiCostAlerts,quotaCapabilities,recordFreeProviderOutcome} from './ai-free-quota.js';
import {AI_ROUTER_SCORE_POLICY} from './ai-router-score.js';
import {loadAiCollaborationPolicy} from './ai-collaboration-settings.js';
import { LOCAL_EXECUTION_POLICY, compareLocalExecutionCandidates, localExecutionPolicySnapshot, normalizeLocalResource } from './local-execution-policy.js';
import capabilityRegistry from './config/capability-registry.json' with { type: 'json' };
import {normalizeCommonsChatInput,buildCommonsChatPrompt,selectCommonsChatProviders,commonsChatStatus} from './ai-commons-conversation.js';
import {AI_COMMONS_POLICY,adminIdeaView,canFinalPublish,executionCatalogSnapshot,memberIdeaView,normalizeAiIdeaInput,publicRequestView,rankCommonCapabilities,rankPublicExecutionServices,requestSimilarity,resolveExecutionServiceEntry,suggestedIdeaState} from './ai-commons.js';
import {attachSiteImprovementTask,buildSiteImprovementPrompt,claimLowTrafficSiteImprovement,completeSiteImprovementNodeJob,dispatchCloudSiteImprovement,failSiteImprovementClaim,failSiteImprovementTask,markSiteImprovementRunning,reconcileSiteImprovementRelease,releaseStalledSiteImprovement} from './ekodi-site-improvement-scheduler.js';
// EKODI-SITE-AI-REPORT-001: 사이트마다 제 이름으로 선 AI 가 최고관리자에게 보고한다.
import {buildSiteAiRoster,siteAiReport} from './ekodi-site-ai-roster.js';
import {recordSiteAiReport} from './ekodi-site-ai-report-store.js';
import {readSiteAiDirectives,claimSiteAiDirective,completeSiteAiDirective} from './ekodi-site-ai-directive-store.js';
import {eligibleSiteImprovementTargets} from './ekodi-site-improvement-scheduler.js';
import {handleSiteImprovementResponsesBroker} from './ekodi-site-improvement-oidc-broker.js';
import {hasSiteEntitlement} from './ai-control-subscription-entitlement.js';

const clean=value=>String(value??'').trim();
const now=()=>new Date().toISOString();
const ONLINE_WINDOW_MS=LOCAL_EXECUTION_POLICY.onlineWindowMs;
function headers(){return{'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','permissions-policy':'camera=(), microphone=(), geolocation=(), payment=()','content-security-policy':"default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://ekodi.kr https://auth.ekodi.kr https://*.supabase.co; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"}}
function interpreterHeaders(){return{...headers(),'permissions-policy':'camera=(), microphone=(self), geolocation=(), payment=()'}}
function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers()}})}
async function body(request){try{return await request.json()}catch{return null}}
function config(env={}){return{platform:'ai-control',architectureVersion:'1.10.0',hierarchy:['sovereign','autonomous','agentic','services'],mode:'parallel',policyVersion:AI_CONTROL_POLICY.version,missionPolicyVersion:AI_CONTROL_POLICY.missionPolicyVersion,maxParallelProviders:AI_CONTROL_POLICY.maxParallelProviders,originPreservation:true,routerScorePolicyVersion:AI_ROUTER_SCORE_POLICY.version,adminUrl:'https://ekodi.kr/admin/services/common-services?service=ai',authUrl:env.AUTH_URL||'https://ekodi.kr/auth/?site=ai&return_to=https%3A%2F%2Fekodi.kr%2Fai%2F',taskExecutionEnabled:env.AI_TASK_EXECUTION_ENABLED==='true',branchAllocationEnabled:env.AI_GITHUB_ORCHESTRATION_ENABLED==='true',humanApprovalRequired:true,nodePairingEnabled:true,localScheduler:localExecutionPolicySnapshot()}}
function dbReady(env){return Boolean(env.DB&&typeof env.DB.prepare==='function')}
async function collaborationPolicy(env){return loadAiCollaborationPolicy(env)}
function applyCollaborationPolicy(capabilities,loaded){const policy=loaded?.policy||{};const collaborators=Math.max(1,Math.min(4,Number(policy.governance?.maxParallelCollaborators)||4));return{...capabilities,openaiApi:capabilities.openaiApi&&policy.openai?.enabled!==false,routerPolicy:policy.router||{},maxParallelProviders:Math.min(AI_CONTROL_POLICY.maxParallelProviders,collaborators+1)}}
async function applyFreeQuotaPolicy(env,capabilities){
  const freeIds=configuredFreeProviderIds(capabilities);
  const providerQuotas=await quotaCapabilities(env,freeIds);
  return{...capabilities,providerQuotas:{...(capabilities.providerQuotas||{}),...providerQuotas}};
}
async function runtimeCapabilities(env,nodes=[],loadedCollaboration=null){
  const base=loadedCollaboration?applyCollaborationPolicy(providerCapabilities(env,nodes),loadedCollaboration):providerCapabilities(env,nodes);
  return applyFreeQuotaPolicy(env,base);
}
async function freeCostDecisionGate(env,capabilities){
  try{return await ensureFreePoolDecisionAlert(env,configuredFreeProviderIds(capabilities),{alternateZeroCostAvailable:hasAlternateZeroCostExecution(capabilities)})}
  catch(error){console.warn('free cost decision gate unavailable',clean(error?.message||error));return{snapshot:null,alert:null}}
}
function supabaseReady(env){return Boolean(clean(env.SUPABASE_URL)&&clean(env.SUPABASE_PUBLISHABLE_KEY))}
function bearer(request){const value=clean(request.headers.get('authorization'));return value.toLowerCase().startsWith('bearer ')?value.slice(7).trim():''}
function safeId(value){const id=clean(value).toLowerCase();return /^[a-z0-9][a-z0-9._-]{2,79}$/.test(id)?id:''}
function safeProviders(values){return [...new Set((Array.isArray(values)?values:[]).map(v=>clean(v).toLowerCase()).filter(v=>['codex','gemini-cli','claude-code','ollama-local'].includes(v)))]}
function storedProviders(value){try{return safeProviders(JSON.parse(value||'[]'))}catch{return[]}}
function safeNodeTelemetry(input={}){
  const resource=normalizeLocalResource(input.system||{});
  const maxConcurrency=Math.max(1,Math.min(4,Number.parseInt(input.maxConcurrency,10)||1));
  return{
    currentLoad:resource.currentLoad,
    cpuLoadPct:Number.isFinite(resource.cpuLoadPct)?Math.round(resource.cpuLoadPct):100,
    memoryUsedPct:Number.isFinite(resource.memoryUsedPct)?Math.round(resource.memoryUsedPct):100,
    maxConcurrency,
    isPortable:resource.isPortable===true,
    autoExecutionEligible:resource.autoExecutionEligible===true&&resource.isPortable===false,
    systemJson:JSON.stringify(resource),
  };
}
async function sha256(value){const bytes=new TextEncoder().encode(value);const digest=await crypto.subtle.digest('SHA-256',bytes);return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')}
function randomToken(bytes=32){const data=new Uint8Array(bytes);crypto.getRandomValues(data);return btoa(String.fromCharCode(...data)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')}
function randomPairCode(){const alphabet='ABCDEFGHJKLMNPQRSTUVWXYZ23456789';const data=new Uint8Array(10);crypto.getRandomValues(data);return [...data].map(v=>alphabet[v%alphabet.length]).join('')}

async function exchangeAuth(request,env){
  if(!supabaseReady(env))return json({error:'identity_unavailable'},503);
  const input=await body(request);const tokenHash=clean(input?.tokenHash);const type=clean(input?.type)||'email';
  if(!tokenHash)return json({error:'token_required'},400);
  const response=await fetch(`${env.SUPABASE_URL}/auth/v1/verify`,{method:'POST',headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,'content-type':'application/json'},body:JSON.stringify({token_hash:tokenHash,type})});
  const data=await response.json().catch(()=>({}));if(!response.ok)return json({error:data?.message||data?.error||'identity_failed'},response.status);
  return json({accessToken:data.access_token||'',refreshToken:data.refresh_token||'',expiresIn:Number(data.expires_in||3600),user:{id:data.user?.id||'',email:data.user?.email||''}});
}
function capabilityGranted(authority,required){
  const need=clean(required).toLowerCase();
  const grants=Array.isArray(authority?.capabilities)?authority.capabilities:[];
  const denied=Array.isArray(authority?.deniedCapabilities)?authority.deniedCapabilities:[];
  const matches=grant=>{const value=clean(grant).toLowerCase();return value==='*'||value===need||(value.endsWith(':*')&&need.startsWith(value.slice(0,-1)))};
  if(denied.some(matches))return false;
  return grants.some(matches);
}
async function centralAdminSession(request,env,requiredCapability='ai:read'){
  const token=bearer(request);if(!token)return null;
  // Same-zone Worker-to-Worker auth must use the authenticated Control API service binding.
  // Public fetch('https://ekodi.kr/api/session') can fail as an intra-zone Worker subrequest.
  // Never fall back to the public route or accept an unverified browser identity.
  if(typeof env?.CONTROL_API?.fetch!=='function')return{error:json({error:'central_identity_unavailable'},503)};
  try{
    const sessionRequest=new Request('https://ekodi.kr/api/session',{
      method:'GET',headers:{accept:'application/json',authorization:`Bearer ${token}`},redirect:'manual'
    });
    const response=await env.CONTROL_API.fetch(sessionRequest);
    if(response.status>=500)return{error:json({error:'central_identity_unavailable'},503)};
    if(!response.ok)return null; // Only a definitive non-5xx central rejection can try legacy tokens.
    const data=await response.json().catch(()=>({}));
    if(data?.authenticated!==true)return null;
    const role=clean(data.role||data.authority?.role).toLowerCase();
    // Central /api/session has two valid response contracts: capability-bearing
    // Admin authority and the original EKODI D1 super-admin session. In both
    // cases the session must be authenticated by the trusted Control API.
    // Never infer capabilities for any non-super-admin or a non-admin authority.
    const hasAdminAuthority=data.authority?.kind==='admin';
    const isLegacyCentralSuperAdmin=!data.authority&&role==='super_admin';
    if(!hasAdminAuthority&&!isLegacyCentralSuperAdmin)return null;
    if(!capabilityGranted(data.authority,requiredCapability)&&role!=='super_admin')return{error:json({error:'capability_required',capability:requiredCapability},403)};
    const email=clean(data.email).toLowerCase();if(!email)return{error:json({error:'admin_identity_missing'},403)};
    return{user:{id:email,email,role,authority:data.authority},source:'central-admin'};
  }catch(error){console.warn('central admin session unavailable',clean(error?.message||error));return{error:json({error:'central_identity_unavailable'},503)}}
}
async function legacySupabaseAdmin(request,env){
  const token=bearer(request);if(!token)return{error:json({error:'authentication_required'},401)};
  if(!supabaseReady(env))return{error:json({error:'identity_unavailable'},503)};
  const response=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`}});
  const user=await response.json().catch(()=>({}));if(!response.ok)return{error:json({error:'invalid_session'},401)};
  const email=clean(user?.email).toLowerCase();const admins=clean(env.ADMIN_EMAILS||env.ADMIN_EMAIL).split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
  if(!email||!admins.includes(email))return{error:json({error:'admin_required'},403)};
  return{user:{id:clean(user.id),email,role:'legacy_admin'},source:'legacy-supabase'};
}
async function requireAdmin(request,env,requiredCapability='ai:read'){
  const token=bearer(request);if(!token)return{error:json({error:'authentication_required'},401)};
  const central=await centralAdminSession(request,env,requiredCapability);
  if(central)return central;
  return legacySupabaseAdmin(request,env);
}
async function requireNode(request,env){
  if(!dbReady(env))return{error:json({error:'state_store_unavailable'},503)};
  const nodeId=safeId(request.headers.get('x-ekodi-node-id'));const token=bearer(request);if(!nodeId||!token)return{error:json({error:'node_auth_required'},401)};
  const row=await env.DB.prepare('SELECT id,name,secret_hash,providers,state FROM ai_control_nodes WHERE id=?').bind(nodeId).first();
  if(!row||row.state==='disabled'||await sha256(token)!==row.secret_hash)return{error:json({error:'invalid_node'},401)};
  await env.DB.prepare('UPDATE ai_control_nodes SET state=?,last_seen_at=?,updated_at=? WHERE id=?').bind('online',now(),now(),nodeId).run();
  return{node:{id:row.id,name:row.name,providers:JSON.parse(row.providers||'[]')}};
}

async function onlineNodeProviders(env){
  if(!dbReady(env))return[];const cutoff=new Date(Date.now()-ONLINE_WINDOW_MS).toISOString();
  const data=await env.DB.prepare("SELECT providers FROM ai_control_nodes WHERE state='online' AND last_seen_at>=?").bind(cutoff).all();
  return [...new Set((data.results||[]).flatMap(row=>storedProviders(row.providers)).map(v=>clean(v).toLowerCase()).filter(Boolean))];
}
async function providerPerformanceMetrics(env){
  if(!dbReady(env))return{};
  const cutoff=new Date(Date.now()-AI_ROUTER_SCORE_POLICY.historyWindowHours*60*60*1000).toISOString();
  const recentCutoff=Date.now()-AI_ROUTER_SCORE_POLICY.recentHealthWindowHours*60*60*1000;
  const data=await env.DB.prepare('SELECT provider_id,state,started_at,finished_at FROM ai_control_runs WHERE started_at>=? ORDER BY started_at DESC LIMIT ?').bind(cutoff,AI_ROUTER_SCORE_POLICY.maxHistoryRuns).all();
  const out={};
  for(const row of data.results||[]){const id=clean(row.provider_id).toLowerCase();if(!id)continue;const m=out[id]||(out[id]={totalRuns:0,successfulRuns:0,failedRuns:0,recentRuns:0,recentFailures:0,activeRuns:0,averageLatencyMs:null,_latencyTotal:0,_latencyCount:0});const state=clean(row.state).toLowerCase();const terminal=state==='completed'||state==='failed';if(terminal){m.totalRuns++;if(state==='completed')m.successfulRuns++;else m.failedRuns++;}if(['queued','leased','running'].includes(state))m.activeRuns++;const started=Date.parse(row.started_at||'');if(terminal&&Number.isFinite(started)&&started>=recentCutoff){m.recentRuns++;if(state==='failed')m.recentFailures++;}const finished=Date.parse(row.finished_at||'');if(terminal&&Number.isFinite(started)&&Number.isFinite(finished)&&finished>=started){m._latencyTotal+=finished-started;m._latencyCount++;}}
  for(const m of Object.values(out)){m.averageLatencyMs=m._latencyCount?Math.round(m._latencyTotal/m._latencyCount):null;delete m._latencyTotal;delete m._latencyCount;}return out;
}
async function listNodes(env){
  if(!dbReady(env))throw new Error('state_store_unavailable');const cutoff=Date.now()-ONLINE_WINDOW_MS;
  const data=await env.DB.prepare('SELECT id,name,providers,state,current_load,cpu_load_pct,memory_used_pct,max_concurrency,is_portable,auto_execution_eligible,system_json,created_at,updated_at,last_seen_at FROM ai_control_nodes ORDER BY last_seen_at DESC').all();
  return (data.results||[]).map(row=>({
    ...row,
    providers:storedProviders(row.providers),
    online:row.state!=='disabled'&&Date.parse(row.last_seen_at)>=cutoff,
    scheduler:{
      currentLoad:Number(row.current_load??100),cpuLoadPct:Number(row.cpu_load_pct??100),memoryUsedPct:Number(row.memory_used_pct??100),
      maxConcurrency:Number(row.max_concurrency)||1,isPortable:Number(row.is_portable)===1,autoExecutionEligible:Number(row.auto_execution_eligible)===1,
    },
  }));
}
async function createPairing(env,email){
  if(!dbReady(env))throw new Error('state_store_unavailable');const code=randomPairCode();const created=now();const expires=new Date(Date.now()+10*60*1000).toISOString();
  await env.DB.prepare('INSERT INTO ai_control_node_pairings (code_hash,created_by,created_at,expires_at,used_at) VALUES (?,?,?,?,?)').bind(await sha256(code),email,created,expires,'').run();
  return{code,expiresAt:expires};
}
async function enrollNode(request,env){
  if(!dbReady(env))return json({error:'state_store_unavailable'},503);const input=await body(request)||{};const code=clean(input.code).toUpperCase();const id=safeId(input.nodeId);const name=clean(input.name).slice(0,120)||id;const providers=safeProviders(input.providers);
  if(!code||!id||!providers.length)return json({error:'invalid_enrollment'},400);
  const hash=await sha256(code);const stamp=now();
  // Redeem before node creation with a conditional write. A SELECT followed by
  // an unconditional UPDATE permits two concurrent enrollments with the same code.
  // D1 updates are serialized; exactly one caller can change used_at from ''.
  const redeemed=await env.DB.prepare("UPDATE ai_control_node_pairings SET used_at=? WHERE code_hash=? AND used_at='' AND expires_at>=?").bind(stamp,hash,stamp).run();
  if(Number(redeemed?.meta?.changes??0)!==1)return json({error:'pairing_invalid_or_expired'},401);
  // Fail closed if node insertion fails: request a fresh administrator code.
  // Never restore or disclose a redeemed code or a node secret in error output.
  const token=randomToken();
  await env.DB.prepare("INSERT INTO ai_control_nodes (id,name,secret_hash,providers,state,created_at,updated_at,last_seen_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,secret_hash=excluded.secret_hash,providers=excluded.providers,state='online',updated_at=excluded.updated_at,last_seen_at=excluded.last_seen_at").bind(id,name,await sha256(token),JSON.stringify(providers),'online',stamp,stamp,stamp).run();
  return json({ok:true,nodeId:id,nodeToken:token,providers},201);
}

async function insertTask(env,task){
  if(!dbReady(env))throw new Error('state_store_unavailable');
  const m=task.missionDecision||{};
  await env.DB.prepare('INSERT INTO ai_control_tasks (id,title,prompt,mode,state,requested_providers,needs_code_branch,branch,governance_json,mission_policy_version,mission_tier,mission_reason,mission_explanation,analysis_only,created_by,created_at,updated_at,approval_state,result_summary,error) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(task.id,task.title,task.prompt,'parallel',task.state,JSON.stringify(task.requestedProviders),task.needsCodeBranch?1:0,'',JSON.stringify(task.governance||{}),m.policyVersion||'',m.tier||'',m.reason||'',m.explanation||'',m.analysisOnly?1:0,task.createdBy,task.createdAt,task.updatedAt,'pending','','').run();
}
function taskRow(row){if(!row)return null;const tier=row.mission_tier||'';const governance=JSON.parse(row.governance_json||'{}');return{id:row.id,title:row.title,prompt:row.prompt,mode:'parallel',requestedMode:row.mode||'parallel',state:row.state,requestedProviders:JSON.parse(row.requested_providers||'[]'),needsCodeBranch:Boolean(row.needs_code_branch),branch:row.branch||'',origin:governance.origin||null,executionEnvironment:'development',governance,missionDecision:{policyVersion:row.mission_policy_version||'',tier,reason:row.mission_reason||'',explanation:row.mission_explanation||'',analysisOnly:Boolean(row.analysis_only),forbidden:tier==='forbidden',humanGate:tier==='human_gate',allowModelConsultation:tier!=='forbidden',autonomousActionAllowed:['observe','execute_reversible'].includes(tier),humanApprovalRequired:tier!=='forbidden'},createdBy:row.created_by,createdAt:row.created_at,updatedAt:row.updated_at,approvalState:row.approval_state||'pending',resultSummary:row.result_summary?JSON.parse(row.result_summary):null,error:row.error||''}}
async function getTask(env,id){return dbReady(env)?taskRow(await env.DB.prepare('SELECT * FROM ai_control_tasks WHERE id=?').bind(id).first()):null}
async function listTasks(env){if(!dbReady(env))throw new Error('state_store_unavailable');const data=await env.DB.prepare("SELECT * FROM ai_control_tasks WHERE created_by NOT LIKE 'commons:%' ORDER BY created_at DESC LIMIT 100").all();return(data.results||[]).map(taskRow)}
async function patchTask(env,id,fields){const entries=Object.entries(fields);if(!entries.length)return;await env.DB.prepare(`UPDATE ai_control_tasks SET ${entries.map(([key])=>`${key}=?`).join(',')} WHERE id=?`).bind(...entries.map(([,value])=>typeof value==='object'?JSON.stringify(value):value),id).run()}
async function createRun(env,run){await env.DB.prepare('INSERT INTO ai_control_runs (id,task_id,provider_id,role,state,output,error,started_at,finished_at,router_score,router_score_breakdown,router_score_policy_version) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)').bind(run.id,run.taskId,run.providerId,run.role,run.state,'','',run.startedAt,'',Number(run.routerScore)||0,JSON.stringify(run.routerScoreBreakdown||{}),clean(run.routerScorePolicyVersion)).run()}
async function finishRun(env,run){await env.DB.prepare('UPDATE ai_control_runs SET state=?,output=?,error=?,finished_at=? WHERE id=?').bind(run.state,run.output||'',run.error||'',run.finishedAt||now(),run.id).run()}
async function runs(env,id){if(!dbReady(env))return[];const data=await env.DB.prepare('SELECT * FROM ai_control_runs WHERE task_id=? ORDER BY started_at ASC').bind(id).all();return(data.results||[]).map(row=>({id:row.id,providerId:row.provider_id,role:row.role,state:row.state,ok:row.state==='completed',output:row.output||'',error:row.error||'',startedAt:row.started_at,finishedAt:row.finished_at,routerScore:Number(row.router_score)||0,routerScoreBreakdown:JSON.parse(row.router_score_breakdown||'{}'),routerScorePolicyVersion:row.router_score_policy_version||''}))}
async function allocateBranch(env,task){
  if(!task.needsCodeBranch||env.AI_GITHUB_ORCHESTRATION_ENABLED!=='true')return'';const token=clean(env.GITHUB_TASK_TOKEN);if(!token)throw new Error('branch_allocator_not_configured');const repo=clean(env.GITHUB_REPOSITORY)||'topmaster-joseph/ekodi-platform';
  const response=await fetch(`https://api.github.com/repos/${repo}/actions/workflows/ai-task-allocator.yml/dispatches`,{method:'POST',headers:{authorization:`Bearer ${token}`,accept:'application/vnd.github+json','content-type':'application/json','user-agent':'EKODI-AI-Control'},body:JSON.stringify({ref:'main',inputs:{agent:'generic',task_id:task.id,base_ref:'main'}})});if(!response.ok)throw new Error(`branch_allocator_${response.status}`);return `ai/generic/${task.id.toLowerCase().replace(/[^a-z0-9._-]+/g,'-').slice(0,64)}`;
}
async function enqueueNodeRun(env,task,entry,prompt){
  const stamp=now();const run={id:crypto.randomUUID(),taskId:task.id,providerId:entry.providerId,role:entry.role,state:'queued',startedAt:stamp,routerScore:entry.routerScore,routerScoreBreakdown:entry.routerScoreBreakdown,routerScorePolicyVersion:entry.routerScorePolicyVersion};await createRun(env,run);const jobId=crypto.randomUUID();
  await env.DB.prepare('INSERT INTO ai_control_jobs (id,task_id,run_id,provider_id,role,prompt,branch,repository,needs_code_branch,state,lease_owner,lease_until,output,error,created_at,updated_at,finished_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(jobId,task.id,run.id,entry.providerId,entry.role,prompt,task.branch||'',clean(env.GITHUB_REPOSITORY)||'topmaster-joseph/ekodi-platform',task.needsCodeBranch?1:0,'queued','','','','',stamp,stamp,'').run();
}
async function executeDirectRun(env,task,entry,prompt){
  const stamp=now();const run={id:crypto.randomUUID(),taskId:task.id,providerId:entry.providerId,role:entry.role,state:'running',output:'',error:'',startedAt:stamp,finishedAt:'',routerScore:entry.routerScore,routerScoreBreakdown:entry.routerScoreBreakdown,routerScorePolicyVersion:entry.routerScorePolicyVersion};await createRun(env,run);
  try{
    const result=await invokeProviderWithMeta(env,entry.providerId,prompt,task,entry.role);
    run.output=result.text;run.state='completed';
    await recordFreeProviderOutcome(env,entry.providerId,{ok:true,quota:result.quota||null}).catch(()=>{});
  }catch(error){
    run.state='failed';run.error=clean(error?.message||error);
    await recordFreeProviderOutcome(env,entry.providerId,{ok:false,error}).catch(()=>{});
  }
  run.finishedAt=now();await finishRun(env,run);return{...run,ok:run.state==='completed'};
}
async function finalizeTask(env,id){
  const all=await runs(env,id);if(!all.length)return;
  const synthesis=all.find(run=>run.role===AI_CONTROL_POLICY.finalSynthesisRole)||null;
  const collaboration=all.filter(run=>run.role!==AI_CONTROL_POLICY.finalSynthesisRole);
  if(collaboration.some(run=>['queued','leased','running'].includes(run.state)))return;
  const successful=collaboration.filter(run=>run.ok);
  if(!successful.length){
    const summary=summarizeRuns(all),task=await getTask(env,id),nodes=await onlineNodeProviders(env),capabilities=await runtimeCapabilities(env,nodes);
    const gate=await freeCostDecisionGate(env,capabilities);
    if(gate.alert){await patchTask(env,id,{state:'awaiting_paid_decision',updated_at:now(),result_summary:{...summary,freePool:gate.snapshot},error:'free_quota_exhausted_paid_decision_required'});return}
    await patchTask(env,id,{state:'failed',updated_at:now(),result_summary:summary,error:'all_providers_failed'});return;
  }
  if(synthesis){
    if(['queued','leased','running'].includes(synthesis.state))return;
    const task=await getTask(env,id);const origin=taskOrigin(task);const summary={...summarizeRuns(all),origin,responseProvider:synthesis.providerId,originPreserved:isOriginPreserved(task,synthesis.providerId),returnRoute:{provider:origin.provider,channel:origin.channel,requestId:origin.requestId},finalResponse:clean(synthesis.output).slice(0,250000)};
    await patchTask(env,id,{state:synthesis.ok?'approval_required':'failed',updated_at:now(),result_summary:summary,error:synthesis.ok?'':`origin_synthesis_failed:${synthesis.error||'unknown'}`});return;
  }
  const claim=await env.DB.prepare("UPDATE ai_control_tasks SET state='synthesizing',updated_at=? WHERE id=? AND state NOT IN ('synthesizing','approval_required','completed','failed')").bind(now(),id).run();
  if(!claim.meta?.changes)return;
  const task=await getTask(env,id);const nodes=await onlineNodeProviders(env);const capabilities=await runtimeCapabilities(env,nodes);const responseProvider=resolveOriginResponseProvider(task,capabilities);
  if(!responseProvider){await patchTask(env,id,{state:'failed',updated_at:now(),error:'origin_response_provider_unavailable'});return}
  const entry={providerId:responseProvider,role:AI_CONTROL_POLICY.finalSynthesisRole};const prompt=buildOriginSynthesisPrompt(task,successful);
  if(responseProvider.startsWith('node:'))await enqueueNodeRun(env,task,entry,prompt);else{await executeDirectRun(env,task,entry,prompt);await finalizeTask(env,id)}
}
async function execute(env,id){
  let task=await getTask(env,id);if(!task)throw new Error('task_not_found');
  const currentMission=evaluateTaskMissionPolicy(task);
  if(currentMission.forbidden){await patchTask(env,id,{state:'blocked_policy',updated_at:now(),error:`mission_policy:${currentMission.reason}`});return}
  task={...task,mode:'parallel',missionDecision:currentMission};
  await patchTask(env,id,{state:'allocating',updated_at:now(),error:''});
  try{const branch=await allocateBranch(env,task);if(branch){await patchTask(env,id,{branch,updated_at:now()});task={...task,branch}}const nodes=await onlineNodeProviders(env);const metrics=await providerPerformanceMetrics(env);const collaboration=await collaborationPolicy(env);const capabilities=await runtimeCapabilities(env,nodes,collaboration);const plan=buildExecutionPlan(task,{...capabilities,providerMetrics:metrics});if(!plan.length){const gate=await freeCostDecisionGate(env,capabilities);if(gate.alert){await patchTask(env,id,{state:'awaiting_paid_decision',updated_at:now(),result_summary:{freePool:gate.snapshot},error:'free_quota_exhausted_paid_decision_required'});return}throw new Error('no_provider_available')}await patchTask(env,id,{state:'running',updated_at:now()});
    await Promise.all(plan.map(entry=>{const prompt=rolePrompt(task,entry.role,{branch:task.branch,missionDecision:task.missionDecision});return entry.providerId.startsWith('node:')?enqueueNodeRun(env,task,entry,prompt):executeDirectRun(env,task,entry,prompt)}));await finalizeTask(env,id);
  }catch(error){await patchTask(env,id,{state:'failed',updated_at:now(),error:clean(error?.message||error)});throw error}
}
async function leaseNodeJob(request,env,node){
  const input=await body(request)||{};
  const detected=safeProviders(input.providers);
  const telemetry=safeNodeTelemetry(input);
  const stamp=now();
  await env.DB.prepare(`UPDATE ai_control_nodes SET providers=?,current_load=?,cpu_load_pct=?,memory_used_pct=?,max_concurrency=?,is_portable=?,auto_execution_eligible=?,system_json=?,state='online',updated_at=?,last_seen_at=? WHERE id=?`).bind(
    JSON.stringify(detected.length?detected:node.providers),telemetry.currentLoad,telemetry.cpuLoadPct,telemetry.memoryUsedPct,telemetry.maxConcurrency,
    telemetry.isPortable?1:0,telemetry.autoExecutionEligible?1:0,telemetry.systemJson,stamp,stamp,node.id,
  ).run();
  if(!telemetry.autoExecutionEligible)return json({job:null,scheduler:{eligible:false,reason:telemetry.isPortable?'portable_device':'hardware_eligibility_unknown'}});
  const providers=(detected.length?detected:node.providers).map(v=>`node:${v}`);
  if(!providers.length)return json({job:null,scheduler:{eligible:true,reason:'no_provider'}});
  const placeholders=providers.map(()=>'?').join(',');
  const leaseUntil=new Date(Date.now()+3*60*1000).toISOString();
  const cutoff=new Date(Date.now()-ONLINE_WINDOW_MS).toISOString();
  const [jobRows,nodeRows,activeRows]=await Promise.all([
    env.DB.prepare(`SELECT * FROM ai_control_jobs WHERE (state='queued' OR (state='leased' AND lease_until<?)) AND provider_id IN (${placeholders}) AND (provider_id <> 'node:ollama-local' OR needs_code_branch=0) ORDER BY created_at ASC LIMIT 20`).bind(stamp,...providers).all(),
    env.DB.prepare(`SELECT id,name,providers,current_load,max_concurrency,last_seen_at FROM ai_control_nodes WHERE state='online' AND auto_execution_eligible=1 AND is_portable=0 AND last_seen_at>=? ORDER BY current_load ASC,last_seen_at DESC`).bind(cutoff).all(),
    env.DB.prepare("SELECT lease_owner AS node_id,COUNT(*) AS active_count FROM ai_control_jobs WHERE state='leased' AND lease_until>=? AND lease_owner!='' GROUP BY lease_owner").bind(stamp).all(),
  ]);
  const active=new Map((activeRows.results||[]).map(row=>[row.node_id,Number(row.active_count)||0]));
  const nodes=(nodeRows.results||[]).map(row=>({
    id:row.id,name:row.name,providers:storedProviders(row.providers),currentLoad:Number(row.current_load??100),
    maxConcurrency:Math.max(1,Number(row.max_concurrency)||1),activeJobs:active.get(row.id)||0,lastSeenAt:row.last_seen_at,
  }));
  for(const job of jobRows.results||[]){
    const candidates=nodes.filter(candidate=>candidate.providers.some(provider=>`node:${provider}`===job.provider_id)&&candidate.activeJobs<candidate.maxConcurrency);
    candidates.sort(compareLocalExecutionCandidates);
    const chosen=candidates[0];
    if(!chosen||chosen.id!==node.id)continue;
    const result=await env.DB.prepare("UPDATE ai_control_jobs SET state='leased',lease_owner=?,lease_until=?,updated_at=? WHERE id=? AND (state='queued' OR (state='leased' AND lease_until<?))").bind(node.id,leaseUntil,stamp,job.id,stamp).run();
    if(!result.meta?.changes)continue;
    await env.DB.prepare("UPDATE ai_control_runs SET state='leased' WHERE id=?").bind(job.run_id).run();
    return json({job:{id:job.id,taskId:job.task_id,runId:job.run_id,providerId:job.provider_id,role:job.role,prompt:job.prompt,branch:job.branch,repository:job.repository,needsCodeBranch:Boolean(job.needs_code_branch),leaseUntil},scheduler:{eligible:true,strategy:'least_loaded_parallel',selectedNodeId:node.id,currentLoad:chosen.currentLoad,activeJobs:chosen.activeJobs,maxConcurrency:chosen.maxConcurrency}});
  }
  return json({job:null,scheduler:{eligible:true,strategy:'least_loaded_parallel',reason:'another_node_preferred_or_queue_empty'}});
}
async function completeNodeJob(request,env,node,jobId){
  const input=await body(request)||{};const job=await env.DB.prepare('SELECT * FROM ai_control_jobs WHERE id=?').bind(jobId).first();if(!job)return json({error:'job_not_found'},404);if(job.lease_owner!==node.id)return json({error:'job_lease_owner_mismatch'},409);const ok=input.ok===true;const stamp=now();const output=clean(input.output).slice(0,250000);const error=clean(input.error).slice(0,8000);
  await env.DB.prepare('UPDATE ai_control_jobs SET state=?,output=?,error=?,updated_at=?,finished_at=? WHERE id=?').bind(ok?'completed':'failed',output,error,stamp,stamp,jobId).run();
  await finishRun(env,{id:job.run_id,state:ok?'completed':'failed',output,error,finishedAt:stamp});
  const task=await getTask(env,job.task_id);
  if(task?.createdBy?.startsWith('commons:')){
    await patchTask(env,job.task_id,{state:ok?'completed':'failed',updated_at:stamp,error:ok?'':'local_model_failed',result_summary:ok?{finalResponse:output.slice(0,12000)}:{}});
    return json({ok:true,commonsChat:{state:ok?'completed':'failed'}});
  }
  if(task?.createdBy==='ekodi-site-improvement-scheduler'){
    if(!ok){
      await failSiteImprovementTask(env,job.task_id,error||'site_improvement_node_failed');
      await patchTask(env,job.task_id,{state:'failed',updated_at:stamp,error:error||'site_improvement_node_failed'});
      return json({ok:true,siteImprovement:{state:'failed'}});
    }
    const review=await completeSiteImprovementNodeJob(env,task,output);
    if(review.handled){
      const state=review.state==='no_change'?'completed':review.state==='pr_open'?'approval_required':'approval_required';
      const approvalState=review.state==='pr_open'?'system_release_pending':review.state==='no_change'?'system_verified':'human_review_required';
      await patchTask(env,job.task_id,{state,approval_state:approvalState,updated_at:stamp,error:review.state==='blocked'?clean(review.reason||review.error):''});
      return json({ok:true,siteImprovement:review});
    }
  }
  await finalizeTask(env,job.task_id);return json({ok:true});
}

// 개선 한 바퀴가 끝나면 그 사이트의 AI 이름으로 보고를 남긴다.
// 보고는 기록이다. 기록이 개선을 인질로 잡으면 안 되므로 어떤 실패도 삼킨다.
function siteAiFor(siteId){
  try{return buildSiteAiRoster(eligibleSiteImprovementTargets()).find(r=>r.siteId===siteId)||null}
  catch{return null}
}
async function fileSiteAiImprovementReport(env,claim,{acted=[],proposed=[],decisionNeeded=[],taskId=null}={}){
  try{
    const ai=siteAiFor(claim?.site?.id);
    if(!ai)return{recorded:false,reason:'site_ai_not_in_roster'};
    const report=siteAiReport({
      ai,
      observed:[claim?.traffic?.reason?('트래픽 창: '+clean(claim.traffic.reason)):'저트래픽 창에서 선택됨'],
      acted,proposed,decisionNeeded,
      // 언약 성적표 수집기가 아직 없다. 성적표 없이 부르면 바닥이 걸린 사이트는
      // 제안을 보류하고 '결정 필요' 로 올린다 — 닫는 쪽으로 틀린다.
      scorecard:null,
    });
    return await recordSiteAiReport(env,{report,runDay:claim?.day,taskId});
  }catch(error){return{recorded:false,reason:'report_skipped',detail:clean(error?.message||error)}}
}

// 자율 고리가 집어들 수 있는 승인 등급.
//
// owner 는 들어가지 않는다 — 사람이 결정할 일을 고리가 대신 하면, 등급을 적어 둔
// 뜻이 사라진다. orchestrator 가 들어가는 이유는 이 고리가 실제로 총괄 승인의
// 모양을 갖추고 있기 때문이다: 중앙AI 가 바뀐 파일을 검토하고(reviewChangedFiles),
// PR 이 릴리스 게이트를 지나고, 배포 뒤 운영 표면을 확인한 다음에야 순번이 넘어간다.
// autonomous 는 그보다 좁으므로 당연히 포함된다.
const LOOP_EXECUTABLE_APPROVALS=new Set(['autonomous','orchestrator']);

/**
 * 고리가 집어들 수 있는 지시 중 가장 오래된 것.
 * 못 찾으면 null 을 돌려주고, 고리는 평소처럼 순번대로 돈다 — 지시 조회가 실패해도
 * 개선이 멈추지 않는다.
 */
async function nextExecutableDirective(env){
  try{
    const open=await readSiteAiDirectives(env,{limit:60,pendingOnly:true});
    if(open?.available!==true)return null;
    const known=new Set(buildSiteAiRoster(eligibleSiteImprovementTargets()).map(r=>r.aiId));
    const candidates=(open.directives||[])
      .filter(d=>!d.claimedAt&&known.has(d.aiId)&&LOOP_EXECUTABLE_APPROVALS.has(d.requiredApproval))
      .sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
    return candidates[0]||null;
  }catch{return null}
}

/** 릴리스가 끝난 사이트AI 가 맡고 있던 지시를 완료로 적는다. */
async function completeDirectivesForReleasedSite(env,release={}){
  const siteId=clean(release?.siteId,120);
  if(!siteId)return{completed:0,reason:'released_site_unknown'};
  try{
    const open=await readSiteAiDirectives(env,{limit:60,pendingOnly:true});
    if(open?.available!==true)return{completed:0,reason:open?.reason||'directives_unavailable'};
    const mine=(open.directives||[]).filter(d=>d.siteId===siteId&&d.claimedAt&&!d.completedAt);
    let done=0;
    for(const d of mine){
      const out=await completeSiteAiDirective(env,{
        id:d.id,aiId:d.aiId,
        note:'개선 릴리스가 운영까지 확인되었습니다'+(release?.production?' (운영 확인 포함)':''),
      });
      if(out?.completed===true)done+=1;
    }
    return{completed:done,considered:mine.length};
  }catch(error){return{completed:0,reason:'directive_complete_failed',detail:clean(error?.message||error)}}
}

async function runScheduledSiteImprovement(env){
  if(env.AI_TASK_EXECUTION_ENABLED!=='true')return{started:false,reason:'task_execution_disabled'};
  await releaseStalledSiteImprovement(env);
  const release=await reconcileSiteImprovementRelease(env);
  if(release.handled&&release.state!=='completed')return{started:false,reason:'release_reconciliation_active',release};
  // 릴리스가 끝났으면 그 사이트가 맡고 있던 지시를 완료로 적는다. 적지 않으면
  // 지시가 '맡은 채' 영원히 남고, 최고관리자 화면에서 끝난 일과 구별되지 않는다.
  const directiveClosure=release.handled&&release.state==='completed'
    ? await completeDirectivesForReleasedSite(env,release) : null;

  // 지시는 순번을 앞선다. 권한을 넓히지는 않는다 — 등급이 owner 인 지시는 여기서
  // 아예 후보가 되지 않고, 예산·트래픽 관문은 claim 안에서 그대로 지난다.
  const pending=await nextExecutableDirective(env);
  const claim=await claimLowTrafficSiteImprovement(env,pending?{preferSiteId:pending.siteId}:{});
  if(!claim.claimed)return{started:false,reason:claim.reason,claim,directiveClosure};

  // 지정이 실제로 통했는지 확인한 뒤에만 지시를 집어든다. 재시도 등으로 다른
  // 사이트가 뽑혔으면 그 지시는 손대지 않고 다음 차례를 기다린다.
  let directive=null;
  if(pending&&claim.site?.id===pending.siteId){
    const picked=await claimSiteAiDirective(env,{id:pending.id,aiId:pending.aiId});
    if(picked?.claimed===true)directive=pending;
  }
  const work=directive?{...claim,directive}:claim;

  let task=null;
  try{
    const nodeProviders=await onlineNodeProviders(env);
    const localProvider=['codex','gemini-cli'].find(provider=>nodeProviders.includes(provider))||'';
    const input=normalizeTaskInput({
      title:(directive?'EKODI directed site improvement: ':'EKODI daily site improvement: ')+claim.site.name,
      prompt:buildSiteImprovementPrompt(work),
      providers:localProvider?['node:'+localProvider]:[],
      needsCodeBranch:true,
      origin:{provider:'ekodi',channel:'site-improvement-scheduler',requestId:'site-improvement:'+claim.day+':'+claim.site.id,siteAiId:siteAiFor(claim.site.id)?.aiId||null,directiveId:directive?.id||null},
      governance:{
        agentId:'chief',
        area:'software_change',
        delegated:true,
        reversible:true,
        logged:true,
        preflightVerified:true,
        existingBoundary:true,
        rollbackDefined:true,
        verificationDefined:true,
        postVerificationRequired:true,
        production:false,
        standingDelegation:true,
      },
    });
    const missionDecision=evaluateTaskMissionPolicy(input);
    if(missionDecision.forbidden||missionDecision.humanGate)throw new Error('site_improvement_mission_gate:'+missionDecision.reason);
    const stamp=now();
    task={...input,missionDecision,id:createTaskId(),state:'queued',createdBy:'ekodi-site-improvement-scheduler',createdAt:stamp,updatedAt:stamp};
    await insertTask(env,task);
    const branch=await allocateBranch(env,task);
    if(!branch)throw new Error('site_improvement_branch_allocation_unavailable');
    task={...task,branch};
    await patchTask(env,task.id,{branch,state:'running',updated_at:now(),error:''});
    await attachSiteImprovementTask(env,claim,task);

    if(!localProvider){
      const cloud=await dispatchCloudSiteImprovement(env,claim,task);
      await patchTask(env,task.id,{state:'running',updated_at:now(),result_summary:{executionLane:cloud.lane,fallback:true,reason:'no_online_code_node_provider'}});
      const cloudReport=await fileSiteAiImprovementReport(env,claim,{
        acted:['개선 과제를 클라우드 레인으로 올렸다',...(directive?['최고관리자 지시를 맡았다: '+clean(directive.instruction,160)]:[])],
        taskId:task.id});
      return{started:true,taskId:task.id,branch,site:claim.site.id,provider:'cloud:github-hosted-codex',fallback:true,traffic:claim.traffic,siteAiReport:cloudReport,directiveId:directive?.id||null,directiveOutranksRotation:claim.directiveOutranksRotation===true,directiveClosure};
    }

    const entry={providerId:'node:'+localProvider,role:'site-improvement-builder',routerScore:0,routerScoreBreakdown:{scheduled:true,lowTraffic:true},routerScorePolicyVersion:AI_ROUTER_SCORE_POLICY.version};
    const prompt=rolePrompt(task,entry.role,{branch,missionDecision});
    await enqueueNodeRun(env,task,entry,prompt);
    await markSiteImprovementRunning(env,task.id);
    const localReport=await fileSiteAiImprovementReport(env,claim,{acted:['개선 과제를 '+entry.providerId+' 로 올렸다'],taskId:task.id});
    return{started:true,taskId:task.id,branch,site:claim.site.id,provider:entry.providerId,fallback:false,traffic:claim.traffic,siteAiReport:localReport,directiveId:directive?.id||null,directiveOutranksRotation:claim.directiveOutranksRotation===true,directiveClosure};
  }catch(error){
    await failSiteImprovementClaim(env,claim,error);
    if(task?.id)await patchTask(env,task.id,{state:'failed',updated_at:now(),error:clean(error?.message||error)});
    // 실패도 보고한다. 조용히 넘어가면 최고관리자는 고리가 멈춘 것을 모른다.
    const failReport=await fileSiteAiImprovementReport(env,claim,{
      decisionNeeded:['개선 실행 실패: '+clean(error?.message||error)],taskId:task?.id||null});
    return{started:false,reason:clean(error?.message||error),site:claim.site?.id||'',siteAiReport:failReport,directiveId:directive?.id||null,directiveClosure};
  }
}

function commonsConfig(env={}){return{policy:AI_COMMONS_POLICY,authUrl:'https://ekodi.kr/auth/?site=ai&return_to=https%3A%2F%2Fekodi.kr%2Fai%2F',supabaseUrl:clean(env.SUPABASE_URL),supabasePublishableKey:clean(env.SUPABASE_PUBLISHABLE_KEY)}}
async function commonsChatCapabilities(env){
  const nodes=await onlineNodeProviders(env);
  // Heartbeat alone does not mean a local model can accept real work.
  // Match the scheduler's eligibility and resource gate before showing Ollama as ready.
  let localReady=false;
  if(dbReady(env)){
    const cutoff=new Date(Date.now()-ONLINE_WINDOW_MS).toISOString();
    const data=await env.DB.prepare("SELECT providers FROM ai_control_nodes WHERE state='online' AND auto_execution_eligible=1 AND is_portable=0 AND last_seen_at>=?").bind(cutoff).all();
    localReady=(data.results||[]).some(row=>storedProviders(row.providers).includes('ollama-local'));
  }
  const eligible=nodes.filter(id=>id!=='ollama-local');
  if(localReady)eligible.push('ollama-local');
  return runtimeCapabilities(env,eligible);
}
async function reserveCommonsChatUsage(env,userId,tier){
  if(!dbReady(env))return{error:'state_store_unavailable',status:503};
  const today=new Date().toISOString().slice(0,10);
  const maximum=tier==='paid'?3:20;
  try{
    const result=await env.DB.prepare("INSERT INTO ai_commons_chat_usage(user_id,day_utc,tier,request_count) VALUES(?,?,?,1) ON CONFLICT(user_id,day_utc,tier) DO UPDATE SET request_count=request_count+1 WHERE request_count < ?").bind(userId,today,tier,maximum).run();
    return result.meta?.changes?{ok:true}:{error:'daily_chat_limit_reached',status:429};
  }catch(error){console.error('AI Commons usage store unavailable',clean(error?.message||error).slice(0,100));return{error:'chat_usage_store_unavailable',status:503};}
}
async function commonsPaidAuthorized(env,userId){
  if(env.AI_COMMONS_PAID_CHAT_ENABLED!=='true')return false;
  // A global paid switch never entitles all free accounts to charge the platform.
  // EKODIPAY-ENTITLEMENT-002 (2026-12-13): a verified EKODI Pay 'ai' subscription (paid or trial period not yet over) entitles the member.
  // The operator allowlist stays as the interim gate for accounts without a subscription.
  if(!userId)return false;
  const userIds=clean(env.AI_COMMONS_PAID_CHAT_USER_IDS).split(',').map(clean).filter(Boolean);
  if(userIds.includes(userId))return true;
  return dbReady(env)?hasSiteEntitlement(env.DB,userId,'ai'):false;
}
async function handleCommonsChat(request,env,url){
  if(request.method==='GET'&&url.pathname==='/api/commons/chat/status'){
    let memberId='';
    if(bearer(request)){const auth=await requireCommonsMember(request,env);memberId=clean(auth.user?.id);}
    try{const capabilities=await commonsChatCapabilities(env);return json({providers:commonsChatStatus(capabilities,await commonsPaidAuthorized(env,memberId))})}
    catch{return json({providers:commonsChatStatus()})}
  }
  if(request.method==='POST'&&url.pathname==='/api/commons/chat'){
    const auth=await requireCommonsMember(request,env);if(auth.error)return auth.error;
    let input;try{input=normalizeCommonsChatInput(await body(request))}catch(error){return json({error:clean(error.message)},400)}
    let capabilities;try{capabilities=await commonsChatCapabilities(env)}catch{return json({error:'provider_status_unavailable'},503)}
    const providers=selectCommonsChatProviders(input.mode,capabilities,await commonsPaidAuthorized(env,auth.user.id));
    if(!providers.length)return json({error:input.mode==='gpt'||input.mode==='claude'?'paid_provider_not_enabled':'provider_unavailable'},503);
    const tier=input.mode==='ollama'?'local':(input.mode==='gpt'||input.mode==='claude'?'paid':'free');
    const usage=await reserveCommonsChatUsage(env,auth.user.id,tier);if(!usage.ok)return json({error:usage.error},usage.status);
    let sources=[],webStatus=null;
    if(input.web){
      try{const found=await searchCommonsWeb(input.messages.at(-1).content,env);sources=found.sources;webStatus=found.status;
        console.log('AI Commons web search',JSON.stringify({sources:sources.length,status:webStatus}))}
      catch(error){webStatus={error:'unavailable'};console.warn('AI Commons web search unavailable',clean(error?.message||error).slice(0,100))}
    }
    const webMeta={web:input.web,sources,webStatus};
    const prompt=buildCommonsChatPrompt(input.messages,{task:input.task,webContext:commonsWebContext(sources)});
    if(input.mode==='ollama'){
      const stamp=now(),id=crypto.randomUUID();
      const task={id,title:'EKODI Commons Chat',prompt,requestedProviders:['node:ollama-local'],needsCodeBranch:false,branch:'',
        missionDecision:{policyVersion:AI_CONTROL_POLICY.missionPolicyVersion,tier:'observe',reason:'commons_conversation',analysisOnly:true},
        governance:{origin:{provider:'ekodi',channel:'commons-chat',requestId:id}},createdBy:'commons:'+auth.user.id,state:'running',createdAt:stamp,updatedAt:stamp};
      try{
        await insertTask(env,task);
        await enqueueNodeRun(env,task,{providerId:'node:ollama-local',role:'commons-chat'},prompt);
        return json({ok:true,jobId:id,state:'queued',provider:'ollama',...webMeta},202);
      }catch(error){console.error('AI Commons local queue unavailable',clean(error?.message||error).slice(0,100));return json({error:'local_queue_unavailable'},503)}
    }
    const task={id:crypto.randomUUID(),title:'EKODI Commons Chat',origin:{provider:'ekodi',channel:'commons-chat'}};
    const failures=[];
    // With web evidence attached, a failed round is retried once with the plain conversation prompt.
    const prompts=sources.length?[[prompt,true],[buildCommonsChatPrompt(input.messages,{task:input.task}),false]]:[[prompt,false]];
    for(const [attemptPrompt,withWeb] of prompts){
      for(const providerId of providers){
        try{
          const result=await invokeProviderWithMeta(env,providerId,attemptPrompt,task,'commons-chat');
          const answer=clean(result.text).slice(0,12000);if(!answer)throw new Error('empty_model_answer');
          await recordFreeProviderOutcome(env,providerId,{ok:true,quota:result.quota||null}).catch(()=>{});
          return json({ok:true,reply:answer,provider:providerId,...webMeta,...(withWeb||!sources.length?{}:{sources:[],webFallback:true})});
        }catch(error){
          await recordFreeProviderOutcome(env,providerId,{ok:false,error}).catch(()=>{});
          failures.push(commonsProviderFailure(providerId,error));
          console.warn('AI Commons provider failed',providerId,withWeb?'web':'plain',clean(error?.message||error).slice(0,160));
        }
      }
    }
    return json({error:'all_providers_unavailable',failures:failures.slice(0,10)},503);
  }
  const match=url.pathname.match(/^\/api\/commons\/chat\/jobs\/([a-f0-9-]{36})$/);
  if(request.method==='GET'&&match){
    const auth=await requireCommonsMember(request,env);if(auth.error)return auth.error;
    const task=await getTask(env,match[1]);if(!task||task.createdBy!=='commons:'+auth.user.id)return json({error:'job_not_found'},404);
    const pending=!['completed','failed'].includes(task.state);
    if(pending&&Date.now()-Date.parse(task.createdAt)>10*60*1000)return json({state:'expired',error:'local_queue_timeout'});
    return json({state:task.state,...(task.state==='completed'?{reply:clean(task.resultSummary?.finalResponse).slice(0,12000),provider:'ollama'}:{}),
      ...(task.state==='failed'?{error:'local_model_failed'}:{})});
  }
  return null;
}
// Short, secret-free failure codes so the operator can see why every free engine refused.
function commonsProviderFailure(providerId,error){
  const name={'gemini-free':'gemini','openrouter-free':'openrouter','groq-free':'groq','huggingface-free-credit':'hf','cloudflare-workers-ai':'workers-ai'}[providerId]||'ai';
  const status=Number(error?.status||0);
  const message=clean(error?.message||error);
  const code=status?'http_'+status:error?.name==='TimeoutError'||/timeout|timed out/i.test(message)?'timeout':
    (message.match(/^[A-Za-z0-9_.-]{3,40}/)?.[0]||'error');
  return name+':'+code.toLowerCase().slice(0,40);
}
async function requireCommonsMember(request,env){
  const token=bearer(request);if(!token)return{error:json({error:'authentication_required'},401)};
  if(!supabaseReady(env))return{error:json({error:'identity_unavailable'},503)};
  const response=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY,authorization:`Bearer ${token}`}});
  const user=await response.json().catch(()=>({}));if(!response.ok||!user?.id)return{error:json({error:'invalid_session'},401)};
  return{user:{id:clean(user.id),email:clean(user.email)}};
}
async function ideaFingerprint(input){
  const data=new TextEncoder().encode([input.problem,input.outcome].join('|').toLocaleLowerCase('ko-KR'));
  const digest=await crypto.subtle.digest('SHA-256',data);return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
async function similarIdeaFingerprint(env,input,fallback){
  if(!dbReady(env))return fallback;
  try{const rows=await env.DB.prepare('SELECT fingerprint,MAX(problem) problem,MAX(outcome) outcome FROM ai_commons_ideas GROUP BY fingerprint ORDER BY MAX(updated_at) DESC LIMIT 200').all();
    const source=input.problem+' '+input.outcome;let best={score:0,fingerprint:fallback};for(const row of rows.results||[]){const score=requestSimilarity(source,(row.problem||'')+' '+(row.outcome||''));if(score>best.score)best={score,fingerprint:row.fingerprint};}
    return best.score>=0.74?best.fingerprint:fallback;
  }catch{return fallback;}
}
async function commonsPage(request,env){
  const target=new URL(request.url);target.pathname='/commons';target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),request));const out=new Response(asset.body,asset);
  for(const [key,value] of Object.entries(headers()))out.headers.set(key,value);out.headers.set('cache-control','no-store');out.headers.set('x-ekodi-ai-surface','commons');return out;
}

async function commonsBrowserAsset(request,env,assetName,contentType){
  const target=new URL(request.url);target.pathname='/' + assetName;target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),{method:'GET',headers:request.headers}));
  if(!asset.ok)return json({error:'commons_asset_unavailable'},503);
  const out=new Response(request.method==='HEAD'?null:asset.body,asset);
  for(const [key,value] of Object.entries(headers()))out.headers.set(key,value);
  out.headers.set('content-type',contentType);out.headers.set('cache-control','no-store');out.headers.set('x-ekodi-ai-asset','worker-owned-v1');return out;
}

// EKODI-AI-STATS-001 (2026-12-05): AI 통계분석 도우미 (/ai/stats/). Browser-only computation; no data leaves the device.
async function statsAsset(request,env,assetName,contentType,surface){
  const target=new URL(request.url);target.pathname='/'+assetName;target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),{method:'GET',headers:request.headers}));if(!asset.ok)return json({error:'stats_unavailable'},503);
  const out=new Response(request.method==='HEAD'?null:asset.body,asset);
  for(const [key,value] of Object.entries(headers()))out.headers.set(key,value);
  if(contentType)out.headers.set('content-type',contentType);out.headers.set('cache-control','no-store');out.headers.set('x-ekodi-ai-surface',surface);return out;
}
async function interpreterPage(request,env){
  const target=new URL(request.url);target.pathname='/interpreter';target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),request));if(!asset.ok)return json({error:'interpreter_unavailable'},503);
  const out=new Response(request.method==='HEAD'?null:asset.body,asset);
  for(const [key,value] of Object.entries(interpreterHeaders()))out.headers.set(key,value);
  out.headers.set('cache-control','no-store');out.headers.set('x-ekodi-ai-surface','interpreter');return out;
}
async function interpreterBrowserAsset(request,env,assetName,contentType){
  const target=new URL(request.url);target.pathname='/' + assetName;target.search='';
  const asset=await env.ASSETS.fetch(new Request(target.toString(),{method:'GET',headers:request.headers}));if(!asset.ok)return json({error:'interpreter_asset_unavailable'},503);
  const out=new Response(request.method==='HEAD'?null:asset.body,asset);
  for(const [key,value] of Object.entries(headers()))out.headers.set(key,value);
  out.headers.set('content-type',contentType);out.headers.set('cache-control','no-store');out.headers.set('x-ekodi-ai-asset','interpreter-v1');return out;
}

function escapeHtml(value=''){return String(value).replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]))}
function aiServiceEntry(request){
  const url=new URL(request.url);const service=resolveExecutionServiceEntry(url.pathname,capabilityRegistry);
  if(!service||!service.usableNow||service.deliveryMode==='direct')return null;
  const target=clean(service.targetUrl);if(!target)return null;
  const paid=service.access?.paidAvailable===true;
  let advanced=null;if(paid){advanced=new URL('https://ekodi.kr/auth/');advanced.searchParams.set('site',clean(service.membershipSite)||'marketing');advanced.searchParams.set('return_to',target);advanced.searchParams.set('review','1');advanced.searchParams.set('plan','plus');}
  const accessText=paid?'기본 기능은 로그인 없이 바로 사용할 수 있습니다. 유료 고급 기능을 선택할 때 로그인 후 구독·결제를 안내합니다.':'기본 기능은 바로 사용할 수 있습니다. 저장·개인화처럼 계정이 필요한 기능에서만 로그인을 안내합니다.';
  const advancedLink=paid?'<a class="advanced" href="'+escapeHtml(advanced.toString())+'">고급 기능 · 로그인/구독</a>':'';
  const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>'+escapeHtml(service.label)+' | EKODI 모두의 AI</title><style>body{margin:0;background:#f7faf8;color:#16251b;font-family:system-ui,-apple-system,"Noto Sans KR",sans-serif}main{width:min(720px,calc(100% - 32px));margin:8vh auto;padding:32px;border:1px solid #dfe8e2;border-radius:22px;background:#fff}a{display:inline-flex;align-items:center;min-height:44px;padding:0 16px;border-radius:12px;text-decoration:none;font-weight:800;margin:4px 8px 4px 0}h1{font-size:clamp(1.8rem,5vw,2.8rem);word-break:keep-all}.lead{color:#516159;line-height:1.7}.access{padding:14px 16px;background:#f3f8f5;border-radius:14px;margin:18px 0}.run{background:#167247;color:#fff}.advanced{border:1px solid #9fc9b4;color:#135d3d;background:#f3faf6}.back{border:1px solid #dfe8e2;color:#405047}</style></head><body><main><p>EKODI 모두의 AI · '+escapeHtml(service.sourceKind==='specialist'?'전문서비스':'공통기능')+'</p><h1>'+escapeHtml(service.label)+'</h1><p class="lead">'+escapeHtml(service.description||'필요한 기능을 바로 시작합니다.')+'</p><div class="access">'+escapeHtml(accessText)+'</div><a class="run" href="'+escapeHtml(target)+'">기본 기능 바로 사용</a>'+advancedLink+'<a class="back" href="/ai/">모두의 AI</a></main></body></html>';
  const out=new Response(request.method==='HEAD'?null:html,{status:200,headers:{'content-type':'text/html; charset=utf-8',...headers()}});
  out.headers.set('cache-control','no-store');out.headers.set('x-ekodi-ai-surface','service-entry');return out;
}

async function requireCommonsSuperAdmin(request,env){
  const central=await centralAdminSession(request,env,'ai:publish');
  if(central){if(central.error)return central;if(central.user?.role!=='super_admin')return{error:json({error:'super_admin_required'},403)};return central;}
  const legacy=await legacySupabaseAdmin(request,env);if(legacy.error)return legacy;
  const allowed=clean(env.SUPER_ADMIN_EMAILS||env.SUPER_ADMIN_EMAIL).split(',').map(v=>v.trim().toLowerCase()).filter(Boolean);
  if(!allowed.length||!allowed.includes(legacy.user.email))return{error:json({error:'super_admin_required'},403)};
  return legacy;
}
async function aggregateCommonsIdeas(env,limit=100,view=publicRequestView){
  const sql='SELECT MIN(id) id,fingerprint,MAX(problem) problem,MAX(outcome) outcome,MAX(audience) audience,MAX(current_way) current_way,MAX(status) status,MAX(matched_capability_id) matched_capability_id,MAX(development_task_id) development_task_id,MAX(review_decision) review_decision,(SELECT GROUP_CONCAT(DISTINCT src.source_service_id) FROM ai_commons_idea_sources src WHERE src.fingerprint=ai_commons_ideas.fingerprint) source_services,COUNT(DISTINCT user_id) request_count,MIN(created_at) created_at,MAX(updated_at) updated_at FROM ai_commons_ideas GROUP BY fingerprint ORDER BY request_count DESC,updated_at DESC LIMIT ?';
  const rows=await env.DB.prepare(sql).bind(Math.max(1,Math.min(200,Number(limit)||100))).all();return(rows.results||[]).map(view);
}
async function updateIdeaGroup(env,fingerprint,fields={}){const entries=Object.entries(fields);if(!entries.length)return;await env.DB.prepare('UPDATE ai_commons_ideas SET '+entries.map(([key])=>key+'=?').join(',')+' WHERE fingerprint=?').bind(...entries.map(([,value])=>value),fingerprint).run();}
async function recordCommonsSource(env,userId,fingerprint,sourceServiceId){if(!sourceServiceId)return;try{await env.DB.prepare('INSERT OR IGNORE INTO ai_commons_idea_sources (id,user_id,fingerprint,source_service_id,created_at) VALUES (?,?,?,?,?)').bind(crypto.randomUUID(),userId,fingerprint,sourceServiceId,now()).run();}catch(error){console.warn('ai commons source',clean(error?.message||error));}}

function commonsVerifiedEvidence(allRuns=[]){
  for(const run of allRuns){if(!String(run.providerId||'').startsWith('node:')||run.state!=='completed')continue;
    const match=String(run.output||'').match(/EKODI_COMMONS_EVIDENCE:\s*(\{[^\r\n]+\})/i);if(!match)continue;
    try{const e=JSON.parse(match[1]);if(e.implementation===true&&e.tests===true&&e.security===true&&e.rollback===true)return{providerId:run.providerId,evidence:e};}catch{}
  }return null;
}
async function startCommonsPipeline(env,ctx,auth,input,fingerprint){
  if(env.AI_TASK_EXECUTION_ENABLED!=='true')return null;const stamp=now();
  const devInput=normalizeTaskInput({title:'AI Commons build: '+input.outcome.slice(0,90),prompt:[
    'Implement the requested EKODI AI Commons execution service in the isolated development branch.',
    'Request: '+input.outcome,'Problem: '+input.problem,'Audience: '+input.audience,
    'Reuse existing EKODI capabilities and shared modules first. Do not deploy to production.',
    'Implement, run relevant tests, perform security and regression checks, and define rollback.',
    'Only after real verification, end your output with exactly one line: EKODI_COMMONS_EVIDENCE: {"implementation":true,"tests":true,"security":true,"rollback":true}',
    'If any item is not verified, do not emit that evidence line. Final public availability is decided only by the EKODI super administrator.'
  ].join('\n'),mode:'parallel',needsCodeBranch:true,governance:{agentId:'chief',area:'software_change',delegated:true,reversible:true,logged:true,preflightVerified:true,existingBoundary:true,rollbackDefined:true,verificationDefined:true,postVerificationRequired:true,production:false}});
  const missionDecision=evaluateTaskMissionPolicy(devInput);const task={...devInput,missionDecision,id:createTaskId(),state:missionDecision.forbidden?'blocked_policy':'queued',createdBy:auth.user.email||auth.user.id,createdAt:stamp,updatedAt:stamp};
  await insertTask(env,task);await updateIdeaGroup(env,fingerprint,{status:'candidate',development_task_id:task.id,updated_at:stamp});
  const work=(async()=>{try{await execute(env,task.id);const finished=await getTask(env,task.id);const evidence=commonsVerifiedEvidence(await runs(env,task.id));
    if(finished?.state==='approval_required'&&evidence){await patchTask(env,task.id,{approval_state:'system_verified',state:'completed',updated_at:now()});await updateIdeaGroup(env,fingerprint,{status:'verified',updated_at:now()});await updateIdeaGroup(env,fingerprint,{status:'staged',updated_at:now()});}
    else if(finished?.state==='approval_required')await updateIdeaGroup(env,fingerprint,{status:'sandboxed',updated_at:now()});else await updateIdeaGroup(env,fingerprint,{status:'triaged',updated_at:now()});
  }catch{await updateIdeaGroup(env,fingerprint,{status:'triaged',updated_at:now()});}})();if(ctx?.waitUntil)ctx.waitUntil(work);return task;
}
async function handleCommonsAdmin(request,env,url){
  const auth=await requireCommonsSuperAdmin(request,env);if(auth.error)return auth.error;if(!dbReady(env))return json({error:'state_store_unavailable'},503);
  if(url.pathname.startsWith('/api/commons/admin/assistance/')){
    const quoteApprovers=clean(env.EKODIBIZ_ASSISTANCE_QUOTE_APPROVERS).split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    if(!quoteApprovers.length||!quoteApprovers.includes(clean(auth.user.email).toLowerCase()))return json({error:'merchant_quote_role_required'},403);
  }
  if(url.pathname==='/api/commons/admin/assistance/pricebook'){
    if(request.method==='GET'){
      const current=await loadApprovedAssistancePricebook(env);
      return json({merchant:'EKODIBIZ',active:current?
        {policyVersion:current.policy_version,approvedAt:current.approved_at,items:JSON.parse(current.items_json).items}:null,
        plans:assistanceCatalogue(env).map(p=>({id:p.id,label:p.label,free:Boolean(p.free)})),
        paymentEnabled:false,contractExecuted:false});
    }
    if(request.method==='POST'){
      const input=await body(request);
      let approved;
      try{approved=approveAssistancePricebook(input||{})}
      catch(error){return json({error:clean(error.message)||'pricebook_invalid'},400)}
      if(!dbReady(env))return json({error:'state_store_unavailable'},503);
      const stamped=now();
      try{
        await env.DB.prepare("INSERT INTO ai_assistance_pricebooks (id,policy_version,items_json,status,approved_by,approved_at) VALUES (?,?,?,'approved',?,?)")
          .bind(crypto.randomUUID(),approved.policyVersion,JSON.stringify(approved),auth.user.email,stamped).run();
        return json({ok:true,policyVersion:approved.policyVersion,approvedAt:stamped,
          publishedPrices:approved.items,checkoutEnabled:false,contractExecuted:false},201);
      }catch{return json({error:'pricebook_version_conflict_or_unavailable'},409)}
    }
    return json({error:'method_not_allowed'},405);
  }
  if(request.method==='GET'&&url.pathname==='/api/commons/admin/assistance/requests'){
    try{
      const rows=await env.DB.prepare("SELECT r.id,r.notice_title,r.applicant_name,r.organization,r.plans_json,r.state,r.created_at,q.id quote_id,q.status quote_status FROM ai_assistance_requests r LEFT JOIN ai_assistance_quotes q ON q.request_id=r.id ORDER BY r.created_at DESC LIMIT 50").all();
      return json({requests:(rows.results||[]).map(r=>({id:r.id,noticeTitle:r.notice_title,applicantName:r.applicant_name,organization:r.organization,plans:JSON.parse(r.plans_json||'[]').map(p=>({id:p.id,label:p.label})),state:r.state,createdAt:r.created_at,quoteId:r.quote_id||null,quoteStatus:r.quote_status||null})),contractPolicy:merchantContractReadiness(env),payment:paymentReadiness()});
    }catch{return json({error:'assistance_schema_unavailable'},503)}
  }
  const quoteRequest=url.pathname.match(/^\/api\/commons\/admin\/assistance\/requests\/([a-f0-9-]{36})\/quote$/);
  if(quoteRequest&&request.method==='POST'){
    const input=await body(request);
    const requestId=quoteRequest[1];
    const row=await env.DB.prepare('SELECT id,user_id,notice_id,notice_title,applicant_name,organization,plans_json,state FROM ai_assistance_requests WHERE id=?').bind(requestId).first();
    if(!row)return json({error:'request_not_found'},404);
    if(row.state!=='review_requested')return json({error:'request_not_quoteable'},409);
    let quote;
    try{quote=normalizeMerchantQuote(input||{},JSON.parse(row.plans_json),env,now(),row)}
    catch(e){return json({error:clean(e.message)||'invalid_quote'},400)}
    const digest=await quoteDigest(quote),quoteId=crypto.randomUUID(),stamp=now();
    try{
      const result=await env.DB.batch([
        env.DB.prepare("UPDATE ai_assistance_requests SET state='merchant_approved',updated_at=? WHERE id=? AND state='review_requested'").bind(stamp,requestId),
        env.DB.prepare("INSERT INTO ai_assistance_quotes (id,request_id,user_id,digest,snapshot_json,total_krw,status,approved_by,issued_at,expires_at) VALUES (?,?,?,?,?,?,'issued',?,?,?)")
          .bind(quoteId,requestId,row.user_id,digest,JSON.stringify(quote),quote.totalAmount,auth.user.id,stamp,quote.expiresAt),
        env.DB.prepare('INSERT INTO ai_assistance_events (id,request_id,actor_id,kind,event_json,created_at) VALUES (?,?,?,?,?,?)')
          .bind(crypto.randomUUID(),requestId,auth.user.id,'quote_issued',JSON.stringify({quoteId,digest}),stamp)
      ]);
      if(result[0]?.meta?.changes!==1)throw new Error('request_state_race');
      return json({ok:true,quoteId,status:'issued',totalAmount:quote.totalAmount,currency:'KRW',contractExecuted:false,paymentEnabled:false},201);
    }catch(e){console.warn('assistance quote atomic publish',clean(e?.message||e).slice(0,130));return json({error:'quote_conflict_or_unavailable'},409)}
  }
  if(request.method==='GET'&&url.pathname==='/api/commons/admin/requests')return json({requests:await aggregateCommonsIdeas(env,200,adminIdeaView),finalPublishAuthority:'super_admin'});
  const match=url.pathname.match(/^\/api\/commons\/admin\/requests\/([a-f0-9]{64})\/decision$/);if(request.method==='POST'&&match){
    const input=await body(request)||{};const decision=clean(input.decision).toLowerCase();const fingerprint=match[1];const rows=await aggregateCommonsIdeas(env,200,adminIdeaView);const idea=rows.find(item=>item.fingerprint===fingerprint);if(!idea)return json({error:'request_not_found'},404);
    if(decision==='publish'){if(!canFinalPublish(idea.status))return json({error:'request_not_staged'},409);await updateIdeaGroup(env,fingerprint,{status:'shared',review_decision:'publish',reviewed_by:auth.user.email,reviewed_at:now(),published_service_id:clean(input.serviceId),updated_at:now()});}
    else if(decision==='hold')await updateIdeaGroup(env,fingerprint,{review_decision:'hold',reviewed_by:auth.user.email,reviewed_at:now(),updated_at:now()});
    else if(decision==='reject')await updateIdeaGroup(env,fingerprint,{status:'rejected',review_decision:'reject',reviewed_by:auth.user.email,reviewed_at:now(),updated_at:now()});
    else return json({error:'invalid_decision'},400);return json({ok:true,decision});
  }
  return json({error:'not_found'},404);
}

async function handleCommonsApi(request,env,ctx){
  const url=new URL(request.url);if(!url.pathname.startsWith('/api/commons/'))return null;
  if(url.pathname.startsWith('/api/commons/admin/'))return handleCommonsAdmin(request,env,url);
  if(url.pathname.startsWith('/api/commons/chat')){const response=await handleCommonsChat(request,env,url);if(response)return response;}
  if(url.pathname.startsWith('/api/commons/assistance/')){
    const catalog=catalogFromApprovedPricebook(env,await loadApprovedAssistancePricebook(env));
    if(request.method==='GET'&&url.pathname==='/api/commons/assistance/catalog'){
      return json({merchant:'EKODIBIZ',role:'independent_paid_assistance',affiliatedWithIssuingAgency:false,
        plans:catalog,checkoutEnabled:false,agreementExecutionEnabled:false,
        paymentStatus:'merchant_and_payment_verification_required',
        message:'가격·약관은 에코디비즈 승인 후 확정합니다. 정부 공고와 별도의 민간 지원서비스입니다.'});
    }
    const quoteDetail=url.pathname.match(/^\/api\/commons\/assistance\/requests\/([a-f0-9-]{36})$/);
    const quoteAccept=url.pathname.match(/^\/api\/commons\/assistance\/requests\/([a-f0-9-]{36})\/acknowledge$/);
    if(quoteDetail||quoteAccept){
      const auth=await requireCommonsMember(request,env);if(auth.error)return auth.error;
      if(!dbReady(env))return json({error:'state_store_unavailable'},503);
      const id=(quoteDetail||quoteAccept)[1];
      let record;
      try{
        record=await env.DB.prepare('SELECT r.id,r.user_id,r.applicant_name,r.notice_title,r.state,q.id quote_id,q.user_id quote_user_id,q.snapshot_json,q.digest,q.status quote_status,q.expires_at,q.issued_at,q.acknowledged_at,q.total_krw FROM ai_assistance_requests r LEFT JOIN ai_assistance_quotes q ON q.request_id=r.id WHERE r.id=? AND r.user_id=?').bind(id,auth.user.id).first();
      }catch{return json({error:'assistance_schema_unavailable'},503)}
      if(!record)return json({error:'request_not_found'},404);
      if(quoteDetail&&request.method==='GET'){
        let quote=null;
        if(record.quote_id){quote={id:record.quote_id,status:record.quote_status,digest:record.digest,snapshot:JSON.parse(record.snapshot_json),issuedAt:record.issued_at,expiresAt:record.expires_at,acknowledgedAt:record.acknowledged_at};}
        return json({request:{id:record.id,noticeTitle:record.notice_title,applicantName:record.applicant_name,state:record.state},quote,payment:paymentReadiness(),merchantContractExecuted:false});
      }
      if(quoteAccept&&request.method==='POST'){
        if(!record.quote_id||record.state!=='merchant_approved')return json({error:'quote_not_ready'},409);
        const input=await body(request);
        let accepted;
        try{accepted=normalizeQuoteAcknowledgment(input||{},{id:record.quote_id,user_id:record.quote_user_id,status:record.quote_status,expires_at:record.expires_at,digest:record.digest,applicant_name:record.applicant_name},record.user_id,auth.user.id)}
        catch(e){return json({error:clean(e.message)||'quote_not_acceptable'},409)}
        const stamp=now();
        try{
          const results=await env.DB.batch([
            env.DB.prepare("UPDATE ai_assistance_quotes SET status='acknowledged',acknowledged_at=?,acknowledged_by=?,acknowledgment_type=? WHERE id=? AND user_id=? AND digest=? AND status='issued'")
              .bind(stamp,auth.user.id,accepted.acknowledgmentType,record.quote_id,auth.user.id,record.digest),
            env.DB.prepare("UPDATE ai_assistance_requests SET state='contract_pending',updated_at=? WHERE id=? AND user_id=? AND state='merchant_approved'")
              .bind(stamp,id,auth.user.id),
            env.DB.prepare('INSERT INTO ai_assistance_events (id,request_id,actor_id,kind,event_json,created_at) VALUES (?,?,?,?,?,?)')
              .bind(crypto.randomUUID(),id,auth.user.id,'quote_acknowledged',JSON.stringify({quoteId:record.quote_id,digest:record.digest,kind:accepted.acknowledgmentType}),stamp)
          ]);
          if(results[0]?.meta?.changes!==1||results[1]?.meta?.changes!==1)throw new Error('quote_conflict');
          return json({ok:true,state:'contract_pending',customerReviewAcknowledged:true,contractExecuted:false,paymentConfirmed:false,workStarted:false,payment:paymentReadiness()});
        }catch{return json({error:'quote_conflict'},409)}
      }
      return json({error:'method_not_allowed'},405);
    }
    if(url.pathname==='/api/commons/assistance/requests'){
      const auth=await requireCommonsMember(request,env);if(auth.error)return auth.error;
      if(!dbReady(env))return json({error:'state_store_unavailable'},503);
      if(request.method==='GET'){
        try{
          const result=await env.DB.prepare('SELECT id,notice_title,notice_source,plans_json,amount_krw,quote_required,legal_version,merchant,state,created_at FROM ai_assistance_requests WHERE user_id=? ORDER BY created_at DESC LIMIT 30').bind(auth.user.id).all();
          return json({requests:(result.results||[]).map(row=>({id:row.id,noticeTitle:row.notice_title,source:row.notice_source,planIds:JSON.parse(row.plans_json).map(p=>p.id),amount:row.amount_krw,quoteRequired:Boolean(row.quote_required),legalVersion:row.legal_version,merchant:row.merchant,state:row.state,createdAt:row.created_at}))});
        }catch{return json({error:'assistance_schema_unavailable'},503)}
      }
      if(request.method==='POST'){
        const input=await body(request);
        let draft;try{draft=normalizeAssistanceRequest(input||{},catalog)}catch(error){return json({error:clean(error.message)||'invalid_request'},400)}
        const id=crypto.randomUUID(),timestamp=now();
        try{
          await env.DB.prepare('INSERT INTO ai_assistance_requests (id,user_id,notice_id,notice_title,notice_source,notice_url,applicant_name,organization,plans_json,amount_krw,quote_required,legal_version,merchant,state,scope_acknowledged_at,privacy_acknowledged_at,precontract_acknowledged_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .bind(id,auth.user.id,draft.noticeId,draft.noticeTitle,draft.noticeSource,draft.noticeUrl,draft.applicantName,draft.organization,JSON.stringify(draft.selected.plans.map(p=>({id:p.id,label:p.label,deliverables:p.deliverables,price:p.price}))),draft.selected.amount,draft.selected.quoteRequired?1:0,draft.legalVersion,draft.merchant,draft.state,timestamp,timestamp,timestamp,timestamp,timestamp).run();
          return json({ok:true,id,state:'review_requested',merchant:'EKODIBIZ',quoteRequired:draft.selected.quoteRequired,
            paymentInitiated:false,agreementExecuted:false,
            message:'요청서 초안을 접수했습니다. 에코디비즈의 견적·약관 검토와 별도 계약 승인 이전에는 결제 및 업무가 진행되지 않습니다.'},201);
        }catch(error){console.error('ai assistance request persistence',clean(error?.message||error).slice(0,100));return json({error:'assistance_schema_unavailable'},503)}
      }
    }
    return json({error:'not_found'},404);
  }
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/commons/client')return commonsBrowserAsset(request,env,'commons.js','text/javascript; charset=utf-8');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/commons/style')return commonsBrowserAsset(request,env,'commons.css','text/css; charset=utf-8');
  if(request.method==='GET'&&url.pathname==='/api/commons/config')return json(commonsConfig(env));
  if(request.method==='GET'&&url.pathname==='/api/commons/services')return json(executionCatalogSnapshot(capabilityRegistry));
  if(request.method==='GET'&&url.pathname==='/api/commons/capabilities')return json({error:'operator_surface_moved'},410);
  if(request.method==='GET'&&url.pathname==='/api/commons/requests'){
    if(!dbReady(env))return json({requests:[]});try{return json({requests:await aggregateCommonsIdeas(env,100,publicRequestView)})}catch{return json({requests:[],schemaReady:false})}
  }
  if(request.method==='POST'&&url.pathname==='/api/commons/match'){
    const input=await body(request)||{};const job=clean(input.job);if(!job||job.length>1200)return json({error:'invalid_job'},400);
    return json({services:rankPublicExecutionServices(job,capabilityRegistry,5)});
  }
  if(url.pathname==='/api/commons/ideas'){
    const auth=await requireCommonsMember(request,env);if(auth.error)return auth.error;if(!dbReady(env))return json({error:'state_store_unavailable'},503);
    if(request.method==='GET'){
      try{const rows=await env.DB.prepare('SELECT id,fingerprint,problem,outcome,audience,current_way,source_service_id,status,matched_capability_id,development_task_id,review_decision,created_at,updated_at FROM ai_commons_ideas WHERE user_id=? ORDER BY created_at DESC LIMIT 100').bind(auth.user.id).all();return json({ideas:(rows.results||[]).map(memberIdeaView)})}catch{return json({error:'ai_commons_schema_unavailable'},503)}
    }
    if(request.method==='POST'){
      let input;try{input=normalizeAiIdeaInput(await body(request)||{})}catch(error){return json({error:error.message},400)}
      const matches=rankCommonCapabilities(input.job,capabilityRegistry,5);const status=suggestedIdeaState(matches);const matchedCapabilityId=matches[0]?.id||null;const exactFingerprint=await ideaFingerprint(input);const fingerprint=await similarIdeaFingerprint(env,input,exactFingerprint);const stamp=now();
      try{
        const mine=await env.DB.prepare('SELECT id,fingerprint,problem,outcome,audience,current_way,source_service_id,status,matched_capability_id,development_task_id,review_decision,created_at,updated_at FROM ai_commons_ideas WHERE user_id=? AND fingerprint=? LIMIT 1').bind(auth.user.id,fingerprint).first();
        if(mine){await recordCommonsSource(env,auth.user.id,fingerprint,input.sourceServiceId);const count=await env.DB.prepare('SELECT COUNT(DISTINCT user_id) n FROM ai_commons_ideas WHERE fingerprint=?').bind(fingerprint).first();return json({idea:memberIdeaView({...mine,request_count:count?.n||1}),services:rankPublicExecutionServices(input.job,capabilityRegistry,5),reusedSubmission:true});}
        const group=await env.DB.prepare('SELECT status,matched_capability_id,development_task_id,review_decision FROM ai_commons_ideas WHERE fingerprint=? ORDER BY created_at ASC LIMIT 1').bind(fingerprint).first();
        const inheritedStatus=group?.status||status;const id=crypto.randomUUID();await env.DB.prepare('INSERT INTO ai_commons_ideas (id,user_id,user_email,fingerprint,problem,outcome,audience,current_way,source_service_id,status,matched_capability_id,development_task_id,review_decision,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id,auth.user.id,auth.user.email||null,fingerprint,input.problem,input.outcome,input.audience,input.currentWay,input.sourceServiceId||'',inheritedStatus,group?.matched_capability_id||matchedCapabilityId,group?.development_task_id||null,group?.review_decision||null,stamp,stamp).run();
        await recordCommonsSource(env,auth.user.id,fingerprint,input.sourceServiceId);
        if(!group&&inheritedStatus==='submitted')await startCommonsPipeline(env,ctx,auth,input,fingerprint);
        const count=await env.DB.prepare('SELECT COUNT(DISTINCT user_id) n FROM ai_commons_ideas WHERE fingerprint=?').bind(fingerprint).first();const latest=await env.DB.prepare('SELECT * FROM ai_commons_ideas WHERE id=?').bind(id).first();return json({idea:memberIdeaView({...latest,request_count:count?.n||1}),services:rankPublicExecutionServices(input.job,capabilityRegistry,5),reusedSubmission:Boolean(group)},201);
      }catch(error){console.error('ai commons idea',clean(error?.message||error));return json({error:'ai_commons_schema_unavailable'},503)}
    }
  }
  return json({error:'not_found'},404);
}

function adminControlRedirect(){
  const target='https://ekodi.kr/admin/services/common-services?service=ai';
  const redirect=Response.redirect(target,307);
  const response=new Response(redirect.body,redirect);
  response.headers.set('cache-control','no-store');
  response.headers.set('x-content-type-options','nosniff');
  response.headers.set('x-robots-tag','noindex, nofollow, noarchive');
  response.headers.set('x-ekodi-route','ai-runtime-admin-handoff');
  return response;
}
function taskId(path,suffix=''){const match=path.match(new RegExp(`^/api/tasks/([^/]+)${suffix}$`));return match?decodeURIComponent(match[1]):''}
function nodeJobId(path){const match=path.match(/^\/api\/node\/jobs\/([^/]+)\/complete$/);return match?decodeURIComponent(match[1]):''}

export default{async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(['GET','HEAD'].includes(request.method)&&(url.pathname==='/admin'||url.pathname==='/admin/'))return adminControlRedirect();
  if(['GET','HEAD'].includes(request.method)&&(url.pathname==='/'||url.pathname==='/index.html'))return commonsPage(request,env);
  if(['GET','HEAD'].includes(request.method)){const entry=aiServiceEntry(request);if(entry)return entry;}
  if(['GET','HEAD'].includes(request.method)&&(url.pathname==='/interpreter'||url.pathname==='/interpreter/'))return interpreterPage(request,env);
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/stats')return new Response(null,{status:301,headers:{location:'stats/','cache-control':'no-store',...headers()}});
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/stats/')return statsAsset(request,env,'stats','text/html; charset=utf-8','stats');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/stats/client')return statsAsset(request,env,'stats.js','text/javascript; charset=utf-8','stats-client');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/stats/engine')return statsAsset(request,env,'stats-engine.js','text/javascript; charset=utf-8','stats-engine');
  // EKODI-AUTOMATION-APP-001: one-click GitHub App manifest page; its form alone may post to github.com.
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/automation-app')return Response.redirect(new URL('/ai/automation-app/'+url.search,request.url).toString(),301);
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/automation-app/'){const r=await statsAsset(request,env,'automation-app','text/html; charset=utf-8','automation-app');r.headers.set('content-security-policy',r.headers.get('content-security-policy').replace("form-action 'self'","form-action 'self' https://github.com"));r.headers.set('x-robots-tag','noindex, nofollow');return r;}
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/automation-app/style')return statsAsset(request,env,'automation-app.css','text/css; charset=utf-8','automation-app-style');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/automation-app/client')return statsAsset(request,env,'automation-app.js','text/javascript; charset=utf-8','automation-app-client');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/ui/account.js')return statsAsset(request,env,'account.js','text/javascript; charset=utf-8','ui-account');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/ui/account.css')return statsAsset(request,env,'account.css','text/css; charset=utf-8','ui-account-style');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/stats/stats-core.mjs')return statsAsset(request,env,'stats-core.mjs','text/javascript; charset=utf-8','stats-core');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/stats/style')return statsAsset(request,env,'stats.css','text/css; charset=utf-8','stats-style');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/interpreter/client')return interpreterBrowserAsset(request,env,'interpreter.js','text/javascript; charset=utf-8');
  if(['GET','HEAD'].includes(request.method)&&url.pathname==='/api/interpreter/style')return interpreterBrowserAsset(request,env,'interpreter.css','text/css; charset=utf-8');
  if(url.pathname==='/config.js')return json({error:'operator_surface_moved',adminUrl:config(env).adminUrl},410);
  if(request.method==='GET'&&url.pathname==='/__health')return json({ok:true,platform:'ai-control',architectureVersion:config(env).architectureVersion,surface:'runtime-and-commons',commons:true,commonsPolicy:AI_COMMONS_POLICY.version,costMode:'free-first',freeQuotaPolicy:AI_FREE_QUOTA_POLICY.policyId,paidApiAutoEscalation:false,paidDecisionGate:true});
  const siteImprovementBroker=await handleSiteImprovementResponsesBroker(request,env);if(siteImprovementBroker)return siteImprovementBroker;
  const commons=await handleCommonsApi(request,env,ctx);if(commons)return commons;
  if(request.method==='GET'&&url.pathname==='/api/status'){
    const auth=await requireAdmin(request,env,'ai:read');if(auth.error)return auth.error;
    const nodes=await onlineNodeProviders(env),metrics=await providerPerformanceMetrics(env);
    let collaboration;try{collaboration=await collaborationPolicy(env)}catch{return json({error:'collaboration_policy_invalid'},503)}
    const capabilities=await runtimeCapabilities(env,nodes,collaboration);
    const freeIds=configuredFreeProviderIds(capabilities);
    const freePool=await freePoolSnapshot(env,freeIds,{alternateZeroCostAvailable:hasAlternateZeroCostExecution(capabilities)});
    const costAlerts=await listOpenAiCostAlerts(env);
    const providers=providerStatus(env,nodes).map(item=>{
      const freeQuota=capabilities.providerQuotas?.[item.id]||null;
      const quotaBlocked=freeQuota?.remaining===0;
      return{...item,freeQuota,routingEnabled:item.automaticEligible!==false&&!quotaBlocked&&(item.id!=='openai-api'||collaboration.policy?.openai?.enabled!==false),routerMetrics:metrics[item.id]||null};
    });
    const weights=collaboration.policy?.router?.weights||AI_ROUTER_SCORE_POLICY.weights;
    return json({ok:true,platform:'ai-control',config:config(env),providers,costPolicy:collaboration.policy?.resources?.funding||null,freeQuotaPolicy:{id:AI_FREE_QUOTA_POLICY.policyId,version:AI_FREE_QUOTA_POLICY.version,paidAutoEscalation:false},freePool,costAlerts,routerScorePolicy:{version:AI_ROUTER_SCORE_POLICY.version,weights,historyWindowHours:AI_ROUTER_SCORE_POLICY.historyWindowHours,recentHealthWindowHours:AI_ROUTER_SCORE_POLICY.recentHealthWindowHours},collaboration:{revision:collaboration.revision||0,source:collaboration.source||'defaults',maxParallelCollaborators:Number(collaboration.policy?.governance?.maxParallelCollaborators)||4},stateStore:dbReady(env)?'ready':'unavailable',onlineNodeProviders:nodes,authoritySource:auth.source||'admin'});
  }
  if(url.pathname==='/api/auth/exchange')return json({error:'service_local_auth_retired',adminUrl:config(env).adminUrl},410);
  if(request.method==='POST'&&url.pathname==='/api/node/enroll')return enrollNode(request,env);
  if(url.pathname.startsWith('/api/node/')){
    const auth=await requireNode(request,env);if(auth.error)return auth.error;
    if(request.method==='POST'&&url.pathname==='/api/node/lease')return leaseNodeJob(request,env,auth.node);
    const jobId=nodeJobId(url.pathname);if(request.method==='POST'&&jobId)return completeNodeJob(request,env,auth.node,jobId);
    return json({error:'not_found'},404);
  }
  if(url.pathname.startsWith('/api/')){
    const writeAction=request.method!=='GET'&&request.method!=='HEAD';
    const auth=await requireAdmin(request,env,writeAction?'ai:operate':'ai:read');if(auth.error)return auth.error;
    if(request.method==='GET'&&url.pathname==='/api/session')return json({ok:true,user:auth.user,authoritySource:auth.source||'admin'});
    if(request.method==='GET'&&url.pathname==='/api/nodes'){try{return json({nodes:await listNodes(env)})}catch(error){return json({error:error.message},503)}}
    if(request.method==='POST'&&url.pathname==='/api/nodes/pair'){try{return json(await createPairing(env,auth.user.email),201)}catch(error){return json({error:error.message},503)}}
    if(request.method==='GET'&&url.pathname==='/api/tasks'){try{return json({tasks:await listTasks(env)})}catch(error){return json({error:error.message},503)}}
    if(request.method==='POST'&&url.pathname==='/api/tasks'){
      if(env.AI_TASK_EXECUTION_ENABLED!=='true')return json({error:'task_execution_disabled'},503);
      try{const input=normalizeTaskInput(await body(request)||{});const missionDecision=evaluateTaskMissionPolicy(input);const stamp=now();const task={...input,missionDecision,id:createTaskId(),state:missionDecision.forbidden?'blocked_policy':'queued',createdBy:auth.user.email,createdAt:stamp,updatedAt:stamp};await insertTask(env,task);return json({task},201)}catch(error){return json({error:error.message},error.message==='state_store_unavailable'?503:400)}
    }
    const runId=taskId(url.pathname,'/run');if(request.method==='POST'&&runId){const task=await getTask(env,runId);if(!task)return json({error:'task_not_found'},404);const missionDecision=evaluateTaskMissionPolicy(task);if(!missionDecision.allowModelConsultation)return json({error:'mission_policy_forbidden',reason:missionDecision.reason},409);await patchTask(env,runId,{state:'allocating',updated_at:now()});ctx.waitUntil(execute(env,runId).catch(()=>{}));return json({ok:true,taskId:runId,state:'allocating',mode:'parallel',maxParallelProviders:AI_CONTROL_POLICY.maxParallelProviders,origin:taskOrigin(task),missionDecision},202)}
    const approveId=taskId(url.pathname,'/approve');if(request.method==='POST'&&approveId){const task=await getTask(env,approveId);if(!task)return json({error:'task_not_found'},404);if(task.state!=='approval_required')return json({error:'task_not_ready_for_approval'},409);await patchTask(env,approveId,{approval_state:'approved',state:'completed',updated_at:now()});return json({ok:true,task:await getTask(env,approveId)})}
    const id=taskId(url.pathname);if(request.method==='GET'&&id){const task=await getTask(env,id);return task?json({task,runs:await runs(env,id)}):json({error:'task_not_found'},404)}
    return json({error:'not_found'},404);
  }
  return env.ASSETS.fetch(request);
},
async scheduled(controller,env,ctx){
  const cleanup=(async()=>{if(!dbReady(env))return;
    const before=new Date(Date.now()-7*24*60*60*1000).toISOString();
    await env.DB.prepare("DELETE FROM ai_control_jobs WHERE task_id IN (SELECT id FROM ai_control_tasks WHERE created_by LIKE 'commons:%' AND created_at < ?)").bind(before).run();
    await env.DB.prepare("DELETE FROM ai_control_runs WHERE task_id IN (SELECT id FROM ai_control_tasks WHERE created_by LIKE 'commons:%' AND created_at < ?)").bind(before).run();
    await env.DB.prepare("DELETE FROM ai_control_tasks WHERE created_by LIKE 'commons:%' AND created_at < ?").bind(before).run();
  })().catch(error=>console.warn('AI Commons chat cleanup deferred',clean(error?.message||error).slice(0,100)));
  if(ctx?.waitUntil)ctx.waitUntil(cleanup);else await cleanup;
  const work=runScheduledSiteImprovement(env).catch(error=>console.error('EKODI scheduled site improvement failed',clean(error?.message||error)));
  if(ctx?.waitUntil)ctx.waitUntil(work);else await work;
}};
