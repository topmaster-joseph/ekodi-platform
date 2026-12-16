import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isStatsPath, routeStats, resetStatsStateForTest, STATS_MENUS, STATS_JS, STATS_CSS, UPSTREAM_POLICY } from '../stats-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { trafficSiteIdForVisit } from '../traffic-intelligence.js';

const req=(path,init={})=>new Request('https://ekodi.kr'+path,init);
const row=(code,year,value)=>({countryiso3code:code,country:{value:code==='KOR'?'Korea, Rep.':code},date:String(year),indicator:{id:'SP.POP.65UP.TO.ZS'},value});
const okFetch=calls=>async (url,init)=>{calls.push(url);assert.equal(init.redirect,'manual');return {ok:true,status:200,json:async()=>[{pages:1,total:2,lastupdated:'2026-10-15'},[row('KOR',2022,17.6),row('KOR',2023,null)]]}};

test('only /stats paths are claimed, slug is registered and routed with the common shell',()=>{
  assert.equal(isStatsPath('/stats'),true);assert.equal(isStatsPath('/stats/api/series'),true);
  assert.equal(isStatsPath('/statsx'),false);assert.equal(isStatsPath('/status'),false);
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('stats'));
  assert.equal(trafficSiteIdForVisit('ekodi.kr','stats'),'stats');
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(router,/isStatsPath\(url\.pathname\)\)\{const stats=await routeStats\(request,env,ctx\);return injectEkodiShell\(stats,'ekodi','public'\)/);
});

test('page answers /stats directly (no redirect) with 12 menus, search and strict CSP',async()=>{
  const res=await routeStats(req('/stats'));
  assert.equal(res.status,200);assert.match(res.headers.get('content-type'),/text\/html/);
  assert.match(res.headers.get('content-security-policy'),/script-src 'self'/);
  const html=await res.text();
  assert.equal(STATS_MENUS.length,12);for(const m of STATS_MENUS)assert.ok(html.includes(m.ko),m.ko);
  assert.match(html,/<link rel="canonical" href="https:\/\/ekodi\.kr\/stats">/);
  assert.match(html,/id="stSearch"/);assert.doesNotMatch(html,/onclick=|<script>(?!<\/)/);
  const slash=await routeStats(req('/stats/?x=1'));assert.equal(slash.status,308);assert.equal(slash.headers.get('location'),'https://ekodi.kr/stats?x=1');
  assert.equal((await routeStats(req('/stats/unknown'))).status,404);
  assert.equal((await routeStats(req('/stats',{method:'POST'}))).status,405);
  assert.equal(await routeStats(req('/other')),null);
  assert.equal(await (await routeStats(req('/stats',{method:'HEAD'}))).text(),'');
});

test('assets are served and the client script parses',async()=>{
  const js=await routeStats(req('/stats/app.js'));assert.match(js.headers.get('content-type'),/javascript/);assert.equal(await js.text(),STATS_JS);
  assert.doesNotThrow(()=>new Function(STATS_JS));
  const css=await routeStats(req('/stats/app.css'));assert.equal(await css.text(),STATS_CSS);
  // mobile: long method labels must not widen the page (production overflow 2026-12-05)
  assert.match(STATS_CSS,/\.st-field select,\.st-field input\{max-width:100%/);assert.match(STATS_CSS,/max-width:560px\)\{\.st-field select,\.st-field input\{width:100%\}/);
});

test('catalog never labels unconnected sources as connected',async()=>{
  const c=await (await routeStats(req('/stats/api/catalog'))).json();
  const live=c.sources.filter(s=>s.mode==='live_adapter').map(s=>s.id);
  assert.deepEqual(live,['world-bank']);
  assert.equal(c.sources.find(s=>s.id==='kosis').mode,'credential_required');
  assert.ok(c.sources.length>=20);assert.equal(c.regionPath.at(-1).status,'needs_local_survey');
});

test('series: live fetch with provenance, missing preserved, invalid input rejected',async()=>{
  resetStatsStateForTest();const calls=[];
  const res=await routeStats(req('/stats/api/series?indicator=aged65&countries=KOR&start=2022&end=2023'),{},null,{fetchImpl:okFetch(calls)});
  assert.equal(res.status,200);const {series}=await res.json();
  assert.equal(calls.length,1);assert.match(calls[0],/^https:\/\/api\.worldbank\.org\/v2\/country\/KOR\/indicator\/SP\.POP\.65UP\.TO\.ZS\?/);
  assert.equal(series.sourceUrl,'https://data.worldbank.org/indicator/SP.POP.65UP.TO.ZS');assert.equal(series.providerUpdatedAt,'2026-10-15');
  assert.ok(series.retrievedAt);assert.equal(series.observations[1].kind,'missing');assert.equal(series.observations[1].value,null);
  assert.equal((await routeStats(req('/stats/api/series?indicator=__proto__&countries=KOR'))).status,400);
  assert.equal((await routeStats(req('/stats/api/series?indicator=gdp&countries=KOR,https://x'))).status,400);
});

test('failure path: stale copy, circuit breaker and request budget lock',async()=>{
  resetStatsStateForTest();const calls=[];const q='/stats/api/series?indicator=aged65&countries=KOR&start=2022&end=2023';
  await routeStats(req(q),{},null,{fetchImpl:okFetch(calls)});
  const failing=async()=>({ok:false,status:503});
  const redirecting=async()=>({ok:false,status:302});
  assert.equal((await (await routeStats(req(q),{},null,{fetchImpl:redirecting})).json()).series.stale,true);
  routeModule.__resetBreakerForTest();
  const stale=await (await routeStats(req(q),{},null,{fetchImpl:failing})).json();
  assert.equal(stale.series.stale,true);assert.equal(stale.series.staleReason,'upstream_failed');
  const other='/stats/api/series?indicator=gdp&countries=JPN&start=2020&end=2021';
  assert.equal((await routeStats(req(other),{},null,{fetchImpl:failing})).status,502);
  assert.equal((await routeStats(req(other),{},null,{fetchImpl:failing})).status,502);
  const open=await routeStats(req(other),{},null,{fetchImpl:okFetch(calls)});
  assert.equal(open.status,503);
  const health=await (await routeStats(req('/stats/api/health'))).json();
  assert.equal(health.worldBank.breakerOpen,true);assert.equal(health.storage.uploadedDataStored,false);assert.equal(health.budget.costPerCall,0);
  resetStatsStateForTest();let n=0;const counting=async()=>{n++;return {ok:false,status:500}};
  for(let i=0;i<UPSTREAM_POLICY.maxCallsPerWindow+5;i++){resetBreakerOnly();await routeStats(req('/stats/api/series?indicator=gdp&countries=KOR&start=2000&end=2001'),{},null,{fetchImpl:counting})}
  assert.equal(n,UPSTREAM_POLICY.maxCallsPerWindow);
});
// breaker opens after 3 failures; keep it closed so the budget is what limits calls.
import * as routeModule from '../stats-route.js';
function resetBreakerOnly(){const h=routeModule.statsHealth();if(h.worldBank.breakerOpen||h.worldBank.consecutiveFailures)routeModule.__resetBreakerForTest()}

test('analyze API: JSON only, deterministic result, errors are explicit',async()=>{
  const body={csv:'g,v\nA,1\nA,2\nA,3\nB,5\nB,6\nB,8',method:'ttest',columns:['g','v']};
  const res=await routeStats(req('/stats/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}));
  assert.equal(res.status,200);const j=await res.json();assert.equal(j.ok,true);assert.equal(j.result.test,'welch_t');assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal((await routeStats(req('/stats/api/analyze',{method:'POST',body:'x'}))).status,415);
  assert.equal((await routeStats(req('/stats/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body:'{'}))).status,400);
  assert.equal((await routeStats(req('/stats/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...body,method:'x'})}))).status,422);
  assert.equal((await routeStats(req('/stats/api/analyze'))).status,405);
  const cmp=await (await routeStats(req('/stats/api/compare?indicators=gdp,population'))).json();
  assert.equal(cmp.comparable,false);assert.equal(cmp.reason,'different_indicator_definition');
});

test('breaker open after isolate restart: last-good copy from Cache API is served, not upstream_circuit_open',async()=>{
  const store=new Map();const prev=globalThis.caches;
  globalThis.caches={default:{match:async k=>store.has(k)?new Response(store.get(k)):undefined,put:async(k,r)=>{store.set(typeof k==='string'?k:k.url,await r.text())}}};
  try{
    resetStatsStateForTest();const calls=[];const q='/stats/api/series?indicator=aged65&countries=KOR&start=2022&end=2023';
    assert.equal((await routeStats(req(q),{},null,{fetchImpl:okFetch(calls)})).status,200);
    await new Promise(r=>setTimeout(r,10));
    for(const k of [...store.keys()])if(!k.includes('lastgood=1'))store.delete(k); // short-TTL copy expired
    resetStatsStateForTest(); // new isolate: in-memory copy gone
    const failing=async()=>({ok:false,status:503});
    for(let i=0;i<UPSTREAM_POLICY.breakerThreshold;i++)await routeStats(req(q),{},null,{fetchImpl:failing});
    assert.equal(routeModule.statsHealth().worldBank.breakerOpen,true);
    const res=await routeStats(req(q),{},null,{fetchImpl:failing});
    assert.equal(res.status,200);const j=await res.json();
    assert.equal(j.ok,true);assert.equal(j.series.stale,true);assert.equal(j.series.staleReason,'upstream_circuit_open');
    assert.ok(UPSTREAM_POLICY.breakerOpenMs<=30000);
  }finally{globalThis.caches=prev;resetStatsStateForTest()}
});

test('stats client retries transient upstream errors and offers a retry button',()=>{
  assert.match(STATS_JS,/attempt<3/);assert.match(STATS_JS,/stRetry/);
});
