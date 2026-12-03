// EKODI-SOVEREIGN-AI-001 (2026-12-03): Korean sovereign-AI provider lane.
// Context: the national "모두의 AI" service (SKT/KT/Kakao consortia, domestic models) launches
// 2026-12-15. Its public developer API is NOT published yet, so the lane is built as an
// OpenAI-compatible adapter that stays dormant until an official endpoint is confirmed.
// Every sovereign provider is opt-in: it never joins the canonical free-first chain, requires a
// Super Administrator route, a runtime key and an explicit no-paid-spend confirmation flag.
// Prompts are projected through secure-projection (ai_minimum) before leaving EKODI.
import { projectForExternalAi } from './secure-projection.js';

const clean=(value,max=40000)=>String(value??'').trim().slice(0,max);
const on=value=>['1','true','yes','on','enabled'].includes(clean(value,20).toLowerCase());
const httpsBase=value=>{const raw=clean(value,1000).replace(/\/+$/,'');try{const url=new URL(raw);return url.protocol==='https:'&&!url.username&&!url.password?raw:''}catch{return''}};

export const SOVEREIGN_AI_PROFILES=Object.freeze({
  'upstage-solar':Object.freeze({
    id:'upstage-solar',
    name:'Upstage Solar · 국산 AI',
    vendor:'Upstage',
    defaultBaseUrl:'https://api.upstage.ai/v1/solar',
    defaultModel:'solar-pro',
    keyBindings:Object.freeze(['UPSTAGE_API_KEY']),
    baseUrlBinding:'UPSTAGE_BASE_URL',
    modelBinding:'EKODI_UPSTAGE_SOLAR_MODEL',
    enabledBinding:'EKODI_PROVIDER_UPSTAGE_SOLAR_ENABLED',
    guardBinding:'EKODI_UPSTAGE_FREE_CREDIT_ONLY_CONFIRMED',
    guardLabel:'무료·지원 크레딧 전용 확인 (유료 결제수단 미등록)',
    officialApi:true,
    keyUrl:'https://console.upstage.ai/api-keys',
  }),
  'modu-ai':Object.freeze({
    id:'modu-ai',
    name:'모두의 AI · 정부 국민 AI',
    vendor:'과학기술정보통신부 · SKT/KT/카카오 컨소시엄',
    defaultBaseUrl:'',
    defaultModel:'',
    keyBindings:Object.freeze(['MODU_AI_API_KEY']),
    baseUrlBinding:'MODU_AI_BASE_URL',
    modelBinding:'EKODI_MODU_AI_MODEL',
    enabledBinding:'EKODI_PROVIDER_MODU_AI_ENABLED',
    guardBinding:'EKODI_MODU_AI_OFFICIAL_API_CONFIRMED',
    guardLabel:'공식 개발자 API·이용약관 확인 (2026-12-03 기준 미공개 · 확인필요)',
    officialApi:false,
    keyUrl:'',
  }),
});
export const SOVEREIGN_PROVIDER_IDS=Object.freeze(Object.keys(SOVEREIGN_AI_PROFILES));
export function isSovereignProvider(id=''){return Object.hasOwn(SOVEREIGN_AI_PROFILES,clean(id,80).toLowerCase())}

function errorFrom(prefix,response,data){
  const detail=clean(data?.error?.code||data?.error?.type||data?.error?.message,160).toLowerCase().replace(/[^a-z0-9._-]+/g,'_');
  const error=new Error(`${prefix}_${response.status}${detail?`_${detail}`:''}`);
  error.status=response.status;
  const retry=Number(response.headers?.get?.('retry-after'));if(Number.isFinite(retry)&&retry>0)error.retryAfterSeconds=retry;
  if(response.status===429)error.quota={state:'throttled'};
  // 402/403 on a credit-only account means the granted credit is gone: never fall through to paid use.
  if([402,403].includes(response.status))error.quota={state:'exhausted'};
  return error;
}

export function sovereignProviderReadiness(env={},id=''){
  const profile=SOVEREIGN_AI_PROFILES[clean(id,80).toLowerCase()];
  if(!profile)return Object.freeze({id,known:false,ready:false,reason:'unknown_sovereign_provider'});
  const key=profile.keyBindings.map(name=>clean(env[name],8192)).find(Boolean)||'';
  const baseUrl=httpsBase(env[profile.baseUrlBinding])||profile.defaultBaseUrl;
  const model=clean(env[profile.modelBinding],180)||profile.defaultModel;
  const reason=!on(env[profile.enabledBinding])?'disabled'
    :!on(env[profile.guardBinding])?'guard_not_confirmed'
    :!baseUrl?'official_api_not_published'
    :!model?'model_not_configured'
    :!key?'secret_required':'';
  return Object.freeze({id:profile.id,known:true,ready:!reason,reason:reason||'ready',baseUrl,model,keyPresent:Boolean(key)});
}

export function createSovereignAiProvider(env={},id='',options={}){
  const profile=SOVEREIGN_AI_PROFILES[clean(id,80).toLowerCase()];
  if(!profile)throw new Error('unknown_sovereign_provider');
  const fetchImpl=options.fetchImpl||globalThis.fetch;
  const readiness=sovereignProviderReadiness({...env,...(options.model?{[profile.modelBinding]:options.model}:{})},profile.id);
  const key=profile.keyBindings.map(name=>clean(env[name],8192)).find(Boolean)||'';
  const available=readiness.ready&&typeof fetchImpl==='function';
  const errorPrefix=profile.id.replace(/-/g,'_');
  return Object.freeze({
    id:profile.id,model:readiness.model,available,priority:85,costClass:'paid-opt-in',sovereign:true,
    async invoke({system='',input='',prompt='',maxOutputTokens=1024}={}){
      if(!available)throw new Error(`${errorPrefix}_${readiness.reason==='ready'?'not_configured':readiness.reason}`);
      const projected=await projectForExternalAi({prompt:clean([system,input,prompt].filter(Boolean).join('\n\n'),24000)},{profile:'ai_minimum',purpose:`ekodi-sovereign-${profile.id}`,salt:crypto.randomUUID()});
      const content=clean(projected?.prompt||JSON.stringify(projected),24000);
      const tokens=Math.max(64,Math.min(4096,Math.floor(Number(maxOutputTokens)||1024)));
      const response=await fetchImpl(`${readiness.baseUrl}/chat/completions`,{method:'POST',headers:{authorization:`Bearer ${key}`,'content-type':'application/json'},body:JSON.stringify({model:readiness.model,messages:[{role:'user',content}],temperature:0.2,max_tokens:tokens}),signal:AbortSignal.timeout(60000)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw errorFrom(errorPrefix,response,data);
      const text=clean(data?.choices?.[0]?.message?.content,40000);
      if(!text)throw new Error(`${errorPrefix}_empty_response`);
      return Object.freeze({text,model:clean(data?.model,180)||readiness.model,usage:Object.freeze({inputTokens:Number(data?.usage?.prompt_tokens||0),outputTokens:Number(data?.usage?.completion_tokens||0)})});
    }
  });
}
