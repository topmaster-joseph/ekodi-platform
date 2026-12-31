// /v1/invest/autopilot/*: owner-only autopilot policy, operating state, paper trading, emergency stop and reports.
// Live orders are never submitted from here; the Risk Engine runs on every paper order and LIVE_ACTIVE stays gated.
import { resolveWorkspacePrincipal, auditPrincipal } from './ekodi-principal.js';
import { cors, json } from './invest-automation-runtime.js';
import {
 AUTOPILOT_DEFAULT_STATE,AUTOPILOT_POLICY_FIELDS,AUTOPILOT_HARD_LIMITS,ALLOCATION_EXAMPLE,AUTOPILOT_BROKER_STATUS,DEFAULT_ACCEPTANCE,
 INVEST_DEFAULT_OWNER,investOwnerEmail,emptyAutopilotPolicy,normalizeAutopilotPolicy,missingPolicyFields,policyFingerprint,policyChangeRequiresReapproval,
 transitionAutopilotState,evaluateLiveActivation,evaluateAutopilotOrder,evaluateAutopilotSentinel,createPaperBroker,buildAutopilotReport,
 autopilotReportPeriods,periodPerformance,kstDay
} from './invest-autopilot-core.js';
import { buildChannelEnvelope, dispatchChannelEnvelope } from './messenger-channel-adapters.js';
import { stepUpStatus, verifyStepUp, revokeStepUp, stepUpSession } from './invest-step-up.js';
import { BROKER_ADAPTERS, INVEST_PERMISSION, evaluateBrokerReadiness } from './invest-market-core.js';
import { verifiedOwnerAal2 } from './invest-owner-mfa.js';
import { buildBrokerReadOnlyView, kisReadOnlyConfig } from './invest-broker-readonly-adapter.js';
import { buildTossBrokerView } from './invest-toss-broker-view.js';
import { handleOwnerStage1 } from './invest-live-stage1.js';
import { buildStrategyLab } from './invest-strategy-lab.js';
import { screenShortTermValue } from './invest-short-term-value-engine.js';
import { fetchInvestOpenDart } from './invest-opendart-readonly.js';
import { fetchOfficialDailyClose, markLedgerToOfficialClose, normalizeSymbols, officialDataKey, officialSyncDue, kstDate, OFFICIAL_DATA_SOURCE, OFFICIAL_DATA_BASIS } from './invest-official-market-data.js';
import { STAGE2_PAPER_PRESET_ID,STAGE2_PAPER_AUTOMATION,validatedStage2PaperPreset,stage2PaperPresetEligibility } from './invest-stage2-paper-preset.js';

const clean=(value,max=240)=>String(value??'').trim().slice(0,max);
const nowIso=()=>new Date().toISOString();
const tradeDay=kstDay;
const parse=(text,fallback)=>{try{const v=JSON.parse(text||'');return v??fallback}catch{return fallback}};
async function body(request){try{return await request.json()}catch{return null}}
const FILLED=['FILLED','PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED'];

/**
 * Idempotent paper-order responses must preserve the recorded risk decision.
 * Replaying a rejected attempt must never be reported as a successful order.
 */
function replayPaperOrder(request,env,row){
 const allowed=Number(row?.risk_allowed)===1&&row.status!=='RISK_BLOCKED';
 const order={idempotency_key:row.idempotency_key,status:row.status,filled_qty:row.filled_qty,avg_price:row.avg_price};
 return json(request,env,{
  ok:allowed,allowed,duplicate:true,order,
  ...(allowed?{}:{reasons:parse(row.risk_reasons_json,[])}),
  executionPerformed:false
 },allowed?200:422);
}


async function ownerContext(request,env,write){
 const ctx=await resolveWorkspacePrincipal(request,env,{write});
 if(ctx.error)return ctx;
 if(ctx.subject?.type!=='person'||String(ctx.identity?.email||'').toLowerCase()!==investOwnerEmail(env))return {error:'OWNER_ONLY',status:403};
 return ctx;
}

async function loadAccount(env,ctx){
 let row=await env.DB.prepare(`SELECT * FROM investment_autopilot_accounts WHERE subject_type=? AND subject_key=?`).bind(ctx.subject.type,ctx.subject.key).first();
 if(!row){
  const now=nowIso();
  await env.DB.prepare(`INSERT OR IGNORE INTO investment_autopilot_accounts(subject_type,subject_key,state,policy_json,created_at,updated_at) VALUES(?,?,?,?,?,?)`).bind(ctx.subject.type,ctx.subject.key,AUTOPILOT_DEFAULT_STATE,JSON.stringify(emptyAutopilotPolicy()),now,now).run();
  row=await env.DB.prepare(`SELECT * FROM investment_autopilot_accounts WHERE subject_type=? AND subject_key=?`).bind(ctx.subject.type,ctx.subject.key).first();
 }
 const policy={...emptyAutopilotPolicy(),...parse(row?.policy_json,{})};
 return {row,state:row?.state||AUTOPILOT_DEFAULT_STATE,resumeState:row?.resume_state||'',policy,ledger:parse(row?.paper_ledger_json,{}),liveApproval:parse(row?.live_approval_json,null),disclosureAckAt:row?.disclosure_ack_at||'',paperStartedAt:row?.paper_started_at||''};
}

async function saveAccount(env,ctx,fields){
 const sets=[],values=[];
 for(const [column,value] of Object.entries(fields)){sets.push(`${column}=?`);values.push(value)}
 sets.push('updated_by=?','updated_at=?');values.push(ctx.identity.email,nowIso());
 await env.DB.prepare(`UPDATE investment_autopilot_accounts SET ${sets.join(',')} WHERE subject_type=? AND subject_key=?`).bind(...values,ctx.subject.type,ctx.subject.key).run();
}

async function recordEvent(env,ctx,type,severity='info',payload={}){
 await env.DB.prepare(`INSERT INTO investment_autopilot_events(subject_type,subject_key,event_type,severity,payload_json,created_at) VALUES(?,?,?,?,?,?)`).bind(ctx.subject.type,ctx.subject.key,clean(type,80),severity,JSON.stringify(payload).slice(0,4000),nowIso()).run();
}

function ledgerView(ledger,now=Date.now()){
 const positions=Array.isArray(ledger.positions)?ledger.positions:[];
 const marketValue=positions.reduce((s,p)=>s+Number(p.qty||0)*Number(p.price||0),0);
 const cash=Number(ledger.cash||0),equity=cash+marketValue;
 const day=tradeDay(now);
 const dayStartEquity=ledger.dayKey===day?Number(ledger.dayStartEquity||equity):equity;
 return {cash,positions,marketValue,equity,startEquity:Number(ledger.startEquity||0),dayStartEquity,dayKey:day,realizedPnl:Number(ledger.realizedPnl||0),
  unrealizedPnl:positions.reduce((s,p)=>s+(Number(p.price||0)-Number(p.avgCost||0))*Number(p.qty||0),0)};
}

async function dayStats(env,ctx,day){
 const row=await env.DB.prepare(`SELECT
   COALESCE(SUM(CASE WHEN side='BUY' AND status IN ('FILLED','PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED') THEN filled_qty*avg_price+fee ELSE 0 END),0) AS buy_amount,
   COALESCE(SUM(CASE WHEN status<>'RISK_BLOCKED' THEN 1 ELSE 0 END),0) AS trades,
   COALESCE(SUM(CASE WHEN status='UNKNOWN' THEN 1 ELSE 0 END),0) AS unknown
   FROM investment_autopilot_orders WHERE subject_type=? AND subject_key=? AND trade_day=?`).bind(ctx.subject.type,ctx.subject.key,day).first();
 return {buyAmountToday:Number(row?.buy_amount||0),tradesToday:Number(row?.trades||0),unknown:Number(row?.unknown||0)};
}

async function paperValidation(env,ctx,account,now=Date.now()){
 const days=account.paperStartedAt?Math.floor((now-Date.parse(account.paperStartedAt))/86400e3):0;
 const critical=await env.DB.prepare(`SELECT COUNT(*) AS n FROM investment_autopilot_events WHERE subject_type=? AND subject_key=? AND severity='critical' AND event_type LIKE 'sentinel:%'`).bind(ctx.subject.type,ctx.subject.key).first();
 const failures=[];
 if(days<DEFAULT_ACCEPTANCE.minPaperDays)failures.push('paper_period_insufficient');
 if(Number(critical?.n||0)>0)failures.push('paper_limit_violations');
 // Strategy acceptance (walk-forward on verified history + stress) is not wired to a verified data source yet.
 failures.push('strategy_acceptance_not_recorded');
 return {passed:failures.length===0,days,failures,minPaperDays:DEFAULT_ACCEPTANCE.minPaperDays};
}

function liveGates(account,validation){
 // Owner/broker gates are false until a governed release verifies them server-side.
 return {policy:account.policy,liveApproval:account.liveApproval,paperValidation:validation,disclosureAcknowledgedAt:account.disclosureAckAt,
  accountOwnershipVerified:false,brokerAutomationTermsVerified:false,brokerOrderApiVerified:false,riskEngineHealthy:true,envLiveApproved:false};
}

async function runSentinel(env,ctx,account,now=Date.now()){
 const view=ledgerView(account.ledger,now);
 const result=evaluateAutopilotSentinel({policy:account.policy,now,equity:view.equity,dayStartEquity:view.dayStartEquity,startEquity:view.startEquity,committed:view.marketValue,brokerHealthy:true,ledgerReconciled:true,riskEngineHealthy:true});
 if(result.haltNewOrders&&account.state==='PAPER_TRADING'){
  await saveAccount(env,ctx,{state:'PAUSED',resume_state:'PAPER_TRADING'});
  await recordEvent(env,ctx,'sentinel:auto_pause','critical',{alerts:result.alerts});
  account.state='PAUSED';account.resumeState='PAPER_TRADING';
 }
 return result;
}

async function status(request,env,ctx){
 const account=await loadAccount(env,ctx),now=Date.now();
 const sentinel=await runSentinel(env,ctx,account,now);
 const validation=await paperValidation(env,ctx,account,now);
 const live=evaluateLiveActivation(liveGates(account,validation));
 const view=ledgerView(account.ledger,now);
 const orders=await env.DB.prepare(`SELECT idempotency_key,mode,symbol,side,qty,limit_price,status,filled_qty,avg_price,fee,risk_reasons_json,quote_source,created_at FROM investment_autopilot_orders WHERE subject_type=? AND subject_key=? ORDER BY id DESC LIMIT 20`).bind(ctx.subject.type,ctx.subject.key).all();
 const events=await env.DB.prepare(`SELECT event_type,severity,payload_json,created_at FROM investment_autopilot_events WHERE subject_type=? AND subject_key=? ORDER BY id DESC LIMIT 20`).bind(ctx.subject.type,ctx.subject.key).all();
 const notices=await env.DB.prepare(`SELECT kind,period_key,severity,title,body_json,delivery_status,created_at FROM investment_autopilot_notices WHERE subject_type=? AND subject_key=? ORDER BY id DESC LIMIT 10`).bind(ctx.subject.type,ctx.subject.key).all();
 const noticeRows=(notices.results||[]).map(n=>({...n,report:parse(n.body_json,{}),body_json:undefined}));
 await auditPrincipal(env,ctx.principal,'invest:autopilot-status');
 return json(request,env,{
  schema:'ekodi.invest.autopilot-status.v1',
  state:account.state,resumeState:account.resumeState,
  policy:account.policy,policyMissing:missingPolicyFields(account.policy),policyFingerprint:policyFingerprint(account.policy),
  policyFields:Object.fromEntries(Object.entries(AUTOPILOT_POLICY_FIELDS).map(([k,v])=>[k,{label:v.label,type:v.type,values:v.values||null,min:v.min??null,max:v.max??null}])),
  hardLimits:AUTOPILOT_HARD_LIMITS,allocationExample:ALLOCATION_EXAMPLE,
  paper:{...view,startedAt:account.paperStartedAt,returnPct:view.startEquity>0?view.equity/view.startEquity-1:null,validation,dataBasis:view.positions.length&&view.positions.every(p=>p?.priceSource===OFFICIAL_DATA_SOURCE)?'paper_official_daily_close':'paper_owner_supplied_quotes'},
  officialData:await officialDataStatus(env,ctx),
  sentinel,liveActivation:{eligible:live.eligible,blockers:live.blockers},disclosureAcknowledgedAt:account.disclosureAckAt,
  broker:AUTOPILOT_BROKER_STATUS,
  orders:(orders.results||[]).map(o=>({...o,risk_reasons:parse(o.risk_reasons_json,[]),risk_reasons_json:undefined})),
  events:(events.results||[]).map(e=>({...e,payload:parse(e.payload_json,{}),payload_json:undefined})),
  latestReport:noticeRows.find(n=>n.kind==='weekly')||noticeRows.find(n=>n.kind==='monthly')||null,
  alerts:noticeRows.filter(n=>n.kind==='alert').slice(0,5),
  execution:{liveOrders:false,reason:'LIVE_EXECUTION_REQUIRES_SEPARATE_GOVERNED_APPROVAL'}
 });
}


// Read-only broker balance: mock by default; real KIS inquiry only with server vault secrets,
// the operator switch and Supabase TOTP AAL2 on this exact session. Never places orders.

const INVEST_OWNER_BROKER_OPTIONS=Object.freeze(['kis','toss']);
// A choice is a UI preference only: broker credentials, account scopes and real orders remain separate.
const INVEST_OWNER_BROKER_ENVIRONMENTS=Object.freeze({kis:Object.freeze(['paper','live']),toss:Object.freeze(['live'])});
const INVEST_OWNER_BROKER_DEFAULT='kis';
async function ownerBrokerSelection(request,env,ctx){
 // This is a preference-only action. ownerContext() already enforces the configured
 // highest administrator identity for /my/invest on every request. Do not impose a
 // second, different hard-coded identity here: it breaks valid owner sessions when
 // the canonical configured owner is ADMIN_EMAIL or INVEST_OWNER_EMAIL.
 // Real-order readiness and live execution retain their separate named-owner lock.
 // Keep the selection in the existing owner-scoped immutable audit event ledger.
 const allowed=INVEST_OWNER_BROKER_OPTIONS;
 if(request.method==='GET'){
  const row=await env.DB.prepare(`SELECT payload_json FROM investment_autopilot_events
   WHERE subject_type=? AND subject_key=? AND event_type=?
   ORDER BY id DESC LIMIT 1`).bind(ctx.subject.type,ctx.subject.key,'broker:preference').first();
  const saved=parse(row?.payload_json,null)?.brokerId;
  const selected=allowed.includes(saved)?saved:INVEST_OWNER_BROKER_DEFAULT;
  return json(request,env,{
   schema:'ekodi.invest.owner-broker-selection.v1',preferredBrokerId:selected,
   defaultBrokerId:INVEST_OWNER_BROKER_DEFAULT,availableBrokers:allowed.map(id=>({
    id,name:BROKER_ADAPTERS[id].name,docsUrl:BROKER_ADAPTERS[id].docsUrl,
    environments:INVEST_OWNER_BROKER_ENVIRONMENTS[id],accountConnection:'not_connected',
    connected:false,credentialsIncluded:false,liveTradingEnabled:false,orderPermission:'blocked'
   })),connected:false,brokerAuthorizationGranted:false,liveOrdersEnabled:false,selectionOnly:true
  });
 }
 if(request.method==='PUT'){
  const input=await body(request);
  if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).length!==1||
     typeof input.brokerId!=='string'||!allowed.includes(input.brokerId))
   return json(request,env,{error:'BROKER_PREFERENCE_INVALID'},400);
  const current=await env.DB.prepare(`SELECT payload_json FROM investment_autopilot_events
   WHERE subject_type=? AND subject_key=? AND event_type=?
   ORDER BY id DESC LIMIT 1`).bind(ctx.subject.type,ctx.subject.key,'broker:preference').first();
  const saved=parse(current?.payload_json,null)?.brokerId;
  if(input.brokerId!==(allowed.includes(saved)?saved:INVEST_OWNER_BROKER_DEFAULT))
   await recordEvent(env,ctx,'broker:preference','info',{brokerId:input.brokerId});
  await auditPrincipal(env,ctx.principal,'invest:owner-broker-preference');
  return json(request,env,{
   schema:'ekodi.invest.owner-broker-selection.v1',preferredBrokerId:input.brokerId,
   connected:false,brokerAuthorizationGranted:false,liveOrdersEnabled:false,ordersPlaced:0,selectionOnly:true
  });
 }
 return json(request,env,{error:'METHOD_NOT_ALLOWED'},405);
}

// Only return redacted technical readiness to an authenticated owner. No KIS
// token creation, balance request, account number or credential is ever returned.
async function ownerBrokerPreflight(request,env,ctx){
 const brokerId=clean(new URL(request.url).searchParams.get('broker')||'kis',30);
 if(!Object.hasOwn(BROKER_ADAPTERS,brokerId))return json(request,env,{error:'BROKER_NOT_REGISTERED'},400);
 const kis=brokerId==='kis',cfg=kis?kisReadOnlyConfig(env):{enabled:false,reason:'BROKER_READONLY_ADAPTER_NOT_RELEASED'};
 const aal2=verifiedOwnerAal2(request,ctx.identity.id);
 const serverMode=kis?String(env.INVEST_BROKER_READONLY_KIS||'').trim():'';
 const operatorEnabled=kis&&['paper','live'].includes(serverMode);
 const vaultPresent=kis&&Boolean(String(env.KIS_APP_KEY||'').trim()&&String(env.KIS_APP_SECRET||'').trim()&&String(env.KIS_ACCOUNT_NO||'').trim());
 const accountFormatValid=kis&&/^[0-9]{8}-?[0-9]{2}$/.test(String(env.KIS_ACCOUNT_NO||'').replace(/\s+/g,''));
 const checks=[
  {id:'adapter',label:'증권사 조회 전용 지원',passed:kis},
  {id:'operatorSwitch',label:'서버 조회 전용 설정',passed:operatorEnabled},
  {id:'vault',label:'서버 전용 API 인증정보',passed:vaultPresent},
  {id:'accountFormat',label:'서버 계좌 참조 형식',passed:accountFormatValid},
  {id:'aal2',label:'OTP 2차 인증(AAL2)',passed:aal2}
 ];
 const technicalReady=cfg.enabled===true&&aal2===true;
 await auditPrincipal(env,ctx.principal,'invest:owner-broker-preflight:'+brokerId);
 return json(request,env,{
  schema:'ekodi.invest.owner-broker-preflight.v1',brokerId,brokerName:BROKER_ADAPTERS[brokerId].name,
  environment:operatorEnabled?serverMode:null,checks,technicalReady,
  configurationBlocker:cfg.enabled?null:cfg.reason,
  accountOwnershipVerified:false,officialReadScopeVerified:false,
  readOnlyConnectionVerified:false,connected:false,
  sourceAuthenticated:false,providerRequestPerformed:false,executionPerformed:false,
  credentialValuesIncluded:false,accountNumberIncluded:false,liveOrdersEnabled:false,
  nextStep:technicalReady?'verify_owner_consent_and_use_separate_readonly_inquiry':'complete_missing_readonly_prerequisites',
  notice:'이 점검은 증권사 API에 접속하지 않습니다. 기술적 준비와 실제 계좌 연결·소유권 검증은 별개입니다. 실거래 주문은 계속 차단됩니다.'
 });
}

async function ownerBrokerSnapshot(request,env,ctx){
 const brokerId=clean(new URL(request.url).searchParams.get('broker')||'kis',30);
 if(!Object.hasOwn(BROKER_ADAPTERS,brokerId))return json(request,env,{error:'BROKER_NOT_REGISTERED'},400);
 const strongMfaVerified=verifiedOwnerAal2(request,ctx.identity.id);
 if(brokerId==='toss'){
  // INVEST-TOSS-RELAY-007: Toss is read from the PC-relay snapshot in D1, never called from here.
  const toss=await buildTossBrokerView({db:env.DB,strongMfaVerified});
  await auditPrincipal(env,ctx.principal,'invest:owner-broker-readonly:'+toss.dataMode+':'+toss.connection);
  return json(request,env,toss);
 }
 const result=await buildBrokerReadOnlyView({brokerId,env,db:env.DB,strongMfaVerified,subjectKey:ctx.subject.type+':'+ctx.subject.key});
 await auditPrincipal(env,ctx.principal,'invest:owner-broker-readonly:'+result.dataMode+':'+result.connection);
 return json(request,env,{...result,brokerName:BROKER_ADAPTERS[brokerId].name});
}

// Research only: synthetic-data strategy comparison. It never records strategy acceptance for
// live gates (that requires verified market history) and never places or proposes orders.
// POST is a read-only analysis, never a broker or D1 mutation.
// Caller-supplied provider labels are NOT a verified provider attestation.
async function ownerShortTermValueResearch(request,env,ctx){
  if(request.method==='GET')return json(request,env,{
    schema:'ekodi.invest.short-term-value-readiness.v1',
    mode:'research_only',dataReady:false,
    requirements:{kisReadOnlyConfigured:['paper','live'].includes(String(env.INVEST_BROKER_READONLY_KIS||'')),
      kisVaultConfigured:Boolean(env.KIS_APP_KEY&&env.KIS_APP_SECRET&&env.KIS_ACCOUNT_NO),
      opendartServerKeyConfigured:Boolean(env.OPENDART_API_KEY),
      independentProviderEvidenceRequired:true,
      officialKisFinancialAnalysisApiRetirement:'2026-11-11T16:00:00+09:00'},
    dataSources:['KIS official quotes (after owner connection)','OpenDART financial disclosures (separate key)'],
    liveOrderGate:'LIVE_EXECUTION_LOCKED',
    nextStep:'connect_official_data_then_validate_provenance',
    ordersPlaced:false,autoOrderSubmission:false,liveOrdersEnabled:false
  });
  if(request.method!=='POST')return json(request,env,{error:'METHOD_NOT_ALLOWED'},405);
  // High-value personal research requires the same strong owner AAL2 proof as broker inquiry.
  if(!verifiedOwnerAal2(request,ctx.identity.id))
    return json(request,env,{error:'STRONG_MFA_AAL2_REQUIRED',ordersPlaced:false},403);
  if(!String(request.headers.get('content-type')||'').toLowerCase().includes('application/json'))
    return json(request,env,{error:'JSON_REQUIRED'},415);
  const raw=await request.text();
  if(raw.length>128000)return json(request,env,{error:'INPUT_TOO_LARGE'},413);
  let input;
  try{input=JSON.parse(raw)}catch{return json(request,env,{error:'INVALID_JSON'},400)}
  if(!input||!Array.isArray(input.candidates))return json(request,env,{error:'CANDIDATES_REQUIRED'},400);
  const result=screenShortTermValue(input);
  await auditPrincipal(env,ctx.principal,'invest:short-term-value-research');
  return json(request,env,result,result.error?422:200);
}

// Official filing lookups require the strongest owner identity factor.
// Even when the key is present, unauthenticated callers trigger zero provider calls.
async function ownerOpenDartResearch(request,env,ctx){
  if(request.method!=='GET')return json(request,env,{error:'METHOD_NOT_ALLOWED'},405);
  if(!verifiedOwnerAal2(request,ctx.identity.id))
    return json(request,env,{error:'STRONG_MFA_AAL2_REQUIRED',ordersPlaced:false},403);
  const url=new URL(request.url);
  const kind=url.pathname.endsWith('/company')?'company':'financials';
  const result=await fetchInvestOpenDart(env,{
    kind,corpCode:url.searchParams.get('corp_code'),
    year:url.searchParams.get('year'),report:url.searchParams.get('report')||'11011',
    fs:url.searchParams.get('fs')||'CFS'
  });
  await auditPrincipal(env,ctx.principal,'invest:opendart-official:'+kind+':'+(result.httpStatus===200?'success':'blocked'));
  return json(request,env,result.body,result.httpStatus);
}

async function ownerStrategyLab(request,env,ctx){
 const account=await loadAccount(env,ctx);
 const validation=await paperValidation(env,ctx,account);
 const lab=buildStrategyLab({policy:account.policy,paperDays:validation.days,paperLimitViolations:validation.failures.includes('paper_limit_violations')?1:0});
 await auditPrincipal(env,ctx.principal,'invest:owner-strategy-lab');
 return json(request,env,{...lab,liveGateEffect:'none'});
}

async function ownerLiveReadiness(request,env,ctx){
 const brokerId=clean(new URL(request.url).searchParams.get('broker')||'kis',30);
 if(!Object.hasOwn(BROKER_ADAPTERS,brokerId))return json(request,env,{error:'BROKER_NOT_REGISTERED'},400);
 const account=await loadAccount(env,ctx);
 const validation=await paperValidation(env,ctx,account);
 // Only independently verified server evidence may change these flags. A UI selection is not broker authorization.
 const broker=evaluateBrokerReadiness({
  brokerId,permission:INVEST_PERMISSION.READ_ONLY,connectionStatus:'disconnected',
  accountReferencePresent:false,authorizationEvidencePresent:false,
  marketDataReady:false,marketDataFresh:false,
  riskPolicyReady:missingPolicyFields(account.policy).length===0,
  killSwitchReady:true,auditReady:true,managedInvestmentServiceEnabled:false,
  globalLiveTradingEnabled:false,brokerLiveTradingEnabled:false
 });
 const activation=evaluateLiveActivation(liveGates(account,validation));
 // The preceding ownerContext has already validated this exact bearer with Supabase Auth.
 const strongMfaVerified=verifiedOwnerAal2(request,ctx.identity.id);
 await auditPrincipal(env,ctx.principal,'invest:owner-live-readiness');
 return json(request,env,{
  schema:'ekodi.invest.owner-live-readiness.v1',scope:'owner_self_funds_only',
  workspaceVisible:true,ownerVerified:true,secondFactorVerified:true,
  strongMfa:{requiredForLive:true,provider:'supabase-totp',verified:strongMfaVerified,level:strongMfaVerified?'aal2':'not_aal2'},
  liveExecutionEnabled:false,liveOrdersAccepted:false,
  state:account.state,
  broker:{id:broker.brokerId,name:broker.brokerName,permission:broker.permission,
   docsUrl:BROKER_ADAPTERS[brokerId].docsUrl,
   connectionStatus:'disconnected',readOnlyConnectionVerified:false,
   limitedLivePrerequisitesReady:broker.limitedLivePrerequisitesReady,
   liveEligible:broker.liveEligible,blockers:broker.liveBlockers,
   checks:broker.checks,credentialsIncluded:false},
  // Knowledge-based step-up alone never qualifies for live execution. This is a readiness view only.
  activation:{eligible:strongMfaVerified&&activation.eligible,blockers:strongMfaVerified?activation.blockers:[...new Set([...activation.blockers,'strongMfaAal2'])]},
  requirements:['Supabase OTP 2차 인증 AAL2 완료','본인 명의 증권사 계정과 공식 API 권한','검증된 최신 시세·주문 조회 및 장부 대사',
   '투자금·1회 주문·손실 한도 설정','최소 60일 모의투자와 검증된 전략 평가',
   '비용·위험 고지와 별도 명시적 실거래 승인','별도 승인된 플랫폼·증권사 실거래 잠금 해제'],
  message:'최고관리자 전용 실거래 준비 화면입니다. 실제 주문 전송은 필수 증빙과 별도 보호 배포가 완료될 때까지 차단됩니다.'
 });
}


async function ownerStage2PaperPreset(request,env,ctx){
 // This endpoint only provides and applies a paper-risk configuration. It NEVER starts
 // a strategy, places a paper order or turns on the hard-locked live broker endpoint.
 if(String(ctx.identity.email||'').trim().toLowerCase()!==INVEST_DEFAULT_OWNER)
  return json(request,env,{error:'LIVE_OWNER_ONLY'},403);
 const account=await loadAccount(env,ctx);
 const eligibility=stage2PaperPresetEligibility(account);
 if(request.method==='GET'){
  await auditPrincipal(env,ctx.principal,'invest:stage2-paper-preset-read');
  return json(request,env,{
   schema:'ekodi.invest.stage2-paper-preset.v1',
   id:STAGE2_PAPER_PRESET_ID,
   preset:validatedStage2PaperPreset(),
   automation:STAGE2_PAPER_AUTOMATION,
   eligibility,
   currentPolicyPreserved:true,
   applicationRequiresOwnerAction:true,
   liveOrdersEnabled:false
  });
 }
 if(request.method!=='POST')return json(request,env,{error:'METHOD_NOT_ALLOWED'},405);
 const input=await body(request);
 if(!input||Array.isArray(input)||typeof input!=='object'||Object.keys(input).length!==1||
    input.confirm!=='APPLY_STAGE2_PAPER_ONLY')
  return json(request,env,{error:'EXPLICIT_PAPER_PRESET_CONFIRMATION_REQUIRED'},400);
 if(!eligibility.eligible)return json(request,env,{error:eligibility.reason,presetApplied:false},409);
 // Fail closed on racing policy changes: only write if exactly the previously read
 // empty policy remains, and if no live approval or paper operation has started.
 const policy=validatedStage2PaperPreset();
 const updated=await env.DB.prepare(`UPDATE investment_autopilot_accounts
  SET policy_json=?,policy_fingerprint=?,updated_by=?,updated_at=?
  WHERE subject_type=? AND subject_key=? AND state='RESEARCH_ONLY'
   AND live_approval_json IS NULL AND policy_json=?`)
  .bind(JSON.stringify(policy),policyFingerprint(policy),ctx.identity.email,nowIso(),
   ctx.subject.type,ctx.subject.key,String(account.row?.policy_json||'{}')).run();
 if(Number(updated?.meta?.changes||0)!==1)return json(request,env,{error:'POLICY_CHANGED_CONCURRENTLY',presetApplied:false},409);
 await recordEvent(env,ctx,'stage2:paper-preset','info',{id:STAGE2_PAPER_PRESET_ID,fingerprint:policyFingerprint(policy),liveOrdersEnabled:false});
 await auditPrincipal(env,ctx.principal,'invest:stage2-paper-preset-applied');
 return json(request,env,{
  schema:'ekodi.invest.stage2-paper-preset.v1',
  id:STAGE2_PAPER_PRESET_ID,applied:true,state:'RESEARCH_ONLY',
  policy,policyFingerprint:policyFingerprint(policy),
  execution:'paper_only',paperTradingStarted:false,liveOrdersEnabled:false
 });
}

async function updatePolicy(request,env,ctx){
 const data=await body(request);if(!data||typeof data.policy!=='object')return json(request,env,{error:'INVALID_JSON'},400);
 const {policy,errors,valid}=normalizeAutopilotPolicy({...data.policy,paidAlertCostApproved:false});
 if(!valid)return json(request,env,{error:'POLICY_INVALID',errors},400);
 const account=await loadAccount(env,ctx);
 const fields={policy_json:JSON.stringify(policy),policy_fingerprint:policyFingerprint(policy)};
 const reapproval=policyChangeRequiresReapproval(account.policy,policy);
 let state=account.state;
 if(reapproval.required&&(account.liveApproval||['LIVE_PENDING_APPROVAL','LIVE_ACTIVE'].includes(state))){
  fields.live_approval_json=null;
  if(state==='LIVE_ACTIVE'){state='PAUSED';fields.state='PAUSED';fields.resume_state='LIVE_PENDING_APPROVAL'}
 }
 if(state==='PAPER_TRADING'&&missingPolicyFields(policy).length){state='PAUSED';fields.state='PAUSED';fields.resume_state='PAPER_TRADING'}
 await saveAccount(env,ctx,fields);
 await recordEvent(env,ctx,'policy:update','info',{fingerprint:fields.policy_fingerprint,reapproval:reapproval.reasons,missing:missingPolicyFields(policy)});
 await auditPrincipal(env,ctx.principal,'invest:autopilot-policy-update');
 return json(request,env,{ok:true,state,policy,policyMissing:missingPolicyFields(policy),reapprovalRequired:reapproval.required,reapprovalReasons:reapproval.reasons});
}

async function changeState(request,env,ctx){
 const data=await body(request)||{};
 const target=clean(data.target,40);
 if(target==='EMERGENCY_STOPPED')return emergencyStop(request,env,ctx);
 const account=await loadAccount(env,ctx),now=Date.now();
 if(account.state==='EMERGENCY_STOPPED'&&data.confirm!=='RESUME_AFTER_REVIEW')return json(request,env,{error:'RESUME_CONFIRMATION_REQUIRED'},409);
 const validation=await paperValidation(env,ctx,account,now);
 const day=await dayStats(env,ctx,tradeDay(now));
 const gates={...liveGates(account,validation),reconciled:day.unknown===0};
 const result=transitionAutopilotState(account.state,target,gates);
 if(!result.ok){
  await recordEvent(env,ctx,'state:blocked','warning',{from:account.state,target,reason:result.reason,missing:result.missing||[]});
  return json(request,env,{ok:false,state:account.state,reason:result.reason,missing:result.missing||[]},409);
 }
 const fields={state:result.state,resume_state:result.state==='PAUSED'?account.state:''};
 if(result.state==='PAPER_TRADING'&&!account.paperStartedAt){
  const budget=Number(account.policy.totalBudget);
  fields.paper_ledger_json=JSON.stringify({cash:budget,positions:[],startEquity:budget,dayStartEquity:budget,dayKey:tradeDay(now),realizedPnl:0});
  fields.paper_started_at=nowIso();
 }
 await saveAccount(env,ctx,fields);
 await recordEvent(env,ctx,'state:'+result.state.toLowerCase(),'info',{from:account.state,reason:result.reason});
 await auditPrincipal(env,ctx.principal,'invest:autopilot-state');
 return json(request,env,{ok:true,state:result.state,from:account.state,reason:result.reason});
}

async function emergencyStop(request,env,ctx){
 const account=await loadAccount(env,ctx);
 const cancelled=await env.DB.prepare(`UPDATE investment_autopilot_orders SET status=CASE WHEN filled_qty>0 THEN 'PARTIALLY_FILLED_CANCELLED' ELSE 'CANCELLED' END,updated_at=? WHERE subject_type=? AND subject_key=? AND status IN ('OPEN','PARTIALLY_FILLED')`).bind(nowIso(),ctx.subject.type,ctx.subject.key).run();
 await saveAccount(env,ctx,{state:'EMERGENCY_STOPPED',resume_state:account.state==='EMERGENCY_STOPPED'?account.resumeState:account.state});
 // Mirror into the shared automation kill switch so every invest loop sees the halt.
 try{await env.DB.prepare(`UPDATE investment_policies SET state='halt',live_trading_enabled=0,updated_by=?,updated_at=? WHERE subject_type=? AND subject_key=?`).bind(ctx.identity.email,nowIso(),ctx.subject.type,ctx.subject.key).run()}catch{}
 const cancelledOpenOrders=Number(cancelled?.meta?.changes||0);
 await recordEvent(env,ctx,'emergency_stop','critical',{from:account.state,cancelledOpenOrders});
 await auditPrincipal(env,ctx.principal,'invest:autopilot-emergency-stop');
 return json(request,env,{ok:true,state:'EMERGENCY_STOPPED',from:account.state,cancelledOpenOrders,holdingsLiquidated:false});
}

async function acknowledgeDisclosure(request,env,ctx){
 const data=await body(request);
 if(data?.statement!=='RISK_AND_COST_DISCLOSURE_ACKNOWLEDGED')return json(request,env,{error:'STATEMENT_REQUIRED'},400);
 const at=nowIso();
 await saveAccount(env,ctx,{disclosure_ack_at:at});
 await recordEvent(env,ctx,'disclosure:acknowledged','info',{});
 return json(request,env,{ok:true,disclosureAcknowledgedAt:at});
}

async function paperOrder(request,env,ctx){
 const data=await body(request);if(!data)return json(request,env,{error:'INVALID_JSON'},400);
 const now=Date.now(),day=tradeDay(now);
 const intent={idempotencyKey:clean(data.idempotencyKey,120),symbol:clean(data.symbol,20).toUpperCase(),market:clean(data.market,8).toUpperCase(),assetType:clean(data.assetType,20).toUpperCase(),
  side:clean(data.side,4).toUpperCase(),qty:Number(data.qty),limitPrice:Number(data.limitPrice),orderType:clean(data.orderType,10).toUpperCase()||'LIMIT',
  leverage:data.leverage,margin:data.margin,derivative:data.derivative,creditOrder:data.creditOrder};
 const existing=intent.idempotencyKey?await env.DB.prepare(`SELECT idempotency_key,status,filled_qty,avg_price,risk_allowed,risk_reasons_json FROM investment_autopilot_orders WHERE subject_type=? AND subject_key=? AND idempotency_key=?`).bind(ctx.subject.type,ctx.subject.key,intent.idempotencyKey).first():null;
 if(existing)return replayPaperOrder(request,env,existing);
 const account=await loadAccount(env,ctx);
 const view=ledgerView(account.ledger,now);
 const stats=await dayStats(env,ctx,day);
 // No verified market data feed is connected yet; the owner supplies the reference quote and it is labelled as such.
 const quote={symbol:intent.symbol,price:Number(data.quote?.price),prevClose:Number(data.quote?.prevClose)||undefined,ts:Date.parse(data.quote?.at||'')||0};
 const risk=evaluateAutopilotOrder(intent,{state:account.state,policy:account.policy,now,quote,costs:{feeRate:0.00015,slippageBps:10},
  account:{cash:view.cash,positions:view.positions,openOrders:[]},ledger:{...stats,dayStartEquity:view.dayStartEquity,startEquity:view.startEquity},
  brokerHealthy:true,ledgerReconciled:true,pendingUnknownOrders:stats.unknown,seenOrderKeys:[]});
 const base=[ctx.subject.type,ctx.subject.key,intent.idempotencyKey||('blocked:'+now),'paper',intent.symbol||'?',intent.market,intent.assetType,intent.side==='SELL'?'SELL':'BUY',Number.isFinite(intent.qty)?intent.qty:0,Number.isFinite(intent.limitPrice)?intent.limitPrice:0];
 const meta=['owner_supplied',Number.isFinite(quote.price)?quote.price:0,quote.ts?new Date(quote.ts).toISOString():'',clean(data.strategyId,80),clean(data.rationale,1000),day,nowIso(),nowIso()];
 const insert=`INSERT OR IGNORE INTO investment_autopilot_orders(subject_type,subject_key,idempotency_key,mode,symbol,market,asset_type,side,qty,limit_price,status,filled_qty,avg_price,fee,risk_allowed,risk_reasons_json,quote_source,quote_price,quote_at,strategy_id,rationale,trade_day,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
 if(!risk.allowed){
  await env.DB.prepare(insert).bind(...base,'RISK_BLOCKED',0,0,0,0,JSON.stringify(risk.reasons),...meta).run();
  await recordEvent(env,ctx,'risk:blocked','warning',{symbol:intent.symbol,reasons:risk.reasons});
  return json(request,env,{ok:false,allowed:false,reasons:risk.reasons,engine:risk.engine,executionPerformed:false},422);
 }
 const broker=createPaperBroker({cash:view.cash,positions:view.positions,realizedPnl:view.realizedPnl,feeRate:0.00015,slippageBps:10});
 const order=broker.submit(intent,{price:quote.price});
 const snap=broker.snapshot();
 // Claim the idempotency key first: a concurrent duplicate gets changes=0 and must not touch the ledger.
 const claimed=await env.DB.prepare(insert).bind(...base,order.status,order.filledQty||0,order.avgPrice||0,order.fee||0,1,'[]',...meta).run();
 if(Number(claimed?.meta?.changes)!==1){
  const dup=await env.DB.prepare(`SELECT idempotency_key,status,filled_qty,avg_price,risk_allowed,risk_reasons_json FROM investment_autopilot_orders WHERE subject_type=? AND subject_key=? AND idempotency_key=?`).bind(ctx.subject.type,ctx.subject.key,intent.idempotencyKey).first();
  return replayPaperOrder(request,env,dup);
 }
 // Compare-and-swap on the exact ledger this order was evaluated against, so two concurrent orders
 // cannot both pass the budget check and overwrite each other.
 const nextLedger=JSON.stringify({...account.ledger,cash:snap.cash,positions:snap.positions,realizedPnl:snap.realizedPnl,dayKey:view.dayKey,dayStartEquity:view.dayStartEquity});
 const swapped=await env.DB.prepare(`UPDATE investment_autopilot_accounts SET paper_ledger_json=?,updated_by=?,updated_at=? WHERE subject_type=? AND subject_key=? AND paper_ledger_json=?`)
  .bind(nextLedger,ctx.identity.email,nowIso(),ctx.subject.type,ctx.subject.key,String(account.row?.paper_ledger_json??'{}')).run();
 if(Number(swapped?.meta?.changes)!==1){
  await env.DB.prepare(`UPDATE investment_autopilot_orders SET status='RISK_BLOCKED',filled_qty=0,avg_price=0,fee=0,risk_allowed=0,risk_reasons_json=? WHERE subject_type=? AND subject_key=? AND idempotency_key=?`)
   .bind(JSON.stringify(['ledger_conflict_retry']),ctx.subject.type,ctx.subject.key,intent.idempotencyKey).run();
  await recordEvent(env,ctx,'paper:ledger-conflict','warning',{symbol:intent.symbol});
  return json(request,env,{ok:false,allowed:false,reasons:['ledger_conflict_retry'],executionPerformed:false},409);
 }
 await recordEvent(env,ctx,'paper:order','info',{symbol:intent.symbol,side:intent.side,status:order.status});
 await auditPrincipal(env,ctx.principal,'invest:autopilot-paper-order');
 return json(request,env,{ok:true,allowed:true,mode:'paper',order,ledger:ledgerView({...account.ledger,...snap,dayKey:view.dayKey,dayStartEquity:view.dayStartEquity},now),dataBasis:'paper_owner_supplied_quote',executionPerformed:false},201);
}

const RISK_STATE_LABEL={RESEARCH_ONLY:'연구 전용',PAPER_TRADING:'정상 (모의투자 운용 중)',LIVE_PENDING_APPROVAL:'실거래 승인 대기',LIVE_ACTIVE:'실거래 운용 중',PAUSED:'일시정지',EMERGENCY_STOPPED:'긴급정지'};
// Builds a report for [period.start, period.end). Values that cannot be measured stay undefined and render as "확인 필요".
async function buildPeriodReport(env,ctx,account,period,now){
 const view=ledgerView(account.ledger,now);
 const from=tradeDay(period.start),to=tradeDay(period.end);
 const row=await env.DB.prepare(`SELECT COUNT(*) AS trades,COALESCE(SUM(fee),0) AS fees FROM investment_autopilot_orders WHERE subject_type=? AND subject_key=? AND trade_day>=? AND trade_day<? AND status IN ('FILLED','PARTIALLY_FILLED','PARTIALLY_FILLED_CANCELLED')`).bind(ctx.subject.type,ctx.subject.key,from,to).first();
 const series=(await env.DB.prepare(`SELECT trade_day AS day,equity FROM investment_autopilot_equity_daily WHERE subject_type=? AND subject_key=? AND trade_day>=? AND trade_day<? ORDER BY trade_day`).bind(ctx.subject.type,ctx.subject.key,from,to).all()).results||[];
 const before=await env.DB.prepare(`SELECT equity FROM investment_autopilot_equity_daily WHERE subject_type=? AND subject_key=? AND trade_day<? ORDER BY trade_day DESC LIMIT 1`).bind(ctx.subject.type,ctx.subject.key,from).first();
 const perf=periodPerformance(series,before?.equity);
 const decisions=[];
 const missing=missingPolicyFields(account.policy);
 if(missing.length)decisions.push('AI 자동투자 정책 미설정 항목: '+missing.map(k=>AUTOPILOT_POLICY_FIELDS[k].label).join(', '));
 if(account.state==='EMERGENCY_STOPPED'||account.state==='PAUSED')decisions.push('운용 중지 상태입니다. 원인 확인 후 재개 여부를 결정해 주세요.');
 const started=Boolean(account.paperStartedAt);
 return buildAutopilotReport(period.kind,{now,period,state:account.state,policy:account.policy,equity:started?view.equity:undefined,committed:view.marketValue,
  unrealizedPnl:started?view.unrealizedPnl:undefined,realizedPnl:started?view.realizedPnl:undefined,tradeCount:Number(row?.trades||0),
  costs:Number(row?.fees||0),periodReturn:perf.periodReturn,maxDrawdown:perf.maxDrawdown,
  cumulativeReturn:view.startEquity>0?view.equity/view.startEquity-1:undefined,riskState:RISK_STATE_LABEL[account.state]||account.state,dataBasis:'paper',decisions,
  nextChecks:missing.length?['정책 설정 완료']:['모의투자 성과 점검']});
}

async function report(request,env,ctx){
 const kind=new URL(request.url).searchParams.get('kind')==='monthly'?'monthly':'weekly';
 const account=await loadAccount(env,ctx),now=Date.now();
 const days=kind==='monthly'?30:7;
 const result=await buildPeriodReport(env,ctx,account,{kind,start:now-days*86400e3,end:now+86400e3,key:'rolling'},now);
 await auditPrincipal(env,ctx.principal,'invest:autopilot-report');
 return json(request,env,result);
}

// ---- Scheduler (runs on the shared Control API cron) ----
const SYSTEM_IDENTITY=Object.freeze({email:'system:invest-autopilot-scheduler'});
const ALERT_TITLE={daily_loss_limit_reached:'하루 손실 한도 도달 — 신규 주문 중지',total_loss_limit_reached:'누적 손실 한도 도달 — 신규 주문 중지',budget_breach:'운용 한도 초과',
 broker_unavailable:'증권사 연결 장애',ledger_mismatch:'계좌·주문장부 불일치',market_data_delayed:'시세 지연',risk_engine_unhealthy:'위험관리 엔진 이상'};

function noticeText(title,report){
 const lines=(report?.lines||[]).map(l=>`${l.label}: ${l.value}`);
 return [`[EKODI 마이투자] ${title}`,...lines,...(report?.ownerDecisionsNeeded||[]).map(d=>`확인 필요: ${d}`),'자세히 보기: https://ekodi.kr/my/invest'].join('\n');
}

// In-app delivery is always on. External delivery only through an already configured, owner-chosen channel.
async function deliverNotice(env,account,title,report){
 const channels=account.policy.alertChannels||[];
 const threadId=Number(env.INVEST_OWNER_MESSENGER_THREAD_ID||0);
 const emailReady=Boolean((env.CHANNEL_EMAIL&&typeof env.CHANNEL_EMAIL.fetch==='function')||env.CHANNEL_EMAIL_URL);
 if(!channels.includes('email'))return {status:'in_app',detail:'email_not_selected'};
 if(!emailReady||!threadId)return {status:'in_app',detail:'email_channel_not_configured'};
 const envelope=buildChannelEnvelope({channel:'email',threadId,body:noticeText(title,report),metadata:{source:'invest-autopilot',kind:report?.kind||'alert'}});
 const result=await dispatchChannelEnvelope(env,envelope);
 return result.delivered?{status:'delivered',detail:'email'}:{status:'in_app',detail:'email_failed:'+clean(result.error,120)};
}

// INSERT OR IGNORE on (kind, period_key) means overlapping cron runs deliver each notice once.
async function issueNotice(env,ctx,account,{kind,key,severity,title,report}){
 const now=nowIso();
 const inserted=await env.DB.prepare(`INSERT OR IGNORE INTO investment_autopilot_notices(subject_type,subject_key,kind,period_key,severity,title,body_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)`)
  .bind(ctx.subject.type,ctx.subject.key,kind,key,severity,clean(title,200),JSON.stringify(report||{}).slice(0,16000),now,now).run();
 if(Number(inserted?.meta?.changes||0)!==1)return {issued:false,key};
 let delivery;
 try{delivery=await deliverNotice(env,account,title,report)}catch(error){delivery={status:'in_app',detail:'email_error:'+clean(error?.message||error,120)}}
 await env.DB.prepare(`UPDATE investment_autopilot_notices SET delivery_status=?,delivery_detail=?,updated_at=? WHERE subject_type=? AND subject_key=? AND kind=? AND period_key=?`)
  .bind(delivery.status,delivery.detail,nowIso(),ctx.subject.type,ctx.subject.key,kind,key).run();
 await recordEvent(env,ctx,'notice:'+kind,severity,{key,delivery:delivery.status});
 return {issued:true,key,delivery};
}

async function snapshotEquity(env,ctx,account,now){
 const view=ledgerView(account.ledger,now);
 await env.DB.prepare(`INSERT INTO investment_autopilot_equity_daily(subject_type,subject_key,trade_day,equity,start_equity,updated_at) VALUES(?,?,?,?,?,?)
   ON CONFLICT(subject_type,subject_key,trade_day) DO UPDATE SET equity=excluded.equity,start_equity=excluded.start_equity,updated_at=excluded.updated_at`)
  .bind(ctx.subject.type,ctx.subject.key,tradeDay(now),view.equity,view.startEquity,nowIso()).run();
}

// INVEST-OFFICIAL-DATA-001: once per KST day after 14:00, mark paper holdings to the official
// daily close (공공데이터포털). Valuation only: never creates orders, never touches live trading.
async function syncOfficialDailyClose(env,ctx,account,now,options={}){
 if(!account.paperStartedAt)return {skipped:'paper_not_started'};
 const symbols=normalizeSymbols((account.ledger.positions||[]).map(p=>p?.symbol));
 if(!symbols.length)return {skipped:'no_positions'};
 const day=kstDate(now);
 if(!officialSyncDue(now,null))return {skipped:'before_release_window'};
 let claimed;
 try{claimed=await env.DB.prepare(`INSERT OR IGNORE INTO investment_official_sync_runs(subject_type,subject_key,sync_day,status,symbols,created_at,updated_at) VALUES(?,?,?,?,?,?,?)`).bind(ctx.subject.type,ctx.subject.key,day,'started',symbols.length,nowIso(),nowIso()).run()}
 catch{return {skipped:'schema_not_ready'}}
 if(Number(claimed?.meta?.changes||0)!==1)return {skipped:'already_synced_today'};
 const finish=(status,marked,error)=>env.DB.prepare(`UPDATE investment_official_sync_runs SET status=?,marked=?,error_code=?,updated_at=? WHERE subject_type=? AND subject_key=? AND sync_day=?`).bind(status,marked,error||null,nowIso(),ctx.subject.type,ctx.subject.key,day).run();
 if(!officialDataKey(env)){await finish('not_configured',0,'OFFICIAL_DATA_NOT_CONFIGURED');return {status:'not_configured'}}
 const quotes={},errors=[];
 for(const symbol of symbols){
  const r=await fetchOfficialDailyClose(env,symbol,{now,fetchImpl:options.fetchImpl});
  if(!r.ok){errors.push(`${symbol}:${r.error}`);if(r.error==='OFFICIAL_DATA_KEY_REJECTED')break;continue}
  quotes[symbol]=r.quote;
  const q=r.quote;
  await env.DB.prepare(`INSERT INTO investment_official_daily_quotes(symbol,trade_day,name,market,close_price,prev_close,open_price,high_price,low_price,volume,source,fetched_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)
   ON CONFLICT(symbol,trade_day) DO UPDATE SET close_price=excluded.close_price,prev_close=excluded.prev_close,fetched_at=excluded.fetched_at`)
   .bind(q.symbol,q.tradeDay,q.name,q.market,q.close,q.prevClose,q.open,q.high,q.low,q.volume,q.source,r.fetchedAt).run();
 }
 const {ledger,marked}=markLedgerToOfficialClose(account.ledger,quotes);
 if(marked){
  // Compare-and-swap: a concurrent paper order wins; the next day's sync re-marks.
  const swapped=await env.DB.prepare(`UPDATE investment_autopilot_accounts SET paper_ledger_json=?,updated_at=? WHERE subject_type=? AND subject_key=? AND paper_ledger_json=?`)
   .bind(JSON.stringify(ledger),nowIso(),ctx.subject.type,ctx.subject.key,String(account.row?.paper_ledger_json??'{}')).run();
  if(Number(swapped?.meta?.changes||0)===1)account.ledger=ledger;
  else{await finish('ledger_changed',0,'LEDGER_CONCURRENT_UPDATE');return {status:'ledger_changed'}}
 }
 const status=errors.length?(marked?'partial':'failed'):'ok';
 await finish(status,marked,errors[0]?.split(':')[1]||null);
 await recordEvent(env,ctx,'official_data:sync',status==='failed'?'warning':'info',{day,symbols:symbols.length,marked,errors:errors.slice(0,5)});
 return {status,marked,errors:errors.length};
}

async function officialDataStatus(env,ctx){
 const probe=await readOfficialDataProbe(env);
 const out={source:OFFICIAL_DATA_SOURCE,basis:OFFICIAL_DATA_BASIS,configured:Boolean(officialDataKey(env))||probe?.status==='ok',probe,realtime:false,usableForOrders:false,lastRun:null};
 try{out.lastRun=await env.DB.prepare(`SELECT sync_day,status,symbols,marked,error_code,updated_at FROM investment_official_sync_runs WHERE subject_type=? AND subject_key=? ORDER BY sync_day DESC LIMIT 1`).bind(ctx.subject.type,ctx.subject.key).first()||null}catch{out.schemaReady=false}
 return out;
}

async function runScheduleForSubject(env,ctx,now){
 const account=await loadAccount(env,ctx);
 const officialData=await syncOfficialDailyClose(env,ctx,account,now).catch(error=>({status:'error',error:clean(error?.message||error,120)}));
 const sentinel=await runSentinel(env,ctx,account,now);
 const out={subject:ctx.subject.key.slice(0,8),state:account.state,officialData,alerts:[],reports:[]};
 if(!account.paperStartedAt)return {...out,skipped:'paper_not_started'};
 await snapshotEquity(env,ctx,account,now);
 for(const alert of sentinel.alerts.filter(a=>a.severity==='critical')){
  const title=ALERT_TITLE[alert.code]||alert.code;
  out.alerts.push(await issueNotice(env,ctx,account,{kind:'alert',key:`A:${alert.code}:${tradeDay(now)}`,severity:'critical',title,report:{kind:'alert',code:alert.code,state:account.state,lines:[{label:'조치',value:sentinel.haltNewOrders?'신규 주문 자동 중지 (보유자산 유지)':'감시 중'}],ownerDecisionsNeeded:[]}}));
 }
 const startedAt=Date.parse(account.paperStartedAt);
 for(const period of autopilotReportPeriods(now)){
  if(period.end<=startedAt)continue;
  const exists=await env.DB.prepare(`SELECT 1 FROM investment_autopilot_notices WHERE subject_type=? AND subject_key=? AND kind=? AND period_key=?`).bind(ctx.subject.type,ctx.subject.key,period.kind,period.key).first();
  if(exists)continue;
  const report=await buildPeriodReport(env,ctx,account,period,now);
  const title=`${period.kind==='weekly'?'주간':'월간'} 운용 보고서 (${tradeDay(period.start)} ~ ${tradeDay(period.end-1)})`;
  out.reports.push(await issueNotice(env,ctx,account,{kind:period.kind,key:period.key,severity:report.ownerDecisionsNeeded.length?'warning':'info',title,report}));
 }
 return out;
}


// INVEST-OFFICIAL-DATA-002: daily key/provider health probe (any hour, not tied to holdings).
// Uses one large listed stock (삼성전자; ETFs are not in this service); stores only a status code. Retries hourly until it succeeds that day.
const PROBE_SUBJECT={type:'system',key:'official-data-key-probe'};
const PROBE_SYMBOL='005930';
export async function runOfficialDataKeyProbe(env,{now=Date.now(),fetchImpl}={}){
 if(!env?.DB)return {skipped:'database_unavailable'};
 const day=kstDate(now),iso=new Date(now).toISOString(),retryBefore=new Date(now-20*60e3).toISOString();
 let claimed;
 try{
  claimed=await env.DB.prepare(`INSERT OR IGNORE INTO investment_official_sync_runs(subject_type,subject_key,sync_day,status,symbols,created_at,updated_at) VALUES(?,?,?,?,1,?,?)`).bind(PROBE_SUBJECT.type,PROBE_SUBJECT.key,day,'started',iso,iso).run();
  if(Number(claimed?.meta?.changes||0)!==1)
   claimed=await env.DB.prepare(`UPDATE investment_official_sync_runs SET status='started',updated_at=? WHERE subject_type=? AND subject_key=? AND sync_day=? AND status NOT IN ('ok','started') AND updated_at<?`).bind(iso,PROBE_SUBJECT.type,PROBE_SUBJECT.key,day,retryBefore).run();
 }catch{return {skipped:'schema_not_ready'}}
 if(Number(claimed?.meta?.changes||0)!==1)return {skipped:'already_probed'};
 const r=officialDataKey(env)?await fetchOfficialDailyClose(env,PROBE_SYMBOL,{now,fetchImpl}):{ok:false,error:'OFFICIAL_DATA_NOT_CONFIGURED'};
 const status=r.ok?'ok':(r.error==='OFFICIAL_DATA_NOT_CONFIGURED'?'not_configured':'failed');
 const diag=r.ok?`endpoint:${r.endpoint}`:`${r.error}|${JSON.stringify(r.diagnostics||[])}`.slice(0,400);
 await env.DB.prepare(`UPDATE investment_official_sync_runs SET status=?,marked=?,error_code=?,updated_at=? WHERE subject_type=? AND subject_key=? AND sync_day=?`)
  .bind(status,r.ok?1:0,diag,new Date(now).toISOString(),PROBE_SUBJECT.type,PROBE_SUBJECT.key,day).run();
 return {status,errorCode:r.ok?null:r.error,diagnostics:r.ok?null:r.diagnostics,tradeDay:r.ok?r.quote.tradeDay:null};
}

export async function readOfficialDataProbe(env){
 try{
  const row=await env.DB.prepare(`SELECT sync_day,status,error_code,updated_at FROM investment_official_sync_runs WHERE subject_type=? AND subject_key=? ORDER BY sync_day DESC LIMIT 1`).bind(PROBE_SUBJECT.type,PROBE_SUBJECT.key).first();
  return row?{day:row.sync_day,status:row.status,errorCode:row.error_code||null,checkedAt:row.updated_at}:null;
 }catch{return null}
}

// Public, anonymous, data-free health answer for the Control API (no prices, no keys, no subjects).
export async function handleOfficialDataHealth(request,env){
 const path=new URL(request.url).pathname.replace(/\/+$/,'');
 if(path!=='/api/control/invest/official-data/health')return null;
 const headers={'content-type':'application/json; charset=utf-8','cache-control':'no-store'};
 if(request.method!=='GET')return new Response(JSON.stringify({ok:false,error:'METHOD_NOT_ALLOWED'}),{status:405,headers});
 const probe=await readOfficialDataProbe(env);
 return new Response(JSON.stringify({ok:true,schema:'ekodi.invest.official-data-health.v1',source:OFFICIAL_DATA_SOURCE,basis:OFFICIAL_DATA_BASIS,keyPresent:Boolean(officialDataKey(env)),probe}),{status:200,headers});
}
export { syncOfficialDailyClose as __syncOfficialDailyCloseForTest };
export async function runInvestAutopilotSchedule(env,{now=Date.now(),limit=10}={}){
 if(!env?.DB)return {ran:false,reason:'DATABASE_UNAVAILABLE'};
 const officialProbe=await runOfficialDataKeyProbe(env,{now}).catch(()=>({skipped:'probe_error'}));
 let rows;
 try{rows=await env.DB.prepare(`SELECT subject_type,subject_key FROM investment_autopilot_accounts WHERE subject_type='person' ORDER BY updated_at DESC LIMIT ?`).bind(limit).all()}
 catch{return {ran:false,reason:'SCHEMA_NOT_READY'}}
 const results=[];
 for(const row of rows.results||[]){
  const ctx={subject:{type:row.subject_type,key:row.subject_key},identity:SYSTEM_IDENTITY,principal:null};
  try{results.push(await runScheduleForSubject(env,ctx,now))}
  catch(error){
   results.push({error:clean(error?.message||error,200)});
   try{await recordEvent(env,ctx,'scheduler:error','warning',{error:clean(error?.message||error,200)})}catch{}
  }
 }
 return {ran:true,subjects:results.length,officialProbe,results};
}

async function listNotices(request,env,ctx){
 const rows=await env.DB.prepare(`SELECT id,kind,period_key,severity,title,body_json,delivery_status,delivery_detail,created_at FROM investment_autopilot_notices WHERE subject_type=? AND subject_key=? ORDER BY id DESC LIMIT 20`).bind(ctx.subject.type,ctx.subject.key).all();
 await auditPrincipal(env,ctx.principal,'invest:autopilot-notices');
 return json(request,env,{notices:(rows.results||[]).map(n=>({...n,report:parse(n.body_json,{}),body_json:undefined}))});
}

export async function handleInvestAutopilotApi(request,env){
 const url=new URL(request.url),path=url.pathname.replace(/\/+$/,'')||'/';
 if(!path.startsWith('/v1/invest/autopilot/'))return null;
 const {ok,headers}=cors(request,env);if(request.method==='OPTIONS')return new Response(null,{status:ok?204:403,headers});
 if(!ok)return json(request,env,{error:'ORIGIN_FORBIDDEN'},403);
 if(!env?.DB)return json(request,env,{error:'DATABASE_UNAVAILABLE'},503);
 const write=!['GET','HEAD'].includes(request.method)&&path!=='/v1/invest/autopilot/research/short-term-value';
 const ctx=await ownerContext(request,env,write);if(ctx.error)return json(request,env,{error:ctx.error},ctx.status);
 // Second factor ("본인인증", phone/address fragment) is an owner opt-in: INVEST_STEP_UP_REQUIRED='true'.
 // Without it the verified owner Google session plus the owner-email gate unlock the workspace;
 // broker inquiry and live controls still require OTP AAL2 independently.
 const stepUpRequired=String(env?.INVEST_STEP_UP_REQUIRED||'').trim().toLowerCase()==='true';
 if(path==='/v1/invest/autopilot/step-up'&&!stepUpRequired){
  if(request.method==='GET')return json(request,env,{verified:true,required:false},200);
  return json(request,env,{error:'STEP_UP_DISABLED'},409);
 }
 if(path==='/v1/invest/autopilot/step-up'){
  const audit=(type,severity,payload)=>recordEvent(env,ctx,type,severity,payload).catch(()=>{});
  let result;
  if(request.method==='GET')result=await stepUpStatus(request,env,ctx);
  else if(request.method==='POST'){const input=await body(request);result=await verifyStepUp(request,env,ctx,input?.answer,audit)}
  else if(request.method==='DELETE')result=await revokeStepUp(request,env,ctx);
  else return json(request,env,{error:'METHOD_NOT_ALLOWED'},405);
  return json(request,env,result.body,result.status);
 }
 if(stepUpRequired){const stepUp=await stepUpSession(request,env,ctx);if(!stepUp.verified)return json(request,env,{error:'STEP_UP_REQUIRED'},403)}
 // Live control is pinned to the named highest administrator, regardless of env override.
 if(path.startsWith('/v1/invest/autopilot/live/')&&String(ctx.identity.email||'').trim().toLowerCase()!==INVEST_DEFAULT_OWNER)
  return json(request,env,{error:'LIVE_OWNER_ONLY'},403);
 // INVEST-LIVE-STAGE1-001: owner-approved small live orders (separate capped path; /live/orders stays 423).
 if(path==='/v1/invest/autopilot/live/stage1'||path.startsWith('/v1/invest/autopilot/live/stage1/'))
  return handleOwnerStage1(request,env,ctx,{path,json,body,aal2:verifiedOwnerAal2(request,ctx.identity.id)});
 if(path==='/v1/invest/autopilot/broker/selection')return ownerBrokerSelection(request,env,ctx);
 if(path==='/v1/invest/autopilot/stage2/preset')return ownerStage2PaperPreset(request,env,ctx);
 if(path==='/v1/invest/autopilot/live/readiness'&&request.method==='GET')return ownerLiveReadiness(request,env,ctx);
 if(path==='/v1/invest/autopilot/broker/preflight'&&request.method==='GET')return ownerBrokerPreflight(request,env,ctx);
 if(path==='/v1/invest/autopilot/broker/snapshot'&&request.method==='GET')return ownerBrokerSnapshot(request,env,ctx);
 if(path==='/v1/invest/autopilot/research/strategy-lab'&&request.method==='GET')return ownerStrategyLab(request,env,ctx);
 if(path==='/v1/invest/autopilot/research/short-term-value')return ownerShortTermValueResearch(request,env,ctx);
 if(path==='/v1/invest/autopilot/research/opendart/company'||path==='/v1/invest/autopilot/research/opendart/financials')return ownerOpenDartResearch(request,env,ctx);
 if(path==='/v1/invest/autopilot/live/orders'&&request.method==='POST')
  return json(request,env,{error:'LIVE_EXECUTION_LOCKED',executionPerformed:false,reason:'BROKER_AND_POLICY_GATES_NOT_VERIFIED'},423);
 if(path==='/v1/invest/autopilot/status'&&request.method==='GET')return status(request,env,ctx);
 if(path==='/v1/invest/autopilot/policy'&&request.method==='PUT')return updatePolicy(request,env,ctx);
 if(path==='/v1/invest/autopilot/state'&&request.method==='POST')return changeState(request,env,ctx);
 if(path==='/v1/invest/autopilot/emergency-stop'&&request.method==='POST')return emergencyStop(request,env,ctx);
 if(path==='/v1/invest/autopilot/disclosure'&&request.method==='POST')return acknowledgeDisclosure(request,env,ctx);
 if(path==='/v1/invest/autopilot/paper/orders'&&request.method==='POST')return paperOrder(request,env,ctx);
 if(path==='/v1/invest/autopilot/report'&&request.method==='GET')return report(request,env,ctx);
 if(path==='/v1/invest/autopilot/notices'&&request.method==='GET')return listNotices(request,env,ctx);
 return json(request,env,{error:'NOT_FOUND'},404);
}
