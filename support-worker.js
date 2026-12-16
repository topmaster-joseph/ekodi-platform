import { injectEkodiShell } from './ekodi-shell-injector.js';
import { SUPPORT_STAGES, OPPORTUNITY_SERVICES, analyzeGuidanceChange, scoreOpportunity, fillOfficialForm, buildNextActions, requiresHumanGate, rankOpportunities, buildProactiveBrief } from './support/core.js';
import { assessNeedState } from './support/need-sensing.js';
import { officialSourceStatus, fetchBizinfoNotices, fetchVerifiedInstitutionNotices, fetchCombinedOpportunityNotices } from './support/sources.js';
import { withFooterTraffic } from './footer-traffic-guarantee.js';
import { withEdgeTrafficShield } from './edge-traffic-shield.js';

export const BENEFIT_RADAR_CAPABILITY=Object.freeze({id:'support.benefit-radar',generation:10,contract:'ekodi.benefit-radar.v1',actionTier:'assist',execution:'information-recommendation-and-prep-only',highImpact:'human-gated',consent:'consent-first',ordinaryUserMode:'information-only',commercialSubject:'ekodibiz'});

const SPECIALIST_PATHS=new Set(OPPORTUNITY_SERVICES.map(service=>service.path));
const FEATURE_PREFIX='/support';
function featurePath(url){if(url.pathname===FEATURE_PREFIX||url.pathname===`${FEATURE_PREFIX}/`)return '/';if(url.pathname.startsWith(`${FEATURE_PREFIX}/`))return url.pathname.slice(FEATURE_PREFIX.length)||'/';return url.pathname}
function centralIdentityConfig(env={}){
  const dataMode=env.DATA_MODE||'isolated-staging';
  const production=dataMode==='production';
  const supabaseUrl=production?String(env.SUPABASE_URL||''):'';
  const publishableKey=production?String(env.SUPABASE_PUBLISHABLE_KEY||''):'';
  const enabled=Boolean(production&&supabaseUrl&&publishableKey);
  return {
    enabled,
    modeLabel:production?'EKODI 계정':'격리 스테이징',
    disabledReason:production?'중앙 계정 설정이 준비되지 않았습니다.':'격리 스테이징에서는 실제 EKODI 개인 데이터를 읽지 않습니다.',
    authUrl:env.AUTH_URL||'https://ekodi.kr/auth/?site=support',
    supabaseUrl:enabled?supabaseUrl:'',
    publishableKey:enabled?publishableKey:'',
    profileApi:enabled?`${supabaseUrl.replace(/\/$/,'')}/functions/v1/profile-api`:'',
    sharedFields:['display_name','account_status'],
    supportProfileStorage:'browser-local',
  };
}
function securityHeaders(env={}){
  const identity=centralIdentityConfig(env);
  const scriptSrc=["'self'"];
  const connectSrc=["'self'"];
  if(identity.enabled){
    scriptSrc.push('https://cdn.jsdelivr.net','https://esm.sh');
    try{connectSrc.push(new URL(identity.supabaseUrl).origin)}catch{}
  }
  return {
    'x-content-type-options':'nosniff',
    'referrer-policy':'strict-origin-when-cross-origin',
    'permissions-policy':'camera=(), microphone=(), geolocation=()',
    'content-security-policy':`default-src 'self'; script-src ${scriptSrc.join(' ')}; style-src 'self'; img-src 'self' data: https:; connect-src ${connectSrc.join(' ')}; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests`,
  };
}
function json(data,status=200,env={}){return new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...securityHeaders(env)}})}
function withHeaders(response,env={}){const headers=new Headers(response.headers);for(const[key,value]of Object.entries(securityHeaders(env)))headers.set(key,value);if(!headers.has('cache-control'))headers.set('cache-control',response.headers.get('content-type')?.includes('text/html')?'no-cache':'public, max-age=300');return new Response(response.body,{status:response.status,statusText:response.statusText,headers})}
async function body(request){try{return await request.json()}catch{return null}}
function runtimeConfig(env){const sources=officialSourceStatus(env);return{dataMode:env.DATA_MODE||'isolated-staging',canonicalUrl:'https://ekodi.kr/support',authUrl:env.AUTH_URL||'https://ekodi.kr/auth/?site=support',centralIdentity:centralIdentityConfig(env),officialSourceRequired:true,officialSources:sources.map(({id,name,mode})=>({id,name,mode})),specialistServices:OPPORTUNITY_SERVICES.map(({id,path,label,sourceStatus})=>({id,path,label,sourceStatus})),submissionExecution:false,humanGateRequired:true,persistence:'browser-local-first',proactiveBriefing:true,needSensing:'consent-first',activityContextDefault:false,sensitiveInferenceDefault:false,externalDataDefault:false,sharedOpportunityCore:true,specialistWorkspace:true,capability:BENEFIT_RADAR_CAPABILITY}}
async function getOfficialNotices(env,url){const source=url.searchParams.get('source')||'all';const options={limit:url.searchParams.get('limit')||100,category:url.searchParams.get('category')||'',hashtags:url.searchParams.get('hashtags')||'',now:url.searchParams.get('now')||''};if(source==='bizinfo')return fetchBizinfoNotices(env,options);if(source==='trusted-institutions')return fetchVerifiedInstitutionNotices(options);if(source==='all'||source==='combined')return fetchCombinedOpportunityNotices(env,options);return{ok:false,source,reason:'source_not_enabled',items:[]}}
async function serveOpportunityApp(request,env,assetPath='/index.html'){const assetUrl=new URL(assetPath,request.url);const response=await env.ASSETS.fetch(new Request(assetUrl,{method:'GET',headers:request.headers}));return injectEkodiShell(withHeaders(response,env),'support','public')}
async function assetResponse(request,env,pathname){const assetUrl=new URL(request.url);assetUrl.pathname=pathname;return env.ASSETS.fetch(new Request(assetUrl,{method:'GET',headers:request.headers}))}
function enrichBrief(profile,brief,needContext={}){const needAssessment=assessNeedState(profile,needContext);return{...brief,capability:BENEFIT_RADAR_CAPABILITY,needAssessment,followUpQuestions:needAssessment.questions,notificationEligible:needAssessment.proactiveEligible,proactivePolicy:{requiresExplicitConsent:true,activityContextDefault:false,sensitiveInferenceDefault:false,externalDataDefault:false}}}

const ekodiWorkerEntry={async fetch(request,env){
  const url=new URL(request.url);
  const pathname=featurePath(url);
  if(url.hostname==='ekodi.kr'&&!(url.pathname===FEATURE_PREFIX||url.pathname.startsWith(`${FEATURE_PREFIX}/`)))return fetch(request);
  if(pathname==='/health')return json({ok:true,service:'ekodi-support-opportunity',surface:'support-platform',canonicalPath:FEATURE_PREFIX,stages:SUPPORT_STAGES,specialistServices:OPPORTUNITY_SERVICES.map(({id,path,label})=>({id,path,label})),sharedOpportunityCore:true,specialistWorkspace:true,officialSourceRequired:true,officialSources:officialSourceStatus(env).map(({id,mode})=>({id,mode})),submissionExecution:false,humanGateRequired:true,needSensing:'consent-first',activityContextDefault:false,sensitiveInferenceDefault:false,centralIdentityEnabled:centralIdentityConfig(env).enabled,dataMode:runtimeConfig(env).dataMode,ekodiShell:true,capability:BENEFIT_RADAR_CAPABILITY},200,env);
  if(pathname==='/config.js')return new Response(`window.EKODI_SUPPORT_CONFIG=${JSON.stringify(runtimeConfig(env))};`,{headers:{'content-type':'application/javascript; charset=utf-8','cache-control':'no-store',...securityHeaders(env)}});
  if(pathname==='/api/services'&&request.method==='GET')return json({services:OPPORTUNITY_SERVICES,sharedOpportunityCore:true,specialistWorkspace:true,capability:BENEFIT_RADAR_CAPABILITY},200,env);
  if(pathname==='/api/sources/status'&&request.method==='GET')return json({sources:officialSourceStatus(env)},200,env);
  if(pathname==='/api/need-assessment'&&request.method==='POST'){const p=await body(request);if(!p?.profile)return json({error:'profile_required'},400,env);return json({capability:BENEFIT_RADAR_CAPABILITY,assessment:assessNeedState(p.profile,p.needContext||{})},200,env)}
  if(pathname==='/api/opportunities'&&request.method==='GET'){const result=await getOfficialNotices(env,url);return json(result,result.ok?200:result.reason==='credential_required'?503:502,env)}
  if(pathname==='/api/opportunities/match'&&request.method==='POST'){const p=await body(request);if(!p?.profile)return json({error:'profile_required'},400,env);let notices=p.notices;if(!Array.isArray(notices)){const upstream=await fetchCombinedOpportunityNotices(env,{limit:p.limit||100,category:p.category||'',hashtags:p.hashtags||'',now:p.now||''});if(!upstream.ok)return json(upstream,upstream.reason==='credential_required'?503:502,env);notices=upstream.items}return json({capability:BENEFIT_RADAR_CAPABILITY,matches:rankOpportunities(p.profile,notices,{minScore:p.minScore,now:p.now,serviceId:p.serviceId}),needAssessment:assessNeedState(p.profile,p.needContext||{}),source:Array.isArray(p.notices)?'provided':'combined',serviceId:p.serviceId||'all'},200,env)}
  if(pathname==='/api/proactive-brief'&&request.method==='POST'){const p=await body(request);if(!p?.profile)return json({error:'profile_required'},400,env);let notices=Array.isArray(p.notices)?p.notices:null;if(!notices){const upstream=await fetchCombinedOpportunityNotices(env,{limit:p.limit||100,category:p.category||'',hashtags:p.hashtags||'',now:p.now||''});if(!upstream.ok){const brief=buildProactiveBrief(p.profile,[],p.projects||[],{minScore:p.minScore,now:p.now,serviceId:p.serviceId});return json({...upstream,brief:enrichBrief(p.profile,brief,p.needContext||{})},upstream.reason==='credential_required'?503:502,env)}notices=upstream.items}const brief=buildProactiveBrief(p.profile,notices,p.projects||[],{minScore:p.minScore,now:p.now,serviceId:p.serviceId});return json(enrichBrief(p.profile,brief,p.needContext||{}),200,env)}
  if(pathname==='/api/change-analysis'&&request.method==='POST'){const p=await body(request);if(!p)return json({error:'invalid_json'},400,env);return json(analyzeGuidanceChange(p.previous,p.current),200,env)}
  if(pathname==='/api/opportunity-score'&&request.method==='POST'){const p=await body(request);if(!p)return json({error:'invalid_json'},400,env);return json({score:scoreOpportunity(p.profile,p.notice)},200,env)}
  if(pathname==='/api/form-fill'&&request.method==='POST'){const p=await body(request);if(!p||!Array.isArray(p.schema))return json({error:'invalid_form_schema'},400,env);return json({fields:fillOfficialForm(p.schema,p.profile,p.project)},200,env)}
  if(pathname==='/api/next-actions'&&request.method==='POST'){const p=await body(request);return json({actions:buildNextActions(p||{})},200,env)}
  if(pathname==='/api/action-gate'&&request.method==='POST'){const p=await body(request);const action=p?.action||'';return json({action,humanGateRequired:requiresHumanGate(action),allowedAutonomously:!requiresHumanGate(action)},200,env)}
  if(pathname==='/admin'||pathname==='/admin/')return Response.redirect('https://ekodi.kr/admin/',307);
  if(request.method==='GET'&&SPECIALIST_PATHS.has(pathname.replace(/\/$/,'')))return serveOpportunityApp(request,env,'/service.html');
  const response=await assetResponse(request,env,pathname);return injectEkodiShell(withHeaders(response,env),'support','public');
}};
// FOOTER-TRAFFIC-GUARANTEE: public HTML from this route always carries footer visit stats.
// EKODI-EDGE-TRAFFIC-SHIELD-001: this apex route bypasses the Shared Site guard, so it carries its own.
export default withEdgeTrafficShield(withFooterTraffic(ekodiWorkerEntry),{service:'support'});
