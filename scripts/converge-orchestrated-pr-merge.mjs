import { CONVERGE_MAX_RUNS_PER_HEAD, CONVERGE_RUN_BUDGET_MS, mayHandOff, pendingPollDelayMs, requiredChecksToHeal, workflowsToRedispatch } from './lib/converge-stuck-check.mjs';
import { isGetRequest, mintReadToken } from './lib/github-app-token.mjs';
import { TURN_MAX_HOLDER_CHECKS, holdsTurn, olderThan, orchestratorQueue, requiredState, wakeCandidates } from './lib/converge-merge-turn.mjs';
import { lanesForChangedFiles } from './lib/worker-bundle-graph.mjs';
import { requiresHumanAuthorSchemaRelease, requiresCreatorAuthorRelease, releaseSpecForHumanAuthorSchema, releaseSpecForCreatorAuthor } from './lib/human-author-release-lane.mjs';
import { unapprovedReleaseRunIds, staleParkedReleaseRunIds } from './lib/converge-unapproved-runs.mjs';
import { completePullFiles, landedSquashCommit } from './lib/list-all-pull-files.mjs';
import { listAllCheckRuns } from './lib/list-all-check-runs.mjs';
import { fileURLToPath } from 'node:url';
import { readFileSync as readConstitutionFile } from 'node:fs';
import { protectedConstitutionFiles, CONSTITUTION_APPROVAL_LABEL } from './lib/constitution-release-gate.mjs';
import { safeGitHubHttpDiagnostic } from './github-http-diagnostic.mjs';
// CONVERGE-RATE-DEFER-001 (2026-12-06): a quota refusal is not a PR defect.
import { inspectGitHubBudget } from './github-api-budget-guard.mjs';
import { decidePreflight, decideRateLimitAction, deferralNotice, RATE_ACTIONS } from './lib/converge-rate-limit.mjs';
const repo=String(process.env.GITHUB_REPOSITORY||'').trim();
const token=String(process.env.GH_TOKEN||'').trim();
// EKODI-RELEASE-WORKFLOWS-TOKEN-002 (owner approval 2026-11-22): GITHUB_TOKEN can never merge a
// change to .github/workflows (HTTP 403 "Resource not accessible by integration"). Only then is the
// exact-SHA merge retried once with the owner-issued, repo-scoped workflows token. Every other
// call — and every ordinary merge — keeps using GITHUB_TOKEN.
const workflowsToken=String(process.env.GH_WORKFLOWS_TOKEN||'').trim();
// EKODI-AUTOMATION-APP-001: polling reads use the read-only EKODI app budget when configured.
let readToken=await mintReadToken({appId:process.env.EKODI_AUTOMATION_APP_ID,privateKey:process.env.EKODI_AUTOMATION_APP_PRIVATE_KEY,repo:String(process.env.GITHUB_REPOSITORY||'')});
console.log(JSON.stringify({ok:true,action:'read-budget',source:readToken?'ekodi-automation-app':'github-token'}));
function integrationScopeRefusal(response,data){return response?.status===403&&/Resource not accessible by integration/i.test(String(data?.message||''));}
// Post-merge reconcile (RECOVERY-POST-MERGE-LANES-001): dispatched on main by the release
// provenance recovery after an immediate merge, naming the merged orchestrator branch.
const reconcileBranch=String(process.env.POST_MERGE_RECONCILE_BRANCH||'').trim();
const postMergeReconcile=Boolean(reconcileBranch)&&String(process.env.GITHUB_REF_NAME||'').trim()==='main';
const branch=postMergeReconcile?reconcileBranch:String(process.env.GITHUB_REF_NAME||'').trim();
const RECONCILE_WINDOW_MS=30*60*1000;
// Lanes the recovery's immediate-merge path already dispatched itself.
const RECOVERY_DISPATCHED_WORKFLOWS=new Set(['deploy-independent-board.yml','deploy-ekodi-shell.yml','deploy-site-core.yml','deploy-control-api.yml','deploy-cgma-apex-edge.yml','verify-admin-authenticated-production-e2e.yml']);
const headSha=String(process.env.GITHUB_SHA||'').trim();
const required=['test','EKODI AI Orchestration Gate'];
// User-authored reconciliation touch: retrigger protected PR checks after GitHub update-branch.
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function fail(m){throw new Error('[EKODI][ORCH-AUTO-MERGE] '+m)}
// CONVERGE-RATE-DEFER-001: quota refusals get their own exit, separate from a PR defect.
class ConvergeRateDeferred extends Error{
  constructor(reason,resetAt){super('[EKODI][ORCH-AUTO-MERGE] rate deferred: '+reason);this.reason=reason;this.resetAt=resetAt??null}
}
let rateWaitSpent=false;
// GET /rate_limit does not consume the core budget (measured 2026-12-06: three
// consecutive calls, remaining 14801 -> 14801). So ask before spending anything.
async function readCoreBudget(as=token){
  try{
    const r=await fetch('https://api.github.com/rate_limit',
      {headers:{authorization:`Bearer ${as}`,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'}});
    if(!r.ok)return null;
    const data=await r.json().catch(()=>null);
    const core=data?.resources?.core;
    if(!core)return null;
    return {remaining:core.remaining,used:core.used,limit:core.limit,resetAt:Number(core.reset)*1000};
  }catch{return null}
}
async function preflightBudget(){
  const core=await readCoreBudget();
  // BUDGET-SNAPSHOT-001 (2026-12-13): /rate_limit is free, so every run records both budgets.
  // Convergence runs ~100+/h, which turns its logs into a time series of who drains the shared
  // workflow-token budget (5,000/h) and the read-only EKODI app budget.
  const app=readToken?await readCoreBudget(readToken):null;
  console.log(JSON.stringify({ok:true,action:'budget-snapshot',at:new Date().toISOString(),token:core?{remaining:core.remaining,used:core.used,limit:core.limit,resetAt:core.resetAt}:null,app:app?{remaining:app.remaining,used:app.used,limit:app.limit,resetAt:app.resetAt}:null}));
  const decision=decidePreflight({remaining:core?.remaining,resetAt:core?.resetAt,nowMs:Date.now()});
  if(decision.action===RATE_ACTIONS.proceed)return;
  if(decision.action===RATE_ACTIONS.wait){
    console.log(JSON.stringify({ok:true,action:'convergence-rate-wait',reason:decision.reason,waitMs:decision.waitMs}));
    rateWaitSpent=true;
    await sleep(decision.waitMs);
    return;
  }
  throw new ConvergeRateDeferred(decision.reason,core?.resetAt);
}
// RECONCILE-VERIFIED-SKIP-001 (2026-12-01): the recovery's own lane predicates are narrower than
// this converger's (e.g. site-board-control.js reaches Site Core only here). Observed: release
// orch_recovery_bbd656e4… merged immediately, both sides assumed the other dispatched Site Core,
// and no Site Core run was ever created. A lane is skipped only when GitHub shows a run of that
// workflow for this exact merge commit; otherwise it is dispatched (lanes are concurrency-guarded).
async function laneAlreadyRunForMerge(workflow){
  if(!/^[0-9a-f]{40}$/.test(headSha))return false;
  try{
    const r=await fetch('https://api.github.com/repos/'+repo+'/actions/workflows/'+encodeURIComponent(workflow)+'/runs?head_sha='+headSha+'&per_page=5',
      {headers:{authorization:`Bearer ${token}`,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28'}});
    if(!r.ok)return false;
    const data=await r.json().catch(()=>({}));
    return Number(data?.total_count||0)>0;
  }catch{return false}
}
async function api(path,init={}){
  if(postMergeReconcile&&String(init.method||'').toUpperCase()==='POST'){
    const m=String(path).match(/^\/actions\/workflows\/([^/]+)\/dispatches$/);
    if(m&&RECOVERY_DISPATCHED_WORKFLOWS.has(m[1])){
      if(await laneAlreadyRunForMerge(m[1])){
        console.log(JSON.stringify({ok:true,action:'reconcile-skip-already-dispatched',workflow:m[1],branch}));
        return {r:{ok:true,status:204,headers:new Headers()},data:{}};
      }
      console.log(JSON.stringify({ok:true,action:'reconcile-dispatch-missing-lane',workflow:m[1],branch,headSha}));
    }
  }
  const {token:overrideToken,...rest}=init;
  init=rest;
  for(let attempt=0;;attempt++){
    const useRead=!overrideToken&&readToken&&isGetRequest(init);
    const r=await fetch('https://api.github.com/repos/'+repo+path,{...init,headers:{authorization:`Bearer ${overrideToken||(useRead?readToken:token)}`,accept:'application/vnd.github+json','x-github-api-version':'2022-11-28','content-type':'application/json',...(init.headers||{})}});
    const text=await r.text();let data={};try{data=text?JSON.parse(text):{}}catch{data={raw:text}};
    // A refused or exhausted app read falls back to GITHUB_TOKEN for the rest of this run.
    if(useRead&&!r.ok&&[401,403,404,429].includes(r.status)){console.log(JSON.stringify({ok:true,action:'read-budget-fallback',status:r.status}));readToken='';attempt--;continue}
    if(!r.ok && [401,403,429].includes(r.status)) console.error(safeGitHubHttpDiagnostic({status:r.status,headers:r.headers,data}));
    // CONVERGE-RATE-DEFER-001: a quota refusal is not this PR's defect. Wait once when the
    // response itself states when to return, and otherwise step back without spending more.
    // A permission 403 is never a quota refusal and falls straight through to the caller.
    if(!r.ok){
      const budget=inspectGitHubBudget({status:r.status,headers:r.headers,body:data,nowMs:Date.now()});
      const decision=decideRateLimitAction({budget,nowMs:Date.now(),alreadyWaited:rateWaitSpent});
      if(decision.action===RATE_ACTIONS.defer)throw new ConvergeRateDeferred(decision.reason,budget.resetAt);
      if(decision.action===RATE_ACTIONS.wait&&attempt===0){
        console.log(JSON.stringify({ok:true,action:'convergence-rate-wait',reason:decision.reason,waitMs:decision.waitMs,path}));
        rateWaitSpent=true;
        await sleep(decision.waitMs);
        continue;
      }
    }
    return {r,data};
  }
}
async function statusMap(sha){
  const {r,data}=await api('/commits/'+sha+'/status');
  if(!r.ok)fail('status lookup failed '+r.status);
  return new Map((data.statuses||[]).map(s=>[s.context,s]));
}
// Every page, not the first 100 (CHECK-RUNS-PAGINATION-001).
async function checkRunsFor(sha){
  return listAllCheckRuns(async more=>{const {r,data}=await api('/commits/'+sha+'/check-runs?per_page=100'+more);return {ok:r.ok,status:r.status,data}});
}
async function verifiedCheckRuns(sha){
  const r=await checkRunsFor(sha);
  if(!r.ok)fail('check-runs lookup failed '+r.status);
  const runs=r.runs;
  return required.every(name=>runs.some(run=>
    run.name===name &&
    run.app?.slug==='github-actions' &&
    run.status==='completed' &&
    ['success','neutral','skipped'].includes(run.conclusion)
  ));
}
// A required status that is already failure/error, with no re-run of that
// required check still queued or running on this exact head, cannot turn green
// inside this run. Stop with the reason instead of idling until the timeout.
async function requiredChecksStillRunning(sha){
  const r=await checkRunsFor(sha);
  if(!r.ok)return true;
  const runs=r.runs;
  return runs.some(run=>required.includes(run.name)&&run.app?.slug==='github-actions'&&run.status!=='completed');
}
// CONVERGE-STUCK-CHECK-001: a required check whose job never closes (seen on
// #5625) or a slow-but-healthy CI must not park a release behind the workflow
// timeout. Re-run a stuck required workflow once, and hand convergence off to
// a fresh dispatched run before this run's budget ends (bounded per head).
const CONVERGE_STARTED=Date.now();
let stuckHealDone=false;
// CONVERGE-UNAPPROVED-RUNS-001: remove the bot-triggered pull_request runs that
// GitHub parks for approval on this release head (status completed, conclusion
// action_required). They never execute, have no jobs or logs and are not release
// evidence; removing them stops the red zero-job "failure" that appears once the
// merged branch is deleted. Cancel is impossible for an already-completed run.
// Best effort: never blocks the release.
async function retireUnapprovedReleaseRuns(){
  try{
    const {r,data}=await api('/actions/runs?head_sha='+headSha+'&status=action_required&event=pull_request&per_page=100');
    if(!r.ok){console.log(JSON.stringify({ok:false,action:'unapproved-runs-lookup-failed',status:r.status}));return}
    const ids=unapprovedReleaseRunIds(data.workflow_runs,{branch,headSha});
    let removed=0;
    for(const id of ids){const d=await api('/actions/runs/'+id,{method:'DELETE'});if(d.r.status===204)removed+=1}
    console.log(JSON.stringify({ok:true,action:'unapproved-release-runs-removed',found:ids.length,removed,branch,head:headSha}));
    // Backlog from releases before this rule: bounded batch, other release branches, >=1h old.
    const old=await api('/actions/runs?status=action_required&event=pull_request&per_page=100');
    if(old.r.ok){
      const stale=staleParkedReleaseRunIds(old.data.workflow_runs,{branch,nowMs:Date.now()});
      let swept=0;
      for(const id of stale){const d=await api('/actions/runs/'+id,{method:'DELETE'});if(d.r.status===204)swept+=1}
      console.log(JSON.stringify({ok:true,action:'parked-release-backlog-swept',candidates:stale.length,removed:swept,remaining:Math.max(0,Number(old.data.total_count||0)-swept)}));
    }
  }catch(error){console.log(JSON.stringify({ok:false,action:'unapproved-runs-remove-error',reason:String(error?.message||error).slice(0,200)}))}
}
async function dispatchWorkflow(workflow){
  const d=await api('/actions/workflows/'+workflow+'/dispatches',{method:'POST',body:JSON.stringify({ref:branch})});
  if(d.r.status!==204)fail('dispatch failed for '+workflow+' '+d.r.status+' '+JSON.stringify(d.data).slice(0,300));
}
async function convergeRunsForHead(){
  const {r,data}=await api('/actions/workflows/converge-orchestrated-pr-merge.yml/runs?branch='+encodeURIComponent(branch)+'&per_page=50');
  if(!r.ok)return CONVERGE_MAX_RUNS_PER_HEAD;
  return (Array.isArray(data.workflow_runs)?data.workflow_runs:[]).filter(run=>run?.head_sha===headSha).length;
}
// CONVERGE-MERGE-TURN-001: who holds the update+merge turn ahead of this PR, if anyone.
async function mergeTurnHolder(self){
  const {r,data}=await api('/pulls?state=open&base=main&per_page=100&sort=created&direction=desc');
  // MERGE-TURN-FIX-20261212: the repo keeps >100 open PRs, so the queue must be read newest-first
  // (ascending order filled the page with years-old non-orchestrator PRs and the queue looked empty).
  if(!r.ok||!Array.isArray(data))return null; // unknown queue: never block a release on it
  const older=olderThan(orchestratorQueue(data,self.number),self).slice(0,TURN_MAX_HOLDER_CHECKS);
  for(const other of older){
    const st=await api('/commits/'+other.head.sha+'/status');
    if(!st.r.ok)continue;
    const state=requiredState(required,new Map((st.data.statuses||[]).map(s=>[s.context,s])));
    if(holdsTurn({state,updatedAt:other.updated_at,nowMs:Date.now()}))return {pr:other.number,state};
  }
  return null;
}
async function wakeNextInLine(){
  try{
    const {r,data}=await api('/pulls?state=open&base=main&per_page=100&sort=created&direction=desc');
    if(!r.ok||!Array.isArray(data))return;
    const line=wakeCandidates(orchestratorQueue(data,pr?.number),Date.now());
    if(!line.length)console.log(JSON.stringify({ok:true,action:'merge-turn-wake',woken:0,reason:'no-active-pr-in-line'}));
    for(const next of line){
      const d=await api('/actions/workflows/converge-orchestrated-pr-merge.yml/dispatches',{method:'POST',body:JSON.stringify({ref:next.head.ref})});
      console.log(JSON.stringify({ok:true,action:'merge-turn-wake',pr:next.number,status:d.r.status}));
    }
  }catch(error){console.log(JSON.stringify({ok:true,action:'merge-turn-wake-skipped',reason:String(error?.message||error).slice(0,200)}))}
}
function awaitRequiredChecks(reason,pending){
  console.log(JSON.stringify({ok:true,action:'await-required-checks',reason,pending,pr:pr?.number,branch,head:String(headSha||'').slice(0,12),resumeBy:'ci-or-gate-dispatch, continuity watchdog'}));
  process.exit(0);
}
async function handOffConvergence(reason){
  const runs=await convergeRunsForHead();
  if(!mayHandOff(runs))fail('convergence hand-off limit reached on head '+headSha.slice(0,12)+' ('+runs+' runs): '+reason);
  await dispatchWorkflow('converge-orchestrated-pr-merge.yml');
  console.log(JSON.stringify({ok:true,action:'convergence-handoff',reason,pr:pr?.number,branch,head:headSha,priorRuns:runs}));
  process.exit(0);
}
async function healStuckRequiredChecks(sha){
  if(stuckHealDone)return false;
  const r=await checkRunsFor(sha);
  if(!r.ok)return false;
  const runs=r.runs;
  const suites=new Map();
  for(const run of runs){
    if(!required.includes(run?.name)||run.status==='completed')continue;
    const id=run.check_suite?.id;
    if(!id||suites.has(id))continue;
    const w=await api('/actions/runs?check_suite_id='+id+'&per_page=1');
    suites.set(id,(Array.isArray(w.data?.workflow_runs)?w.data.workflow_runs:[])[0]||null);
  }
  const {stuck,missing,heal}=requiredChecksToHeal(required,runs,suites,Date.now(),Date.now()-CONVERGE_STARTED);
  if(!heal.length)return false;
  stuckHealDone=true;
  const workflows=workflowsToRedispatch(heal);
  for(const workflow of workflows)await dispatchWorkflow(workflow);
  console.log(JSON.stringify({ok:true,action:'stuck-required-check-redispatched',stuck,missing,workflows,pr:pr?.number,branch,head:sha}));
  return true;
}
if(!repo||!token||!branch||!headSha)fail('missing runtime input');
const match=branch.match(/^ai\/([a-z0-9][a-z0-9._-]{0,31})\/(orch_[a-z0-9][a-z0-9_-]{15,120})$/i);
if(!match){console.log('[EKODI][ORCH-AUTO-MERGE] non-orchestrator branch; noop');process.exit(0)}
const taskId=match[2];
// CONVERGE-RATE-DEFER-001: a quota refusal reported after ~250 spent calls keeps the
// exhaustion going. Ask the free endpoint first and step back having spent nothing.
function reportRateDeferral(err){
  console.log(JSON.stringify(deferralNotice({reason:err.reason,pr:globalThis.__ekodiConvergePrNumber??null,branch,headSha,resetAt:err.resetAt})));
  console.error('[EKODI][ORCH-AUTO-MERGE] '+err.reason+'; no merge attempted, PR content not implicated');
  process.exit(1);
}
process.on('uncaughtException',err=>{
  if(err instanceof ConvergeRateDeferred)return reportRateDeferral(err);
  console.error(err?.stack||String(err));process.exit(1);
});
process.on('unhandledRejection',err=>{
  if(err instanceof ConvergeRateDeferred)return reportRateDeferral(err);
  console.error(err?.stack||String(err));process.exit(1);
});
await preflightBudget();
// Re-dispatched runs for a branch whose PR is already merged/closed, or whose
// PR has moved to a newer head, have nothing to converge. They never merge, so
// they exit as a logged no-op before the receipt check instead of failing.
{
  const q=await api('/pulls?state=all&base=main&head='+encodeURIComponent(repo.split('/')[0]+':'+branch));
  const all=q.r.ok&&Array.isArray(q.data)?q.data:[];
  const open=all.find(item=>item?.state==='open');
  if(postMergeReconcile){
    const merged=all.find(item=>item?.merged_at);
    if(!merged||Date.now()-Date.parse(merged.merged_at)>RECONCILE_WINDOW_MS){
      console.log(JSON.stringify({ok:true,action:'noop-reconcile',reason:merged?'merge-too-old':'pr-not-merged',branch}));
      process.exit(0);
    }
    globalThis.__ekodiReconcilePr=merged;
  }else if(!open&&all.length){
    const last=all[0];
    console.log(JSON.stringify({ok:true,action:'noop-stale-dispatch',reason:last?.merged_at?'pr-already-merged':'pr-closed',pr:last?.number,branch,workflowSha:headSha}));
    process.exit(0);
  }
  if(open&&open.head?.sha&&open.head.sha!==headSha){
    console.log(JSON.stringify({ok:true,action:'noop-stale-dispatch',reason:'newer-pr-head',pr:open.number,branch,workflowSha:headSha,prHead:open.head.sha}));
    process.exit(0);
  }
}
const receiptUrl=new URL('https://ekodi.kr/api/orchestrator/release-receipt');
receiptUrl.searchParams.set('taskId',taskId);receiptUrl.searchParams.set('branchRef',branch);
const receipt=await fetch(receiptUrl,{headers:{accept:'application/json','user-agent':'ekodi-orchestrated-auto-merge'}}).then(async r=>({r,data:await r.json().catch(()=>({}))}));
if(!receipt.r.ok||receipt.data?.authorized!==true)fail('release receipt is not authorized');

const owner=repo.split('/')[0];
let pr=postMergeReconcile?(globalThis.__ekodiReconcilePr||null):null;
for(let i=0;i<20&&!pr;i++){
  const q=await api('/pulls?state=open&base=main&head='+encodeURIComponent(owner+':'+branch));
  if(!q.r.ok)fail('PR lookup failed '+q.r.status);
  pr=(Array.isArray(q.data)?q.data:[])[0]||null;
  if(!pr)await sleep(3000);
}
if(!pr&&postMergeReconcile)fail('merged PR not found');
if(!pr)fail('open PR not found');
globalThis.__ekodiConvergePrNumber=pr.number;
// Draft PRs remain unpublished and must not be merged or deployed.
if(pr.draft===true){console.log('[EKODI][ORCH-AUTO-MERGE] draft PR; unpublished hold, no merge');process.exit(0)}
const filesLookup=await api('/pulls/'+pr.number+'/files?per_page=100');
if(!filesLookup.r.ok)fail('PR file lookup failed '+filesLookup.r.status);
// Every changed file, not the first 100 (PR-FILES-PAGINATION-001): deploy lanes and protected paths depend on it.
let changedFiles=(await completePullFiles(filesLookup.data,async more=>{
  const page=await api('/pulls/'+pr.number+'/files?per_page=100'+more);
  if(!page.r.ok)fail('PR file lookup failed '+page.r.status);
  return page.data;
})).map(file=>String(file.filename||''));
// EMPTY-DIFF-LANDED-001 (#13815, 2026-12-29): a squash merge can land while GitHub still reports the PR
// open. The next run then sees an empty diff and would merge it without dispatching a single deploy lane.
// Take the file list from the squash commit that already landed on main, so its lanes still run.
if(!changedFiles.length){
  const recent=await api('/commits?sha=main&per_page=30&since='+encodeURIComponent(pr.created_at));
  if(!recent.r.ok)fail('empty PR diff: landed commit lookup failed '+recent.r.status);
  const landed=landedSquashCommit(recent.data,pr);
  if(landed){
    const detail=await api('/commits/'+landed.sha);
    if(!detail.r.ok)fail('empty PR diff: landed commit read failed '+detail.r.status);
    changedFiles=(detail.data?.files||[]).map(file=>String(file.filename||''));
    console.log(JSON.stringify({ok:true,action:'empty-diff-already-landed',pr:pr.number,landedSha:landed.sha,files:changedFiles.length}));
  }
}
// CONSTITUTION-RELEASE-GATE-001: protected constitution/policy changes converge only
// when release provenance recovery verified the source PR's exact-SHA `constitution`
// check and carried the owner approval label onto this orchestrator PR.
const constitutionProtectedFiles=protectedConstitutionFiles(changedFiles,JSON.parse(readConstitutionFile('governance/constitution/constitution.json','utf8').replace(/^\uFEFF/,'')).changeControl?.protectedPaths);
// GitHub token-mediated merges do not emit regular main push events.
// Dispatch CGMA's guarded edge workflow through the verified orchestrator.
const cgmaApexTouched=changedFiles.some(file=>[
  '.github/workflows/deploy-cgma-apex-edge.yml',
  'cgma-board-service-worker.js',
  'wrangler.cgma-board-internal.toml',
  'site-board-control.js',
  'scripts/converge-orchestrated-pr-merge.mjs',
].includes(file));
// The Access API owns the Google handoff allowlist. GitHub-token merges do not
// emit main push events, so its guarded Supabase deploy must be dispatched.
const accessApiTouched=changedFiles.some(file=>
  file.startsWith('supabase/functions/access-api/')||
  file.startsWith('supabase/functions/_shared/')||
  file==='.github/workflows/deploy-access-api.yml'
);
// Central Identity API (login paths → one EKODI account): same reason as the Access API above.
const identityApiTouched=changedFiles.some(file=>
  file.startsWith('supabase/functions/identity-api/')||
  file==='.github/workflows/deploy-identity-api.yml'
);
// Central Profile API (My EKODI 기본정보·로그인 기기): same reason as the Access API above.
const profileApiTouched=changedFiles.some(file=>
  file.startsWith('supabase/functions/profile-api/')||
  file==='.github/workflows/deploy-profile-api.yml'
);
// EKODI 동행 singles-api Edge Function: same reason as the Access API above.
const singlesApiTouched=changedFiles.some(file=>
  file.startsWith('supabase/functions/singles-api/')||
  file==='config/singles-api-db-contract.json'||
  file==='scripts/singles-api-db-preflight.mjs'||
  file==='.github/workflows/deploy-singles-api.yml'
);
const independentBoardTouched=changedFiles.some(file=>
  file.startsWith('services/independent-board/')||
  file==='wrangler.independent-board.toml'||
  file==='sites/seonammedi/public/app.js'||
  file==='.github/workflows/deploy-independent-board.yml'
);
// Admin isolated staging (development account, workers.dev only). Its workflow
// excludes pull_request runs, so token merges must dispatch it explicitly (#6739).
const adminStagingTouched=changedFiles.some(file=>[
  'admin-staging-worker.js','wrangler.admin.staging.toml','.github/workflows/deploy-admin-staging.yml',
  'points-admin.js','points-governance-admin.js',
].includes(file));
const myTouched=changedFiles.some(file=>
  file.startsWith('my/')||
  file==='my-worker.js'||
  file==='my-sms-bridge.js'||
  // MY-SMS-ANDROID-001: the APK is built and signed inside the Deploy My production lane.
  file.startsWith('mobile/ekodi-sms-android/')||
  file==='scripts/build-ekodi-sms-android-release.sh'||
  file==='wrangler.my.toml'||
  file==='deploy/manifests/my.worker.json'||
  file==='.github/workflows/deploy-my.yml'
);
// Release targets are selected only from the verified, merged PR file list.
const controlApiTouched=changedFiles.some(file=>
  // Guarded Control API deploy applies canonical ekodi-auth D1 migrations.
  // GitHub-token PR merges do not emit push workflows; never strand new grants.
  (file.startsWith('migrations/')&&file.endsWith('.sql')&&!file.includes('messenger'))||[
  // CGMA motor festival 2026 intake API (Control API, D1 ekodi-auth).
  'motor-festival-registration-api.js',
  // Mokpo mission policy council 2026 registrations (Control API, D1 ekodi-auth).
  'mokpo-mission-policy-council-api.js',
  'mokpo-presbytery-roster-api.js',
  // cgmurrc booth shifts API (Control API, D1 ekodi-auth).
  'cgmurrc-booth-api.js','cgmurrc-opinion-api.js',
  // STORE-ORDER-PUSH-001: 테이블 QR 주문 휴대폰 알림 API(Control API, D1 ekodi-auth).
  'store-orders-api.js',
  // 청계패스 휴대폰 알림 API(Control API, D1 ekodi-auth).
  'cgma-pass-alerts.js',
  // CGMA e-documents · sequential signing API (Control API, D1 ekodi-auth + private R2).
  'cgma-edoc-api.js','test/cgma-edoc-api.test.mjs',

  // LANG-UI-001: public language status is served by api-worker.js via
  // language-automation.js. A GITHUB_TOKEN merge does not fire main push CI,
  // so this requires the same receipt-bound Control API deployment.
  'site-publication-runtime.js',
  'cooperative-registry.js',
  'cooperative-locator.js',
  'language-automation.js',
  'config/language-registry.js',
  'config/managed-language-sites.js',
  'affiliate-control.js',
  'affiliate-marketplace.js',
  'coupang-partners-automation.js',
  'customer-entry-worker.js',
  // Customer/site access APIs (directory, grants, site admin roster) execute inside
  // customer-entry-worker; a token-mediated merge must still redeploy them.
  'customer-google-prereg.js',
  'customer-member-directory.js',
  'tenant-access-authority.js',
  'access-governance.js',
  'mission-control-entry-worker.js',
  // Notification API and Web Push implementation are bundled into Mission Control.
  // An API-only notification update must not silently ship just the static page.
  'notification-control.js',
  'notification-webpush.js',
  'operator-notify.js',
  // SEARCH-EXPOSURE-FIX-20261128: 홈페이지 후속 기한 알림은 Mission Control cron 에 묶인다.
  'homepage-followup-alert.js',
  // EKODI-EXPERT-COUNCIL-001: 전문가 회의는 Control API cron 과 관리자 API 에 묶인다.
  'expert-council-loop.js','expert-council-catalog.js',
  'homepage-sales-automation.js',
  // Search Visibility evidence D1 API is part of Control API deployment ownership.
  'search-visibility-control.js',
  // JOURNAL-EDITOR-ALERTS-20261113: 저널 편집부 알림 API(최고관리자 전용)는 Control API에 묶인다.
  'journal-editor-inbox-control.js',
  'journal-editor-inbox.js',
  // Read-only first-party Search Console reporter is imported by Search Visibility Control API.
  'google-search-console-readonly.js',
  // Church Live host authority and runtime tenant mapping execute in Control API.
  // A token-mediated merge skips main push; dispatch the guarded API on these edits.
  'realtime-control.js','realtime-meeting.js',
  'realtime-tenant-registry.js',
  'live-interpretation-control.js',
  'simulcast-relay-policy.js',
  // Control API directly imports the Orchestrator completion/OIDC boundary.
  // A trusted GitHub Actions merge does not automatically trigger main push.
  'ekodi-orchestrator-task-adapter.js',
  'github-actions-oidc.js',
  'ai-command-control.js',
  // EKODI Core AI Gateway imports this runtime: merged changes must dispatch
  // the guarded Control API Worker, not only the shared Control UI assets.
  'ai-orchestrator-runtime.js',
  // The same SeonamMedi monitor code runs in the public Site Core AND in
  // the Control API hourly scheduler. Both runtimes must be released together.
  'seonammedi-monitor.js',
  'seonammedi-relevance.js',
  // PC Agent registry and heartbeat handlers are deployed by the Control API.
  'device-control.js',
  // AI Provider API runtime ownership; release-automation changes also repair missed deployments.
  'ai-provider-control.js',
  // MarketingAI admin API (/api/marketing/admin/*, incl. content studio and the
  // Phase 6 SEO generator) is bundled into the Control API via mission-control-entry-worker.js.
  // Token merges skip push workflows: dispatch the guarded Control API for these modules.
  'marketing-admin-control.js',
  'marketing-admin-publications.js',
  'marketing-content-studio.js',
  'marketing-seo-engine.js',
  // Phase 8 (measurement · revenue attribution · Naver): performance report API, metrics collector and
  // IndexNow daily submission run inside the Control API (/api/marketing/admin/performance + 10-minute cron).
  'marketing-performance-report.js',
  'marketing-metrics-collector.js',
  'marketing-indexnow-scheduler.js',
  'channel-credential-vault.js',
  'platform-indexnow.js',
  'public-discovery-registry.js',
  'mall-weekly-picks-page.js',
  'mall-product-jsonld.js',
  'test/marketing-performance-phase8-20261024.test.mjs',
  // Telemetry reader and site classifier run inside the Control API.
  'traffic-intelligence-control.js',
  'traffic-intelligence.js',
  'scripts/converge-orchestrated-pr-merge.mjs',
  'wrangler.api.toml',
  'deploy/manifests/control-api.worker.json',
  '.github/workflows/deploy-control-api.yml',
].includes(file));
// MARKETING-PAGES-LANE-001: jadam-maru (Marketing AI source) releases are requested by
// changing this trigger file; scheduled/manual runs on main cannot pass the release gate.
const marketingPagesTouched=changedFiles.includes('.github/release-triggers/marketing-pages.txt');
const marketingGrowthTouched=changedFiles.some(file=>[
  'mall-autonomous-profit-loop.js',
  'mall-growth-dashboard.js',
  'mall-sales-intelligence.js',
  'mall-promotion-automation.js',
  'expert-council-catalog.js',
  'marketing-growth-worker.js',
  'marketing-growth-entry.js',
  // marketing-growth-worker.js imports these channel-*.js modules. They also match the
  // Marketing Publishing regex, but the Growth worker bundles its own copy: ship both lanes.
  'channel-automation-subject.js','channel-publishing-catalog.js',
  'channel-meta-reels-adapter.js',
  'channel-publish-hardening.js',
  'channel-expected-accounts.js',
  'wrangler.marketing-growth.toml',
  '.github/workflows/deploy-marketing-growth.yml',
].includes(file));
// Token merges do not wake push workflows; Marketing Publishing (channel
// automation, incl. tenant channel write roles) must be dispatched explicitly.
const marketingPublishingTouched=changedFiles.some(file=>
  file==='marketing-publishing-worker.js'||
  file==='admin-service-catalog.js'||
  /^channel-[^/]+\.js$/.test(file)||
  file.startsWith('config/common-scripture/')||
  file.startsWith('config/devotional-activities/')||
  ['devotional-activities.js','common-scripture-registry.js'].includes(file)||
  file==='migrations/0055_channel_automation_core.sql'||
  file==='migrations/0062_channel_service_bridge.sql'||
  file==='migrations/0111_channel_site_bindings.sql'||
  file==='migrations/0026_marketing_publication_queue.sql'||
  file==='migrations/0027_marketing_publication_entitlements.sql'||
  file==='wrangler.marketing-publishing.toml'||
  file==='deploy/manifests/marketing-publishing.worker.json'||
  file==='.github/workflows/deploy-marketing-publishing.yml'
);
// CF-DISCOVERY-DISPATCH-20261205: 검색·AI 크롤러 정책(robots 계약·Cloudflare ai_* 설정)이 바뀌면
// 토큰 병합 뒤에도 Cloudflare 존 정책을 같은 발급 영수증으로 반영한다(main push 가 없으므로).
const cloudflareDiscoveryTouched=changedFiles.some(file=>[
  'discovery-layer.js',
  'scripts/enforce-cloudflare-discovery-policy.mjs',
  'DISCOVERY_LAYER.md',
  'governance/security/discovery-secure-projection.md',
  '.github/workflows/cloudflare-discovery-policy.yml',
].includes(file));
// EKODI-CREDENTIAL-BROKER-20261206: 승인 프로필·발급 장치가 바뀌면 같은 영수증으로 키 발급을 실행한다.
const credentialBrokerTouched=changedFiles.some(file=>[
  'governance/security/credential-broker-profiles.json',
  'scripts/ekodi-credential-broker.mjs',
  '.github/workflows/ekodi-credential-broker.yml',
].includes(file));
const spaceTouched=changedFiles.some(file=>
  file.startsWith('space/')||
  file==='space-worker.js'||
  // Guest table-order pages are bundled into the Space Worker.
  ['store-qr-order.js','store-table-order-guest.js','bbqcg-order-portal.js'].includes(file)||
  file==='deploy/manifests/space.worker.json'||
  file==='wrangler.space.toml'||
  file==='wrangler.space.staging.toml'||
  file==='.github/workflows/deploy-space.yml'
);
// PRESENCE-LANE-001 (2026-12-14): a recovery merge made with the workflow token emits no push
// event, so the Presence guarded release (edge function + presence migrations, staging first) was
// never run for EKODI-PARTICIPATION-001 (#12404) until it was dispatched by hand. Dispatch it here.
const presenceTouched=changedFiles.some(file=>
  file.startsWith('supabase/functions/presence-attendance-api/')||
  /^supabase\/migrations\/[0-9]{14}_presence_[a-z0-9_]+\.sql$/.test(file)||
  file==='.github/workflows/deploy-presence.yml'
);
const qtinOrderTouched=changedFiles.some(file=>[
  'qtin-order-core.js',
  'ekodipay-core.js',
  'qtin-order-worker.js',
  'qtin-order-entry.js',
  'ekodipay-gateway.js',
  'migrations/0201_qtin_group_orders.sql',
  'migrations/0202_qtin_buyer_accounts.sql',
  'migrations/0203_qtin_product_intros.sql',
  'migrations/0204_qtin_order_delivery.sql',
  'migrations/0205_qtin_operator_notice_outbox.sql',
  'migrations/202611240210_qtin_order_approval.sql',
  'wrangler.qtin-order.toml',
  'wrangler.qtin-order.staging.toml',
  '.github/workflows/deploy-qtin-order.yml',
  '.github/workflows/deploy-qtin-order-staging.yml',
].includes(file));
// MALL-BOOKSTORE-BRIDGE-001: the mall build mirrors books/books.json into its 책·배움 corner.
const mallSiteTouched=changedFiles.some(file=>file.startsWith('sites/ekodi-mall/')||file==='.github/workflows/deploy-ekodi-mall.yml'||file==='books/books.json');
// Books static catalogue/detail assets are served by the dedicated Books Worker but
// are not JavaScript imports, so the bundle graph cannot discover them. GITHUB_TOKEN
// merges suppress ordinary main push workflows: explicitly own this post-merge lane.
const booksTouched=changedFiles.some(file=>
  file.startsWith('books/')||
  file==='books-worker.js'||
  file==='books-commerce.js'||
  file==='books-audiobook.js'||
  file==='books-sale-readiness.js'||
  file==='books-language-editions.js'||
  file==='books-edition-approval.js'||
  file==='books-audiobook-review.js'||
  file==='migrations/202611020300_books_audiobook_approvals.sql'||
  file==='migrations/202611011800_books_edition_approvals.sql'||
  file==='migrations/202610271400_books_direct_commerce.sql'||
  file==='wrangler.books.toml'||
  file==='deploy/manifests/books.worker.json'||
  file==='scripts/validate-books.mjs'||
  file==='.github/workflows/deploy-books.yml'
);
// PUBLISHING-HUMAN-PROD-001: Explicit server-authorized Supabase private schema
// and existing Creator AI source lanes. GITHUB_TOKEN merges suppress main push.
// TENANT-SERVICE-SCHEMA-RELEASE-001: protected promotion is separate from Site Core.
// EKODI Print intake private data must be promoted independently of static UI.
const printIntakeSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261201124000_print_order_intake.sql'||
  file==='supabase/migrations/20261201183500_print_manager_activation.sql'||
  file==='supabase/migrations/20261207011000_print_design_library.sql'||
  file==='supabase/migrations/20261207193000_print_design_library_members.sql'||
  file==='supabase/migrations/20261207223000_print_design_library_owner_delete.sql'||
  file==='supabase/migrations/20261209153000_print_private_vendor_pricing.sql'||
  file==='.github/workflows/deploy-print-intake-schema.yml'||
  file.startsWith('scripts/sql/print-intake-')||
  file.startsWith('scripts/sql/print-manager-')
);
const tenantSiteSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261102162000_tenant_site_service_catalog.sql'||
  file==='supabase/migrations/20261103004500_tenant_ai_tool_selection.sql'||
  file==='supabase/migrations/20261209200000_site_admin_registry_cgmurrc_coops.sql'||
  file==='.github/workflows/deploy-tenant-site-service-schema.yml'
);
// MNUBIZ-ALUMNI-MEMBERS-001: member roster schema is promoted through its own guarded lane.
// SITE-ADMIN-REGISTRY-002 (owner approved 2026-12-13): site admin registry writes go through their own guarded lane.
const siteAdminRegistrySchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261212233000_site_admin_registry_service_sites.sql'||
  file==='supabase/migrations/20261225030000_default_super_admins_every_site.sql'||
  file==='supabase/migrations/20261231080000_site_ai_auditor_role.sql'||
  file==='supabase/migrations/20261231140000_common_site_admin_tenants.sql'||
  file==='scripts/deploy-site-admin-registry-schema.sh'||
  file==='scripts/sql/site-admin-registry-postflight.sql'||
  file==='.github/workflows/deploy-site-admin-registry-schema.yml'
);
// MISSION-TRIP-MODULE-001 (#12047): mission trip common module schema goes through its own guarded lane.
const missionTripSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261213100000_mission_trip_module.sql'||
  file==='supabase/migrations/20261213120000_mission_trip_seed_text_repair.sql'||
  file==='supabase/migrations/20261213150000_ekodi_travel_cohosts.sql'||
  file==='supabase/migrations/20261213170000_ekodi_travel_org_codes.sql'||
  file==='supabase/migrations/20261225120000_activity_public_applicants.sql'||
  file==='supabase/migrations/20261227130000_mission_trip_guest_apply.sql'||
  file==='supabase/migrations/20261228030000_mission_trip_fukuoka_ferry_onsen.sql'||
  file==='supabase/migrations/20261230070000_mission_trip_fukuoka_dates_budget.sql'||
  file==='supabase/migrations/20261230080000_mission_trip_fukuoka_mission_only.sql'||
  file==='supabase/migrations/20261230090000_mission_trip_fukuoka_new_year_sea.sql'||
  file==='supabase/migrations/20261230100000_mission_trip_fukuoka_train_saver.sql'||
  file==='supabase/migrations/20261230110000_mission_trip_fukuoka_ferry_subsidy10.sql'||
  file==='supabase/migrations/20261230120000_mission_trip_fukuoka_dates_0117.sql'||
  file==='supabase/migrations/20270101030000_mission_trip_fukuoka_saver.sql'||
  file==='supabase/migrations/20270101050000_mission_trip_fukuoka_seven.sql'||
  // The lane's own PostgreSQL proofs: a fix to them must re-run the guarded lane (#12047).
  file==='test/mission-trip-module.test.mjs'||
  file==='test/ekodi-travel-hub.test.mjs'||
  file==='scripts/deploy-mission-trip-schema.sh'||
  file==='scripts/sql/mission-trip-postflight.sql'||
  file==='.github/workflows/deploy-mission-trip-schema.yml'
);
const platformAdminContextsSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261206010000_platform_admin_single_rule.sql'||
  file==='scripts/deploy-platform-admin-site-contexts-schema.sh'||
  file==='scripts/sql/platform-admin-site-contexts-postflight.sql'||
  file==='.github/workflows/deploy-platform-admin-site-contexts-schema.yml'
);
const churchMemberRegistrySchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261206090000_church_member_registry.sql'||
  file==='supabase/migrations/20261207010000_church_site_ai_auditor_role.sql'||
  file==='supabase/migrations/20261208150000_church_ministry_area_roles.sql'||
  file==='supabase/migrations/20261220010000_church_member_self_link.sql'||
  file==='supabase/migrations/20270103030000_church_staff_manage.sql'||
  file==='scripts/deploy-church-member-registry-schema.sh'||
  file==='scripts/sql/church-member-registry-postflight.sql'||
  file==='.github/workflows/deploy-church-member-registry-schema.yml'
);
// GONGBANG-PHASE2-001: member requests and partner applications promote through their own guarded lane.
// EKODI-BIBLE-READING-PLAN-001 stage 2: member reading progress schema promotes through its own guarded lane.
const bibleReadingSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261228010000_bible_reading_progress.sql'||
  file==='supabase/migrations/20261229090000_bible_pace_plans.sql'||
  file==='scripts/sql/bible-reading-progress-postflight.sql'||
  file==='scripts/sql/bible-pace-plans-postflight.sql'||
  file==='scripts/deploy-bible-reading-schema.sh'||
  file==='test/bible-reading-progress-schema.test.mjs'||
  file==='.github/workflows/deploy-bible-reading-schema.yml'
);
const gongbangRequestsSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261208090000_gongbang_requests.sql'||
  file==='supabase/migrations/20261208120000_gongbang_staff.sql'||
  file==='scripts/deploy-gongbang-requests-schema.sh'||
  file==='scripts/sql/gongbang-requests-postflight.sql'||
  file==='.github/workflows/deploy-gongbang-requests-schema.yml'
);
const mnubizAlumniSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261203100000_mnubiz_alumni_members.sql'||
  file==='supabase/migrations/20261203153000_mnubiz_alumni_system_member.sql'||
  file==='supabase/migrations/20261203203000_mnubiz_alumni_self_register.sql'||
  file==='scripts/deploy-mnubiz-alumni-members-schema.sh'||
  file==='.github/workflows/deploy-mnubiz-alumni-members-schema.yml'||
  file.startsWith('scripts/sql/mnubiz-alumni-members-')
);
// MY-SMS-BRIDGE-001: personal SMS bridge schema is promoted through its own guarded lane.
const mySmsBridgeSchemaTouched=changedFiles.some(file=>
  file==='supabase/migrations/20261209120000_my_sms_bridge.sql'||
  file==='scripts/deploy-my-sms-bridge-schema.sh'||
  file==='.github/workflows/deploy-my-sms-bridge-schema.yml'||
  file.startsWith('scripts/sql/my-sms-bridge-')
);
const humanAuthorSchemaTouched=requiresHumanAuthorSchemaRelease(changedFiles);
const creatorAuthorTouched=requiresCreatorAuthorRelease(changedFiles);
// Publishing static pages (ekodi.kr/publishing) are served by the Publishing Worker's assets.
const publishingSiteTouched=changedFiles.some(file=>
  file.startsWith('publishing/')||
  file==='publishing-worker.js'||
  file==='wrangler.publishing.toml'||
  file==='deploy/manifests/publishing.worker.json'||
  file==='.github/workflows/deploy-publishing.yml'
);
// SEARCH-VISIBILITY-GSC-PROVISION-20261104: the read-only Search Console reader key is
// provisioned from the protected search-registration environment after its release merges.
const searchConsoleReaderTouched=changedFiles.some(file=>[
  '.github/workflows/provision-search-console-reader.yml',
  'scripts/search-console-reader-readiness.mjs',
].includes(file));
// CAFE-RELEASE-LANE-001 (2026-12-31): 카페 사이트는 이 목록에 없어 2026-09-13 이후 병합돼도 배포되지 않았다.
const cafeSiteTouched=changedFiles.some(file=>file.startsWith('sites/ekodi-cafe/')||file==='.github/workflows/deploy-ekodi-cafe.yml');
const labHomepageTouched=changedFiles.some(file=>
  file.startsWith('sites/ekodi-lab/')||
  file==='deploy/manifests/ekodilab.pages.json'||
  file==='scripts/guarded-pages-release.mjs'||
  file==='.github/workflows/deploy-ekodi-lab-homepage.yml'
);
const aiControlTouched=changedFiles.some(file=>
  file==='ai-control-worker.js'||
  file==='common-services-admin.js'||
  file.startsWith('ai-control/')||
  file.startsWith('ai-control-')||
  file==='deploy/manifests/ai-control.worker.json'||
  file==='wrangler.ai.toml'||
  /^migrations\/013\d_ai_assistance_.*\.sql$/.test(file)||
  /^support\/assistance-[^/]+\.js$/.test(file)||
  file==='.github/workflows/deploy-ai-control.yml'||
  file==='scripts/converge-orchestrated-pr-merge.mjs'
);
// Collector-only changes need an explicit post-merge dispatch because
// GITHUB_TOKEN merges do not emit an ordinary main push workflow.
const trafficCollectorTouched=changedFiles.some(file=>[
  'traffic-intelligence.js',
  'traffic-collector-quality.js',
  'scripts/collect-traffic-intelligence.mjs',
  '.github/workflows/traffic-intelligence-analytics.yml',
  'migrations/0059_traffic_intelligence.sql',
].includes(file));
// GITHUB_TOKEN merges do not trigger main push workflows. Browser telemetry
// changes require the dedicated Shell Worker, not only the shared Site Core.
const shellRuntimeTouched=changedFiles.some(file=>
  file.startsWith('shell/')||
  ['ekodi-shell-worker.js','ekodi-shell-injector.js','ekodi-service-manifest.js',
   'wrangler.shell.toml','deploy/manifests/shell.worker.json',
   '.github/workflows/deploy-ekodi-shell.yml',
   'scripts/converge-orchestrated-pr-merge.mjs'].includes(file)
);
const sharedSiteTouched=changedFiles.some(file=>
  // Office is built into the existing Shared Site Core dist; token-mediated merges
  // do not emit normal main push events. Dispatch only its guarded release owner.
  file.startsWith('office-prototype/')||
  // /notifications/ is included in Shared Site dist. A static-only change must
  // trigger its receipt-bound release even if the Control API was already deployed.
  file.startsWith('notifications/')||
  // Mail Admin is compiled into Shared Site Core; token merges require guarded release.
  file==='mail-admin-page.js'||
  // Print Studio is compiled into Site Core. A GITHUB_TOKEN merge skips push;
  // explicitly dispatch the protected Shared Site release for source-only edits.
  file.startsWith('print-studio/')||
  // AI Ops source and its shared readable-command stylesheet ship in Site Core.
  // A token-mediated protected merge does not trigger main push workflows.
  // Dispatch only the existing receipt-bound Site Core lane for these UI assets.
  ['ai-ops-admin.js','expert-council-admin.js','expert-council-admin.css','admin-readable-command.css'].includes(file)||
  // MarketingAI admin console assets are served only by Site Core (single production owner).
  // Token merges skip push workflows, so these must dispatch Site Core explicitly (2026-10-23).
  ['marketing-ai-admin.js','marketing-ai-admin.css','marketing-ai-admin-live-ops.js','marketing-ai-admin-live-ops.css','marketing-ai-admin-posting-status.js','marketing-ai-channel-manager.js','test/marketing-admin-site-core-dispatch-20261023.test.mjs'].includes(file)||
  // Infrastructure and Billing Admin lazy assets must trigger their guarded Site Core owner.
  // GITHUB_TOKEN PR merges do not reliably trigger push-path deployment workflows.
  ['infra-cost-admin.js','infra-cost-admin.css','test/infra-cost-control.test.mjs'].includes(file)||
  // Social Hub and EKODI account inventory are lazy Admin assets owned by Site Core.
  // GITHUB_TOKEN merges skip push workflows, so release their exact protected merge.
  ['social-admin.js','social-admin.css','social-account-admin.js','social-account-admin.css','admin-service-catalog.js'].includes(file)||
  // CGMA workspace pages compiled into Site Core (/cgma/ai-education/, /cgma/motor-festival-2026/).
  ['cgma-ai-education-route.js','cgma-motor-festival-route.js','cgma-edoc-sign-route.js','cgma-edoc-admin.js','cgma-edoc-admin.css'].includes(file)||
  // ekodi.kr/factchat (admin FactChat portal) ships inside the platform router entry worker.
  file==='factchat-portal-route.js'||
  (file.startsWith('prototypes/cgma-')&&/\.(html|js)$/.test(file))||
  // cgmurrc booth member/admin pages are compiled into Site Core by scripts/build.mjs.
  (file.startsWith('prototypes/cgmurrc-')&&/\.(html|js|css|jpg|webp|pdf)$/.test(file))||
  // The EKODI public homepage is compiled into the shared Site Core. GITHUB_TOKEN
  // merges do not trigger main push workflows: dispatch its guarded release here.
  ['index.html','homepage-ambient.js','homepage-ambient.css'].includes(file)||
  // 에코디 공통본문 super-admin menu (2026-10-27) is a Site Core admin asset.
  ['common-scripture-admin.js','common-scripture-admin.css'].includes(file)||
  // The resident-council public page (/cgmurrc) is a Site Core static asset.
  file==='cgmurrc.html'||['raonsiuteo.html','raonsiuteo.css','raonsiuteo-route.js'].includes(file)||
  // Static asset response headers (CSP, caching) ship with the Site Core build.
  file==='_headers'||
  // Control is a first-party Site Core surface, never a separate public Shell release.
  ['control.html','control.css','control.js','admin-control-home.js','admin-control-home.css','admin-journal-inbox.js','journal-editor-inbox.js','mail-contact.js'].includes(file)||
  // Shared administrator menu, canonical route registry and design contracts are production Site Core assets.
  // Public Site publication controls are a Site Core admin bundle asset. This must
  // dispatch the guarded release after token-mediated protected merges (issue #6508).
  file==='admin-public-site-controls.js'||
  // Admin address aliases run at the shared Site Core edge; token-merged source
  // changes must dispatch the same guarded production release as other Admin routes.
  file==='admin-address-policy.js'||
  // Growth OS search specialist is a dynamic Site Core Admin asset.
  // Dispatch guarded Site Core even when only the lazy module changes.
  file==='search-visibility-admin.js'||
  // Search & promotion status tabs (aliases + recommended prompts) are a Site Core Admin asset.
  file==='promotion-status-admin.js'||
  // Site-by-site channel automation boards (CHANNEL-STATUS-BOARD-010) ship with Site Core Admin.
  ['site-channel-boards-admin.js','channel-status-board-ui.js','channel-center-tabs-ui.js','channel-expected-accounts.js'].includes(file)||
  // Growth OS summary and site-local automation tabs are Site Core assets.
  // A token-mediated orchestrator merge must dispatch their guarded release.
  ['growth-os-admin.js','growth-os-admin.css','tenant-automation-overview-ui.js','scripts/validate-admin-source.mjs'].includes(file)||
  ['admin-governance-policy.js','admin-menu-registry.js','admin-sidebar.js','admin-canonical-routes.js','admin-menu-layout.js','admin-menu-layout.compact.js','admin-menu-runtime.js','admin-demand-loader.js','release-control-admin.js','system-health-admin.js','admin-design-engine.js','config/design-engine.json','config/admin-role-navigation.json'].includes(file)||
  file==='workspace-admin-page.js'||
  // The Church pastor admin page is compiled into the shared Site Core route.
  file==='church-pastor-admin-page.js'||
  // The Mission 모임준비실 route is compiled into the same router/Site Core workers.
  file==='mission-prep-room.js'||
  file==='site-praise-page.js'||
  // AI Provider administrator bundle and shared provider client are owned by the Site Core.
  file==='admin-provider-control.js'||
  // The AI operations center is compiled into the same admin bundle (scripts/build.mjs).
  file==='ai-operations-center-admin.js'||
  // ADMIN-LANE-COVERAGE-001: every admin asset in deploy-site-core.yml push paths must also be here.
  // A token-mediated merge emits no push event, so a missing name leaves the change merged but undeployed.
  ['admin-shell.html','admin-shell.css','admin-authenticated-shell.js','admin-design-engine.css','admin-module-workbench.js',
   'admin-site-session.js','admin-embed-policy.js','common-services-admin.css','confirmation-admin.js','confirmation-admin.css',
   'google-admin-auth.js','google-admin-auth.css','admin-site-function-hub.js','site-admin-roster.js',
   'admin-ai-control-plane.js','admin-ai-governor.js','admin-conversation-workbench.css','admin-language-status.js',
   'admin-readable-command.js','admin-secret-generator.js'].includes(file)||
  // The admin command dock and its bootstrap ship in the Site Core admin bundle.
  ['admin-assist-dock.js','admin-assist-dock.css','admin-assist-bootstrap.js','admin-assist-bootstrap.css'].includes(file)||
  // AI membership is compiled into the shared ai-ops-admin.js bundle.
  file==='user-ai-tier-panel.js'||
  file==='common-services-admin.js'||
  // Church Live studio and tenant registry are owned by the shared Site Core.
  // Never strand the studio UI when a token-mediated merge skips push workflows.
  ['tenant-live.js','tenant-live.css','tenant-live-page.js',
   'tenant-live-admin-page.js','realtime-tenant-registry.js',
   'tenant-meet.js','tenant-meet.css','tenant-meet-page.js',
   'live-interpretation.js','live-interpretation.css'].includes(file)||
  // Admin Google handoff is bundled in Site Core; never skip its post-merge release.
  file==='admin-central-handoff.js'||
  file==='ai-provider-control.js'||
  file==='mall-social-setup.js'||
  // Mall public product Product/Offer JSON-LD is injected server-side by Site Core (site-worker.js).
  ['mall-product-jsonld.js','mall-weekly-picks-page.js'].includes(file)||
  // Phase 8: edge attribution capture (utm_content → visit/affiliate_click/order) runs in the Site Core entry
  // (platform-router-entry-worker.js); the 성과·수익 admin panel ships in marketing-ai-admin.js/css.
  ['marketing-attribution-capture.js','test/marketing-performance-phase8-20261024.test.mjs'].includes(file)||
  file.startsWith('sites/')||
  // The Seasonal Workforce proposal portal is compiled into the same guarded Site Core.
  file.startsWith('seasonal-workforce/')||
  file.startsWith('auth-site/')||
  file==='deploy/manifests/shared-site.worker.json'||
  file==='seonammedi-admin-control.js'||
  // Monitoring and publication checks are also embedded in the public Site Core.
  file==='seonammedi-monitor.js'||
  file==='seonammedi-relevance.js'||
  file==='wrangler.site.toml'||
  // Pre-candidate route registration is a production Site Core dependency.
  // Protected bot merges suppress push; dispatch the guarded release explicitly.
  file==='scripts/ensure-church-route-ownership.mjs'||
  // Invest's canonical public landing and member gate are shipped by Site Core.
  file==='invest-access-ui.js'||
  file==='platform-router-entry-worker.js'||
  // Search-engine ownership meta tags and verification files are served by the Site Core router.
  file==='search-engine-verification.js'||
  file==='canonical-surface-router.js'||
  file==='admin-sidebar.js'||
  // Native-browser postpromotion verification scripts run as part of the guarded
  // Site Core release and must be checked against the exact protected merge.
  // GITHUB_TOKEN merges cannot rely on main push workflow events.
  // Preserve the existing explicit Admin verifier release contract.
  file==='scripts/verify-admin-production-ui-e2e.mjs'||
  file==='scripts/verify-bbqcg-production-readonly.mjs'||
  file==='.github/workflows/verify-admin-production-ui-e2e.yml'||
  file==='scripts/admin-production-ui-coverage.mjs'||
  file==='scripts/ekodi-background-browser-worker.mjs'||
  // An EKODI Singles read-only browser workflow update must be verified in production.
  // GitHub-token protected merges suppress main push; explicitly send it through the
  // guarded Shared Site Core release, then the success-only workflow_run acceptance.
  file==='.github/workflows/verify-singles-native-browser.yml'||
  // Hybrid native browser admin page shares the guarded Site Core release boundary.
  file==='hybrid-execution-admin.js'||
  file==='device-control-admin.js'||
  file==='device-control-admin.css'||
  // Keep all Device Control/Remote Power/Wake static assets in a single orchestrated deploy boundary.
  ['remote-power-admin.js','remote-power-admin.css','device-wake-admin.js'].includes(file)||
  file==='ekodi-device-bootstrap.cmd'||
  file==='site-worker.js'||
  // Site Core also owns the shared independent-board runtime and its public edge contract.
  file==='site-board-control.js'||
  file==='common-board-adapter.js'||
  file==='cgma-board-service-worker.js'||
  file==='scripts/verify-admin-provider-control-production.mjs'||
  file==='scripts/build.mjs'||
  // `npm run build` post-steps rewrite dist/ (footer, page CSP, link previews): a fix there must ship.
  file==='scripts/footer-traffic-postbuild.mjs'||
  file==='scripts/link-preview-postbuild.mjs'||
  // The shared-link image table runs inside the Shared Site worker (EKODI-LINK-PREVIEW-003).
  file==='link-preview-sites.js'||
  file==='link-preview-guarantee.js'||
  file==='link-preview-card.js'||
  file==='scripts/finalize-seonammedi-release.mjs'||
  file==='scripts/verify-seonammedi-release-live.mjs'||
  // Board live verifier is an authoritative post-promotion Site Core gate.
  // A token-mediated merge of its fix must dispatch a fresh guarded release.
  file==='scripts/verify-independent-board-live.mjs'||
  file==='scripts/seonammedi-live-html-proof.mjs'||
  file==='scripts/seonammedi-cache-contract.mjs'||
  file==='test/seonammedi-cache-contract.test.mjs'||
  // Shared staging upload and recovery policy belongs to guarded Site Core.
  ['scripts/site-core-staging-10500-recovery.mjs',
   '.github/workflows/stage-shared-site-shell.yml',
   'test/site-core-staging-10500-recovery.test.mjs'].includes(file)||
  file==='.github/workflows/deploy-site-core.yml'||
  file==='scripts/converge-orchestrated-pr-merge.mjs'||
  file==='.github/workflows/converge-orchestrated-pr-merge.yml'
);
// Church public Pages is independent of Site Core and must use the guarded
// source-pinned release, with the already verified Orchestrator receipt.
// CHURCH-HOMEPAGE-TRIGGER-001: an ekodi-church (homepage source) release is requested by appending a
// line to .github/release-triggers/church-homepage.txt through an orchestrated PR.
const churchPagesTouched=changedFiles.some(file=>
  file==='.github/release-triggers/church-homepage.txt'||
  file==='.github/workflows/deploy-ekodi-church-homepage.yml'||
  file==='scripts/verify-church-homepage-production.mjs'||
  file==='test/church-homepage-release-dispatch.test.mjs'
);
// One-time, receipt-bound native agent status canary is permitted only when its
// audited command runner is introduced or updated in a merged source PR.
const nativeAgentStatusTouched=changedFiles.some(file=>file==='scripts/verify-native-agent-status.mjs');
// Single allowlisted local AI loopback diagnostic; independent from the status acceptance canary.
const nativeLocalAiVerifyTouched=changedFiles.some(file=>file==='scripts/verify-native-localai.mjs');
// USER2-only acceptance is dispatched by the verified Orchestrator after this runner lands on main.
const nativeUser2LocalAiTouched=changedFiles.some(file=>file==='scripts/verify-native-user2-localai.mjs');
// USER3 only: one-time transactional official Agent update, then fixed loopback Ollama proof.
const nativeUser3RecoveryTouched=changedFiles.some(file=>file==='scripts/recover-native-user3-localai.mjs');
const nativeUser2RecoveryTouched=changedFiles.some(file=>file==='scripts/recover-native-user2-localai.mjs');
const nativeUser2VirtualProbeTouched=changedFiles.some(file=>file==='scripts/verify-native-user2-virtual-probe.mjs');
const nativeUser2BrowserTouched=changedFiles.some(file=>file==='scripts/verify-native-user2-browser.mjs');
const nativeUser2HyperVEnableTouched=changedFiles.some(file=>file==='scripts/activate-native-user2-hyperv.mjs');
const nativeUser4VirtualProbeTouched=changedFiles.some(file=>
  file==='scripts/verify-native-user4-virtual-probe.mjs' ||
  file==='scripts/select-native-user4-execution-route.mjs');
const nativeUser4AcceptanceTouched=changedFiles.some(file=>file==='scripts/verify-native-user4-acceptance.mjs');
// Supabase Church API is an independent guarded release boundary, not a Site Core asset.
const churchApiTouched=changedFiles.some(file=>
  file.startsWith('supabase/functions/church-pastor-api/')||
  file==='.github/workflows/deploy-church-pastor-api.yml'
);
// Core/Orchestrator execution-path changes must trigger the read-only live production E2E
// because GITHUB_TOKEN merges do not emit ordinary main push workflow events.
const orchestratorLiveVerificationTouched=changedFiles.some(file=>[
  '.github/workflows/verify-ekodi-orchestrator-live-e2e.yml',
  'ekodi-command-plane.js',
  'ekodi-command-ledger.js',
  'ekodi-pulse-runtime.js',
  'ekodi-orchestrator-task-adapter.js',
  'core-ai-gateway.js',
  'ai-command-control.js',
  'scripts/converge-orchestrated-pr-merge.mjs',
].includes(file));

// Signed-in Admin continuity must run after the E2E harness or dispatch wiring changes.
const adminContinuityVerificationTouched=changedFiles.some(file=>
  file==='scripts/verify-admin-login-continuity.mjs'||
  file==='test/admin-login-continuity-contract.test.mjs'||
  // Re-run genuine signed-in production E2E when the isolated menu harness changes.
  file==='scripts/admin-authenticated-e2e-menu-worker.mjs'||
  file==='scripts/admin-authenticated-e2e-retry.mjs'||
  // Changes to the canonical Assist probe must re-run the full signed-in menu + Assist E2E.
  file==='scripts/admin-assist-canonical-e2e.mjs'||
  file==='test/admin-assist-production-dispatch-20261016.test.mjs'||
  file==='test/admin-authenticated-e2e-readiness.test.mjs'||
  // Also cover changes to the release-provenance immediate-merge dispatch path.
  file==='scripts/recover-release-provenance.mjs'||
  file==='test/recovery-admin-e2e-dispatch.test.mjs'||
  file==='.github/workflows/verify-admin-authenticated-production-e2e.yml'||
  file==='.github/workflows/admin-authenticated-e2e.yml'||
  file==='scripts/converge-orchestrated-pr-merge.mjs'
);
// WORKER-LANE-GRAPH-001 (2026-10-24): the file lists above missed shared modules
// (config/user-footer.js left 17 service Workers on the old legal footer). Every
// production Worker whose static import graph contains a changed file is also
// redeployed through its registered lane (config/worker-deploy-lanes.json).
// Computed before merging so a broken lane registry stops convergence early.
let bundleLanes;
try{bundleLanes=lanesForChangedFiles(fileURLToPath(new URL('..',import.meta.url)),changedFiles)}catch(error){fail('worker bundle lane resolution failed: '+String(error?.message||error).slice(0,300))}
const handDispatchedLanes=new Set([
  [cgmaApexTouched,'deploy-cgma-apex-edge.yml'],[spaceTouched,'deploy-space.yml'],[qtinOrderTouched,'deploy-qtin-order.yml'],[presenceTouched,'deploy-presence.yml'],
  [mallSiteTouched,'deploy-ekodi-mall.yml'],[booksTouched,'deploy-books.yml'],[publishingSiteTouched,'deploy-publishing.yml'],[labHomepageTouched,'deploy-ekodi-lab-homepage.yml'],[cafeSiteTouched,'deploy-ekodi-cafe.yml'],[controlApiTouched,'deploy-control-api.yml'],
  [marketingPublishingTouched,'deploy-marketing-publishing.yml'],[marketingGrowthTouched,'deploy-marketing-growth.yml'],[marketingPagesTouched,'deploy-marketing-pages.yml'],[myTouched,'deploy-my.yml'],
  [accessApiTouched,'deploy-access-api.yml'],[identityApiTouched,'deploy-identity-api.yml'],[profileApiTouched,'deploy-profile-api.yml'],[singlesApiTouched,'deploy-singles-api.yml'],[independentBoardTouched,'deploy-independent-board.yml'],[aiControlTouched,'deploy-ai-control.yml'],
  [shellRuntimeTouched,'deploy-ekodi-shell.yml'],[churchApiTouched,'deploy-church-pastor-api.yml'],[churchPagesTouched,'deploy-ekodi-church-homepage.yml'],
  [sharedSiteTouched,'deploy-site-core.yml'],
].filter(([touched])=>touched).map(([,workflow])=>workflow));
async function dispatchBundleGraphLanes(){
  // WORKER-LANE-MERGE-SHA-001: Some guarded workflows (Education) require
  // the exact protected merge SHA in addition to the orchestrator receipt.
  // Resolve it from the merged PR and current main; never use a PR head SHA.
  const needsMergeSha=bundleLanes.dispatches.some(lane=>Object.values(lane.inputs||{}).includes('$PROTECTED_MERGE_SHA'));
  let protectedMergeSha='';
  if(needsMergeSha){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('protected-merge-sha: PR is not merged');
    protectedMergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/i.test(protectedMergeSha))fail('protected-merge-sha: invalid merge commit');
    const mainRef=await api('/git/ref/heads/main');
    if(!mainRef.r.ok||String(mainRef.data?.object?.sha||'')!==protectedMergeSha)
      fail('protected-merge-sha: main advanced before receipt-bound dispatch; retry on current protected release');
  }
  for(const lane of bundleLanes.dispatches){
    if(handDispatchedLanes.has(lane.workflow))continue;
    const dispatch=await api('/actions/workflows/'+lane.workflow+'/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{...Object.fromEntries(Object.entries(lane.inputs||{}).map(([key,value])=>[key,value==='$PROTECTED_MERGE_SHA'?protectedMergeSha:value])),release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('bundle-graph deploy dispatch failed for '+lane.workflow+' '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    const workers=bundleLanes.affected.filter(item=>item.workflow===lane.workflow).map(item=>item.name);
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',source:'bundle-graph',workflow:lane.workflow,workers,pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  const notDispatched=bundleLanes.affected.filter(item=>!item.workflow);
  if(notDispatched.length)console.log(JSON.stringify({ok:true,action:'bundle-graph-not-dispatched',workers:notDispatched.map(({name,config,excluded,touched})=>({name,config,excluded:excluded||'no lane registered',touched})),pr:pr.number,taskId}));
}
async function dispatchPostMergeDeploys(){
  if(printIntakeSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('print-schema-release: protected merge required');
    const sha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/i.test(sha))fail('print-schema-release: missing exact protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||mainHead.data?.object?.sha!==sha)fail('print-schema-release: main advanced; reauthorize source exact SHA');
    const dispatched=await api('/actions/workflows/deploy-print-intake-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{
        release_branch_ref:branch,release_task_id:taskId,expected_main_sha:sha
      }})
    });
    if(dispatched.r.status!==204)fail('print-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-print-schema-dispatched',taskId,branch,pr:pr.number,sha}));
  }

  // Never dispatch a private-schema production migration on the unmerged source SHA.
  // Verify the official merged PR and protected main are exactly the same commit.
  // If main advances before dispatch, fail closed: the production workflow will
  // also independently check its checkout SHA and signed orchestrator receipt.
  if(tenantSiteSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)
      fail('tenant-service-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))
      fail('tenant-service-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)
      fail('tenant-service-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-tenant-site-service-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{
        release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha
      }})
    });
    if(dispatched.r.status!==204)
      fail('tenant-service-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',
      workflow:'deploy-tenant-site-service-schema.yml',pr:pr.number,mergeSha,taskId,branch,
      authority:'ekodi-orchestrator'}));
  }
  if(siteAdminRegistrySchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('site-admin-registry-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('site-admin-registry-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('site-admin-registry-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-site-admin-registry-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('site-admin-registry-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-site-admin-registry-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(missionTripSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('mission-trip-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('mission-trip-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('mission-trip-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-mission-trip-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('mission-trip-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-mission-trip-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(platformAdminContextsSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('platform-admin-contexts-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('platform-admin-contexts-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('platform-admin-contexts-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-platform-admin-site-contexts-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('platform-admin-contexts-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-platform-admin-site-contexts-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(churchMemberRegistrySchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('church-member-registry-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('church-member-registry-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('church-member-registry-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-church-member-registry-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('church-member-registry-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-church-member-registry-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(bibleReadingSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('bible-reading-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('bible-reading-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('bible-reading-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-bible-reading-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('bible-reading-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-bible-reading-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(gongbangRequestsSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('gongbang-requests-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('gongbang-requests-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('gongbang-requests-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-gongbang-requests-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('gongbang-requests-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-gongbang-requests-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(mnubizAlumniSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('mnubiz-alumni-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('mnubiz-alumni-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('mnubiz-alumni-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-mnubiz-alumni-members-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('mnubiz-alumni-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-mnubiz-alumni-members-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(mySmsBridgeSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('my-sms-bridge-schema-release: protected merge required');
    const mergeSha=String(mergedPr.data.merge_commit_sha||'');
    if(!/^[a-f0-9]{40}$/.test(mergeSha))fail('my-sms-bridge-schema-release: missing protected merge SHA');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==mergeSha)fail('my-sms-bridge-schema-release: main advanced; re-authorize new exact SHA');
    const dispatched=await api('/actions/workflows/deploy-my-sms-bridge-schema.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId,expected_main_sha:mergeSha}})
    });
    if(dispatched.r.status!==204)fail('my-sms-bridge-schema-release: protected dispatch rejected HTTP '+dispatched.r.status);
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:'deploy-my-sms-bridge-schema.yml',pr:pr.number,mergeSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(humanAuthorSchemaTouched){
    const mergedPr=await api('/pulls/'+pr.number);
    if(!mergedPr.r.ok||mergedPr.data?.merged!==true)fail('human-author-schema-release: PR is not protected-merged');
    const productionSha=String(mergedPr.data.merge_commit_sha||'');
    const mainHead=await api('/git/ref/heads/main');
    if(!mainHead.r.ok||String(mainHead.data?.object?.sha||'')!==productionSha)
      fail('human-author-schema-release: main SHA changed; release must be re-authorized');
    const spec=releaseSpecForHumanAuthorSchema({changedFiles,branch,mergeSha:productionSha});
    const dispatch=await api('/actions/workflows/'+spec.workflow+'/dispatches',{
      method:'POST',body:JSON.stringify({ref:spec.ref,inputs:spec.inputs})
    });
    if(dispatch.r.status!==204)fail('human-author-schema-release dispatch rejected '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'protected-schema-release-dispatched',workflow:spec.workflow,
      pr:pr.number,mergeSha:productionSha,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(creatorAuthorTouched){
    const spec=releaseSpecForCreatorAuthor({changedFiles,branch});
    const dispatch=await api('/actions/workflows/'+spec.workflow+'/dispatches',{
      method:'POST',body:JSON.stringify({ref:spec.ref,inputs:spec.inputs})
    });
    if(dispatch.r.status!==204)fail('Creator AI guarded deploy dispatch rejected '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'creator-author-release-dispatched',workflow:spec.workflow,
      pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(orchestratorLiveVerificationTouched){
    const response=await api('/actions/workflows/verify-ekodi-orchestrator-live-e2e.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main'})
    });
    if(!response.r.ok)fail('Orchestrator live production E2E dispatch failed '+response.r.status);
    console.log(JSON.stringify({ok:true,action:'orchestrator-live-e2e-dispatched',
      workflow:'verify-ekodi-orchestrator-live-e2e.yml',pr:pr.number,
      taskId,branch,authority:'ekodi-orchestrator'}));
  }

  if(adminContinuityVerificationTouched){
    const response=await api('/actions/workflows/verify-admin-authenticated-production-e2e.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main'})
    });
    if(!response.r.ok)fail('Authenticated Admin E2E dispatch failed '+response.r.status);
    console.log(JSON.stringify({ok:true,action:'admin-login-e2e-dispatched',
      workflow:'verify-admin-authenticated-production-e2e.yml',pr:pr.number,
      taskId,branch,authority:'ekodi-orchestrator'}));
  }

  if(nativeUser4AcceptanceTouched){
    const dispatch=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user4-acceptance',
        release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatch.r.ok)fail('Native USER4 acceptance dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,300));
    console.log(JSON.stringify({ok:true,action:'native-user4-acceptance-dispatched',
      workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,
      authority:'ekodi-orchestrator'}));
  }
  if(nativeUser4VirtualProbeTouched){
    const dispatched=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user4-virtual-probe',release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatched.r.ok)fail('USER4 native virtual probe dispatch failed '+dispatched.r.status+' '+JSON.stringify(dispatched.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'native-user4-virtual-probe-dispatched',
      workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,
      authority:'ekodi-orchestrator'}));
  }
  if(nativeUser2HyperVEnableTouched){
    const dispatched=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user2-hyperv-enable',release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatched.r.ok)fail('USER2 Hyper-V no-restart activation dispatch failed '+dispatched.r.status+' '+JSON.stringify(dispatched.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'native-user2-hyperv-enable-dispatched',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(nativeUser2BrowserTouched){
    const dispatched=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user2-browser-acceptance',release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatched.r.ok)fail('USER2 native browser acceptance dispatch failed '+dispatched.r.status+' '+JSON.stringify(dispatched.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'native-user2-browser-dispatched',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(nativeUser2VirtualProbeTouched){
    const dispatched=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user2-virtual-probe',release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatched.r.ok)fail('USER2 native virtual probe dispatch failed '+dispatched.r.status+' '+JSON.stringify(dispatched.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'native-user2-virtual-probe-dispatched',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(nativeUser2RecoveryTouched){
    const dispatch=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user2-upgrade-localai',
        release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatch.r.ok)fail('Native USER2 recovery dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,300));
    console.log(JSON.stringify({ok:true,action:'native-user2-localai-recovery-dispatched',
      workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,
      authority:'ekodi-orchestrator'}));
  }
  if(nativeUser3RecoveryTouched){
    const dispatch=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user3-upgrade-localai',
        release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatch.r.ok)fail('Native USER3 Agent recovery dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,300));
    console.log(JSON.stringify({ok:true,action:'native-user3-localai-recovery-dispatched',
      workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,
      authority:'ekodi-orchestrator'}));
  }
  if(nativeUser2LocalAiTouched){
    const dispatch=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{
        execution_mode:'user2-localai',
        release_branch_ref:branch,release_task_id:taskId
      }})
    });
    if(!dispatch.r.ok)fail('Native USER2 LocalAI acceptance dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'native-user2-localai-dispatched',
      workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,
      authority:'ekodi-orchestrator'}));
  }
  if(nativeLocalAiVerifyTouched){
    const dispatch=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{execution_mode:'localai',release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Native LocalAI loopback proof dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'native-localai-dispatched',workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(nativeAgentStatusTouched){
    const dispatch=await api('/actions/workflows/device-agent-production-verification.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{execution_mode:'status',release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Native Agent status canary dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'native-status-dispatched',workflow:'device-agent-production-verification.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(cgmaApexTouched){
    const dispatch=await api('/actions/workflows/deploy-cgma-apex-edge.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('CGMA Apex Edge deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-cgma-apex-edge.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(credentialBrokerTouched){
    const dispatch=await api('/actions/workflows/ekodi-credential-broker.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('EKODI Credential Broker dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'ekodi-credential-broker.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  // 발급 장치가 함께 바뀌면 정책 반영은 발급 장치가 새 키를 저장한 뒤 직접 이어서 실행한다(동시 실행 경합 방지, run 47666491880).
  if(cloudflareDiscoveryTouched&&!credentialBrokerTouched){
    const dispatch=await api('/actions/workflows/cloudflare-discovery-policy.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Cloudflare Discovery Policy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'cloudflare-discovery-policy.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  // Only the guarded operating-space workflow can mutate production.
  // The originating orchestrator release receipt is mandatory.
  if(spaceTouched){
    const dispatch=await api('/actions/workflows/deploy-space.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Operating Space deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-space.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }

  if(presenceTouched){
    const dispatch=await api('/actions/workflows/deploy-presence.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('EKODI Presence guarded release dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-presence.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(qtinOrderTouched){
    const dispatch=await api('/actions/workflows/deploy-qtin-order.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('QTIN Group Order deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-qtin-order.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(mallSiteTouched){
    const dispatch=await api('/actions/workflows/deploy-ekodi-mall.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Mall Pages deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-ekodi-mall.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(cafeSiteTouched){
    const dispatch=await api('/actions/workflows/deploy-ekodi-cafe.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('EKODI Cafe deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-ekodi-cafe.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(labHomepageTouched){
    const dispatch=await api('/actions/workflows/deploy-ekodi-lab-homepage.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('EKODI Lab deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-ekodi-lab-homepage.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(searchConsoleReaderTouched){
    const dispatch=await api('/actions/workflows/provision-search-console-reader.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Search Console reader provisioning dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'provision-search-console-reader.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  // GITHUB_TOKEN merges do not invoke ordinary main push workflows.
  // Explicit dispatch forwards the already verified EKODI release receipt.
  if(controlApiTouched){
    const dispatch=await api('/actions/workflows/deploy-control-api.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Control API deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-control-api.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(trafficCollectorTouched){
    const dispatch=await api('/actions/workflows/traffic-intelligence-analytics.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main'})
    });
    if(!dispatch.r.ok)fail('Traffic Intelligence collector dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,350));
    console.log(JSON.stringify({ok:true,action:'traffic-collector-dispatched',workflow:'traffic-intelligence-analytics.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(marketingPublishingTouched){
    const dispatch=await api('/actions/workflows/deploy-marketing-publishing.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Marketing Publishing deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-marketing-publishing.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(marketingPagesTouched){
    const dispatch=await api('/actions/workflows/deploy-marketing-pages.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Marketing AI Pages deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-marketing-pages.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(marketingGrowthTouched){
    const dispatch=await api('/actions/workflows/deploy-marketing-growth.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Marketing Growth deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-marketing-growth.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(adminStagingTouched){
    const dispatch=await api('/actions/workflows/deploy-admin-staging.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Admin staging deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-admin-staging.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(myTouched){
    const dispatch=await api('/actions/workflows/deploy-my.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('My EKODI deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-my.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(accessApiTouched){
    const dispatch=await api('/actions/workflows/deploy-access-api.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Access API deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-access-api.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(identityApiTouched){
    const dispatch=await api('/actions/workflows/deploy-identity-api.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Identity API deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-identity-api.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(profileApiTouched){
    const dispatch=await api('/actions/workflows/deploy-profile-api.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Profile API deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-profile-api.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(singlesApiTouched){
    const dispatch=await api('/actions/workflows/deploy-singles-api.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Singles API deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-singles-api.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(independentBoardTouched){
    const dispatch=await api('/actions/workflows/deploy-independent-board.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('independent board deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-independent-board.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(aiControlTouched){
    const dispatch=await api('/actions/workflows/deploy-ai-control.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('AI Control Plane deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-ai-control.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(shellRuntimeTouched){
    const dispatch=await api('/actions/workflows/deploy-ekodi-shell.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Shell deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-ekodi-shell.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(booksTouched){
    const dispatch=await api('/actions/workflows/deploy-books.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Books deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-books.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(publishingSiteTouched){
    const dispatch=await api('/actions/workflows/deploy-publishing.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Publishing deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-publishing.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(churchApiTouched){
    const dispatch=await api('/actions/workflows/deploy-church-pastor-api.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Church Pastor API deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-church-pastor-api.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(churchPagesTouched){
    const dispatch=await api('/actions/workflows/deploy-ekodi-church-homepage.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('Church Pages deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-ekodi-church-homepage.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  if(sharedSiteTouched){
    const dispatch=await api('/actions/workflows/deploy-site-core.yml/dispatches',{
      method:'POST',
      body:JSON.stringify({ref:'main',inputs:{sync_domains:'false',release_branch_ref:branch,release_task_id:taskId}})
    });
    if(!dispatch.r.ok)fail('shared site deploy dispatch failed '+dispatch.r.status+' '+JSON.stringify(dispatch.data).slice(0,500));
    console.log(JSON.stringify({ok:true,action:'deploy-dispatched',workflow:'deploy-site-core.yml',pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
  }
  await dispatchBundleGraphLanes();
}

// update-branch with the Actions token creates a head commit whose push does NOT
// start new workflow runs (GitHub suppresses GITHUB_TOKEN push events), so the
// PR would park with no checks. workflow_dispatch IS allowed from GITHUB_TOKEN:
// explicitly re-run the required checks and this convergence on the new head.
const RETRIGGER_WORKFLOWS=['ci.yml','ekodi-ai-orchestration-gate.yml','converge-orchestrated-pr-merge.yml'];
async function waitForNewHead(previous){
  for(let i=0;i<40;i++){
    const p=(await api('/pulls/'+pr.number)).data;
    const sha=String(p?.head?.sha||'');
    if(/^[a-f0-9]{40}$/i.test(sha)&&sha!==previous)return sha;
    await sleep(1500);
  }
  return '';
}
async function retriggerOnNewHead(previous){
  const next=await waitForNewHead(previous);
  if(!next)fail('update-branch accepted but the PR head did not advance; cannot retrigger checks');
  for(const workflow of RETRIGGER_WORKFLOWS){
    const d=await api('/actions/workflows/'+workflow+'/dispatches',{method:'POST',body:JSON.stringify({ref:branch})});
    if(d.r.status!==204)fail('retrigger dispatch failed for '+workflow+' '+d.r.status+' '+JSON.stringify(d.data).slice(0,300));
  }
  return next;
}
// GITHUB_TOKEN can never be granted the `workflows` permission, so it cannot
// write a base that changes .github/workflows. Say so once on the PR and fail
// fast instead of spinning on 405 merges until the convergence timeout.
const WORKFLOW_SYNC_MARKER='<!-- ekodi-orch-workflow-sync-required -->';
function workflowPermissionRefusal(update){
  const message=JSON.stringify(update?.data||{});
  return [403,422].includes(update?.r?.status)&&/workflow/i.test(message)&&/permission|refus|not allowed|accessible/i.test(message);
}
async function requestAuthoredSync(base){
  const comments=(await api('/issues/'+pr.number+'/comments?per_page=100')).data;
  const already=Array.isArray(comments)&&comments.some(c=>String(c?.body||'').includes(WORKFLOW_SYNC_MARKER));
  if(!already){
    await api('/issues/'+pr.number+'/comments',{method:'POST',body:JSON.stringify({body:WORKFLOW_SYNC_MARKER+'\nEKODI convergence cannot update this branch: `main` contains `.github/workflows` changes and the Actions token cannot write workflow files. An authored sync (merge `main` into `'+branch+'` and push) is required; that push restarts checks and convergence automatically. Head `'+base.slice(0,12)+'`.'})});
  }
}
if(postMergeReconcile){
  const p=(await api('/pulls/'+pr.number)).data;
  if(p?.merged!==true)fail('reconcile: PR is not merged');
  await dispatchPostMergeDeploys();
  console.log(JSON.stringify({ok:true,action:'post-merge-reconciled',pr:pr.number,branch,authority:'ekodi-orchestrator'}));
  process.exit(0);
}
for(let cycle=0;cycle<180;cycle++){
  const p=(await api('/pulls/'+pr.number)).data;
  if(p?.draft===true){console.log('[EKODI][ORCH-AUTO-MERGE] PR changed to draft; stop before merge');process.exit(0)}
  if(p?.merged===true){await dispatchPostMergeDeploys();console.log('[EKODI][ORCH-AUTO-MERGE] already merged; post-merge deploys reconciled');process.exit(0)}
  if(p?.head?.sha!==headSha){console.log(JSON.stringify({ok:true,action:'noop-stale-dispatch',reason:'head-moved-during-run',pr:pr.number,branch,workflowSha:headSha,prHead:p?.head?.sha||''}));process.exit(0)}
  if(Date.now()-CONVERGE_STARTED>CONVERGE_RUN_BUDGET_MS)await handOffConvergence('run-budget');
  const headStatuses=await statusMap(headSha);
  const failed=required.filter(k=>['failure','error'].includes(headStatuses.get(k)?.state));
  if(failed.length&&!await requiredChecksStillRunning(headSha))fail('required check failed on head '+headSha.slice(0,12)+': '+failed.join(', ')+'; fix and push to restart convergence');
  const pending=required.filter(k=>headStatuses.get(k)?.state!=='success');
  // CONVERGE-EXIT-ON-PENDING-001 (2026-12-13): measured 18:14Z — the read-only app budget had spent
  // 4,608/5,000 in 43 min, all convergence GETs (~46 per run), mostly polling checks that were still
  // running. CI and the orchestration gate already dispatch convergence when they turn green, and
  // the 30-minute continuity watchdog is the net, so a run whose checks are still running now exits.
  if(pending.length){if(await healStuckRequiredChecks(headSha))await handOffConvergence('stuck-required-check');awaitRequiredChecks('statuses-pending',pending)}
  // Commit statuses are compatibility signals. Before any protected merge
  // reconciliation, require the real GitHub Actions jobs on this exact head.
  if(!await verifiedCheckRuns(headSha)){if(await healStuckRequiredChecks(headSha))await handOffConvergence('stuck-required-check');awaitRequiredChecks('check-runs-pending',[])}
  if(constitutionProtectedFiles.length&&!(Array.isArray(p?.labels)?p.labels:[]).some(label=>label?.name===CONSTITUTION_APPROVAL_LABEL))fail('constitution owner approval required: protected files '+constitutionProtectedFiles.slice(0,8).join(', ')+' changed; the source PR needs the '+CONSTITUTION_APPROVAL_LABEL+' label and a passing constitution check before recovery carries it here');

  // CONVERGE-MERGE-TURN-001: a behind PR waits (without re-running CI) while an older
  // orchestrator PR holds the turn; that PR's merge wakes this one. Watchdog remains the net.
  if(p?.mergeable_state==='behind'){
    const holder=await mergeTurnHolder(p);
    if(holder){console.log(JSON.stringify({ok:true,action:'merge-turn-wait',pr:pr.number,holder:holder.pr,holderState:holder.state,branch}));process.exit(0)}
  }
  // First converge the real PR head with the current protected base. This avoids
  // chasing GitHub's ephemeral test-merge SHA while main is actively changing.
  const update=await api('/pulls/'+pr.number+'/update-branch',{method:'PUT',body:JSON.stringify({expected_head_sha:headSha})});
  if(update.r.status===202){
    // The old run must not act on a stale head; hand off to dispatched runs on the new head.
    const nextHead=await retriggerOnNewHead(headSha);
    console.log(JSON.stringify({ok:true,action:'branch-updated',retriggered:RETRIGGER_WORKFLOWS,nextHead,pr:pr.number,taskId,branch,authority:'ekodi-orchestrator'}));
    process.exit(0);
  }
  if(workflowPermissionRefusal(update)){
    await requestAuthoredSync(headSha);
    fail('update-branch refused: base contains workflow-file changes the Actions token cannot write; authored sync required');
  }
  if(![200,202,422].includes(update.r.status))fail('update-branch failed '+update.r.status+' '+JSON.stringify(update.data).slice(0,500));

  const fresh=(await api('/pulls/'+pr.number)).data;
  if(fresh?.head?.sha!==headSha){console.log('[EKODI][ORCH-AUTO-MERGE] head updated; next push run owns convergence');process.exit(0)}

  const mergeSha=String(fresh?.merge_commit_sha||'');
  if(!/^[a-f0-9]{40}$/i.test(mergeSha)){await sleep(1200);continue}
  for(const context of required){
    const source=headStatuses.get(context);
    const set=await api('/statuses/'+mergeSha,{method:'POST',body:JSON.stringify({state:'success',context,description:`Recovered from verified head ${headSha.slice(0,12)}`,target_url:source.target_url})});
    if(!set.r.ok)fail(`failed to publish ${context} to merge SHA: ${set.r.status}`);
  }

  await retireUnapprovedReleaseRuns();
  const mergeBody=JSON.stringify({sha:headSha,merge_method:'squash',commit_title:fresh.title});
  const merged=await api('/pulls/'+pr.number+'/merge',{method:'PUT',body:mergeBody}).then(first=>{
    if(!(integrationScopeRefusal(first.r,first.data)&&workflowsToken))return first;
    console.log(JSON.stringify({ok:true,action:'merge-retry-workflows-token',pr:pr.number,headSha}));
    return api('/pulls/'+pr.number+'/merge',{method:'PUT',token:workflowsToken,body:mergeBody});
  });
  if(merged.r.ok&&merged.data?.merged===true){
    await dispatchPostMergeDeploys();
    console.log(JSON.stringify({ok:true,action:'merged',pr:pr.number,mergeSha:merged.data.sha,taskId,branch,authority:'ekodi-orchestrator'}));
    await wakeNextInLine();
    process.exit(0);
  }
  // MERGE-5XX-RECONCILE-20261203: GitHub can answer 5xx after the merge actually landed
  // (#10822: HTTP 502, merged). Re-read the PR; when it merged at our exact head, run the
  // post-merge lanes instead of failing, or the guarded lanes are silently skipped.
  if(merged.r.status>=500){
    await sleep(3000);
    const after=(await api('/pulls/'+pr.number)).data;
    if(after?.merged===true&&String(after?.head?.sha||'')===headSha){
      console.log(JSON.stringify({ok:true,action:'merge-5xx-but-merged',status:merged.r.status,pr:pr.number,mergeSha:after.merge_commit_sha}));
      await dispatchPostMergeDeploys();
      console.log(JSON.stringify({ok:true,action:'merged',pr:pr.number,mergeSha:after.merge_commit_sha,taskId,branch,authority:'ekodi-orchestrator'}));
      await wakeNextInLine();
      process.exit(0);
    }
    await sleep(2000);continue;
  }
  if([405,409,422].includes(merged.r.status)){await sleep(1000);continue}
  fail('merge failed '+merged.r.status+' '+JSON.stringify(merged.data).slice(0,500));
}
await handOffConvergence('cycle-limit');
