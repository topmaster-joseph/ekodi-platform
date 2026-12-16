import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createSovereignAiProvider, sovereignProviderReadiness, isSovereignProvider, SOVEREIGN_PROVIDER_IDS, SOVEREIGN_AI_PROFILES } from '../sovereign-ai-provider-adapters.js';
import { AI_PROVIDER_CONTROL_CONTRACT } from '../ai-provider-control.js';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const KEY='up_test_key_1234567890';
const READY={UPSTAGE_API_KEY:KEY,EKODI_PROVIDER_UPSTAGE_SOLAR_ENABLED:'true',EKODI_UPSTAGE_FREE_CREDIT_ONLY_CONFIRMED:'true'};
const ok=(content,model='solar-pro')=>new Response(JSON.stringify({model,choices:[{message:{content}}],usage:{prompt_tokens:12,completion_tokens:5}}),{status:200,headers:{'content-type':'application/json'}});

test('sovereign lane is opt-in and never joins the canonical free-first chain',()=>{
  assert.ok(AI_PROVIDER_CONTROL_CONTRACT.optInProviders.includes('upstage-solar'));
  assert.ok(!AI_PROVIDER_CONTROL_CONTRACT.providerOrder.includes('upstage-solar'));
  assert.ok(!AI_PROVIDER_CONTROL_CONTRACT.providerOrder.includes('modu-ai'));
  assert.deepEqual([...SOVEREIGN_PROVIDER_IDS],['upstage-solar','modu-ai']);
  assert.ok(isSovereignProvider('UPSTAGE-SOLAR'));
  assert.ok(!isSovereignProvider('openai'));
});

test('readiness requires enable flag, no-paid-spend guard and key, in that order',()=>{
  assert.equal(sovereignProviderReadiness({},'upstage-solar').reason,'disabled');
  assert.equal(sovereignProviderReadiness({EKODI_PROVIDER_UPSTAGE_SOLAR_ENABLED:'true'},'upstage-solar').reason,'guard_not_confirmed');
  assert.equal(sovereignProviderReadiness({...READY,UPSTAGE_API_KEY:''},'upstage-solar').reason,'secret_required');
  const ready=sovereignProviderReadiness(READY,'upstage-solar');
  assert.equal(ready.ready,true);
  assert.equal(ready.baseUrl,'https://api.upstage.ai/v1/solar');
  assert.equal(ready.model,'solar-pro');
  assert.equal(sovereignProviderReadiness({},'nope').known,false);
});

test('모두의 AI stays dormant until an official https endpoint is configured',()=>{
  const env={MODU_AI_API_KEY:'k',EKODI_PROVIDER_MODU_AI_ENABLED:'true',EKODI_MODU_AI_OFFICIAL_API_CONFIRMED:'true'};
  assert.equal(SOVEREIGN_AI_PROFILES['modu-ai'].officialApi,false);
  assert.equal(sovereignProviderReadiness(env,'modu-ai').reason,'official_api_not_published');
  assert.equal(sovereignProviderReadiness({...env,MODU_AI_BASE_URL:'http://insecure.example/v1'},'modu-ai').reason,'official_api_not_published');
  assert.equal(sovereignProviderReadiness({...env,MODU_AI_BASE_URL:'https://user:pw@api.example.kr/v1'},'modu-ai').reason,'official_api_not_published');
  assert.equal(sovereignProviderReadiness({...env,MODU_AI_BASE_URL:'https://api.example.kr/v1/'},'modu-ai').reason,'model_not_configured');
  const ready=sovereignProviderReadiness({...env,MODU_AI_BASE_URL:'https://api.example.kr/v1/',EKODI_MODU_AI_MODEL:'modu-chat'},'modu-ai');
  assert.equal(ready.ready,true);
  assert.equal(ready.baseUrl,'https://api.example.kr/v1');
});

test('unavailable provider refuses to call the network',async()=>{
  let called=false;
  const provider=createSovereignAiProvider({},'upstage-solar',{fetchImpl:async()=>{called=true;return ok('x')}});
  assert.equal(provider.available,false);
  await assert.rejects(provider.invoke({input:'안녕'}),/upstage_solar_disabled/);
  assert.equal(called,false);
  assert.throws(()=>createSovereignAiProvider({},'unknown'),/unknown_sovereign_provider/);
});

test('invokes the OpenAI-compatible endpoint with projected prompt and bounded tokens',async()=>{
  const calls=[];
  const provider=createSovereignAiProvider(READY,'upstage-solar',{fetchImpl:async(url,init)=>{calls.push({url,init});return ok('국산 응답')}});
  assert.equal(provider.sovereign,true);
  assert.equal(provider.costClass,'paid-opt-in');
  const result=await provider.invoke({system:'역할',input:'청계면 상권 소개',maxOutputTokens:999999});
  assert.equal(result.text,'국산 응답');
  assert.equal(result.usage.inputTokens,12);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url,'https://api.upstage.ai/v1/solar/chat/completions');
  assert.equal(calls[0].init.headers.authorization,`Bearer ${KEY}`);
  const body=JSON.parse(calls[0].init.body);
  assert.equal(body.model,'solar-pro');
  assert.equal(body.max_tokens,4096);
  assert.equal(body.messages[0].role,'user');
  assert.ok(!JSON.stringify(body).includes(KEY));
});

test('model override is honoured and empty or exhausted responses fail closed',async()=>{
  const custom=createSovereignAiProvider(READY,'upstage-solar',{model:'solar-mini',fetchImpl:async(url,init)=>ok(JSON.parse(init.body).model,'solar-mini')});
  assert.equal(custom.model,'solar-mini');
  assert.equal((await custom.invoke({input:'q'})).text,'solar-mini');
  const empty=createSovereignAiProvider(READY,'upstage-solar',{fetchImpl:async()=>ok('')});
  await assert.rejects(empty.invoke({input:'q'}),/upstage_solar_empty_response/);
  const exhausted=createSovereignAiProvider(READY,'upstage-solar',{fetchImpl:async()=>new Response(JSON.stringify({error:{code:'insufficient_credit'}}),{status:402})});
  await assert.rejects(exhausted.invoke({input:'q'}),error=>error.status===402&&error.quota?.state==='exhausted'&&/upstage_solar_402_insufficient_credit/.test(error.message));
});

test('registry migration is additive, disabled and outside every fallback chain',()=>{
  const sql=read('migrations/202612031030_sovereign_ai_provider_lane.sql');
  assert.match(sql,/INSERT OR IGNORE INTO ai_provider_registry/);
  assert.match(sql,/'upstage-solar', 'Upstage Solar · 국산 AI', 'official-api', 0, 85/);
  assert.doesNotMatch(sql,/ai_provider_routes/);
  assert.doesNotMatch(sql,/\bUPDATE\b|\bDELETE\b|\bDROP\b/);
  assert.doesNotMatch(sql,/'modu-ai'/);
});
