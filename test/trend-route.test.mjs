// Synthetic TEST fixtures only — upstream responses are mocked, never production data.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTrendPath, routeTrend, resetTrendStateForTest, resetTrendSnapshotForTest, SNAPSHOT_KEY, providerFetch, trendHealth, TREND_JS, TREND_CSS, TREND_TABS } from '../trend-route.js';
import { TREND_DOMAINS, TREND_WATCHLIST, TREND_SOURCES } from '../trend-foundry/sources.mjs';
import { cleanQuery, pageviewsRequest, normalizePageviews, normalizeGdelt, normalizeOpenalex, openalexRequest, wikiResolveRequest, PROVIDERS } from '../trend-foundry/adapters.mjs';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { trafficSiteIdForVisit } from '../traffic-intelligence.js';

const req=(p,init={})=>new Request('https://ekodi.kr'+p,init);
const NOW=Date.parse('2026-12-05T03:00:00Z');
function fakeUpstream(calls,{pvStatus=200,gdelt=true}={}){
  return async (url,init)=>{
    calls.push(url);assert.equal(init.redirect,'manual');assert.match(init.headers['user-agent'],/EKODI-Trend/);
    const u=new URL(url);
    if(u.pathname==='/w/api.php'&&u.searchParams.get('titles')){return {ok:true,status:200,json:async()=>({query:{pages:[{title:u.searchParams.get('titles'),langlinks:[{lang:'sv',title:'Humanoid robot SV'},{lang:'fi',title:'Humanoidi'},{lang:'xx',title:'skip'}]}]}})}}
    if(u.pathname==='/w/api.php'){const ko=u.hostname.startsWith('ko.');return {ok:true,status:200,json:async()=>({query:{pages:[{title:ko?'휴머노이드':'Humanoid robot',langlinks:[{title:ko?'Humanoid robot':'휴머노이드'}]}]}})}}
    if(u.hostname==='wikimedia.org'){if(pvStatus!==200)return {ok:false,status:pvStatus,json:async()=>({})};
      const m=u.pathname.match(/daily\/(\d{8})00\/(\d{8})00$/);const s=Date.parse(m[1].replace(/(\d{4})(\d\d)(\d\d)/,'$1-$2-$3')),e=Date.parse(m[2].replace(/(\d{4})(\d\d)(\d\d)/,'$1-$2-$3'));
      const items=[];for(let t=s,i=0;t<=e;t+=86400000,i++){if(i%50===7)continue;const d=new Date(t).toISOString().slice(0,10).replace(/-/g,'');items.push({timestamp:d+'00',views:(e-t)<28*86400000?300:200})}
      return {ok:true,status:200,json:async()=>({items})}}
    if(u.hostname==='api.gdeltproject.org'){if(!gdelt)return {ok:false,status:500,json:async()=>({})};const data=[];for(let i=0;i<92;i++){const d=new Date(NOW-(92-i)*86400000).toISOString().slice(0,10).replace(/-/g,'');data.push({date:d+'T000000Z',value:i>63?20:10,norm:100000})}return {ok:true,status:200,json:async()=>({timeline:[{series:'Article Count',data}]})}}
    if(u.hostname==='export.arxiv.org'){const yr=u.searchParams.get('search_query').match(/\[(\d{4})/)[1];return {ok:true,status:200,text:async()=>`<feed><opensearch:totalResults xmlns:opensearch="x">${yr==='2025'?120:60}</opensearch:totalResults></feed>`}}
    if(u.hostname==='api.github.com'){const yr=u.searchParams.get('q').match(/created:(\d{4})/)[1];return {ok:true,status:200,json:async()=>({total_count:yr==='2025'?500:300,incomplete_results:false})}}
    if(u.hostname==='openapi.naver.com'||u.hostname==='naverapihub.apigw.ntruss.com'){assert.equal(init.method,'POST');assert.equal(init.headers['x-naver-client-id']||init.headers['x-ncp-apigw-api-key-id'],'nid');const b=JSON.parse(init.body);
      if(u.pathname==='/v1/datalab/search'||u.pathname==='/search-trend/v1/search'){const data=[];for(let t=Date.parse(b.startDate),i=0;t<=Date.parse(b.endDate);t+=86400000,i++)if(i%9)data.push({period:new Date(t).toISOString().slice(0,10),ratio:(Date.parse(b.endDate)-t)<28*86400000?80:40});return {ok:true,status:200,json:async()=>({results:[{title:b.keywordGroups[0].groupName,data}]})}}
      return {ok:true,status:200,json:async()=>({results:b.category.map((c,k)=>{const data=[];for(let t=Date.parse(b.startDate);t<=Date.parse(b.endDate);t+=86400000)data.push({period:new Date(t).toISOString().slice(0,10),ratio:(Date.parse(b.endDate)-t)<28*86400000?10+k:10});return {title:c.name,data}})})}}
    if(u.hostname==='api.openalex.org'){return {ok:true,status:200,json:async()=>({meta:{cost_usd:0.001},group_by:[{key:'2026',count:900},{key:'2025',count:800},{key:'2024',count:400}]})}}
    throw new Error('unexpected host '+u.hostname);
  };
}

test('only /trend paths are claimed; slug registered and routed with the common shell',()=>{
  assert.equal(isTrendPath('/trend'),true);assert.equal(isTrendPath('/trend/api/signal'),true);assert.equal(isTrendPath('/trends'),false);
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('trend'));assert.equal(trafficSiteIdForVisit('ekodi.kr','trend'),'trend');
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.match(router,/isTrendPath\(url\.pathname\)\)\{const trend=await routeTrend\(request,env,ctx\);return injectEkodiShell\(trend,'ekodi','public'\)/);
});

test('page: direct path (no redirect), tabs, scope selector, strict CSP, no inline script',async()=>{
  const res=await routeTrend(req('/trend'));assert.equal(res.status,200);assert.match(res.headers.get('content-security-policy'),/script-src 'self'/);
  const html=await res.text();for(const t of TREND_TABS)assert.ok(html.includes(t.ko));
  for(const s of ['세계','대한민국','무안'])assert.ok(html.includes(s));
  assert.match(html,/<link rel="canonical" href="https:\/\/ekodi\.kr\/trend">/);assert.doesNotMatch(html,/onclick=|<script>(?!<\/)/);
  assert.equal((await routeTrend(req('/trend/'))).status,308);assert.equal((await routeTrend(req('/trend/x'))).status,404);
  assert.equal((await routeTrend(req('/trend',{method:'POST'}))).status,405);assert.equal(await routeTrend(req('/x')),null);
});

test('assets served and client script parses',async()=>{
  assert.equal(await (await routeTrend(req('/trend/app.js'))).text(),TREND_JS);assert.doesNotThrow(()=>new Function(TREND_JS));
  assert.equal(await (await routeTrend(req('/trend/app.css'))).text(),TREND_CSS);
});

test('catalog: 12 domain modules, 2 topics each, honest source modes',async()=>{
  const c=await (await routeTrend(req('/trend/api/catalog'))).json();
  assert.equal(c.domains.length,12);for(const d of TREND_DOMAINS)assert.equal(TREND_WATCHLIST.filter(t=>t.domain===d.id).length,2,d.id);
  assert.deepEqual(c.sources.filter(s=>s.mode==='live_adapter').map(s=>s.id).sort(),['arxiv','gdelt-doc','github','openalex','wikipedia-pageviews','world-bank']);
  assert.equal(c.sources.find(s=>s.id==='mss').mode,'linked_service');
  const keyed=await (await routeTrend(req('/trend/api/catalog'),{NAVER_DATALAB_CLIENT_ID:'a',NAVER_DATALAB_CLIENT_SECRET:'b'})).json();
  assert.equal(keyed.sources.find(s=>s.id==='naver-datalab').mode,'live_adapter');assert.equal(keyed.sources.find(s=>s.id==='naver-shopping-insight').mode,'live_adapter');
  assert.equal(c.sources.find(s=>s.id==='google-trends').mode,'no_official_api');assert.equal(c.sources.find(s=>s.id==='naver-datalab').mode,'credential_required');
  assert.equal(c.eti.weightsSource,'default');
  const admin=await (await routeTrend(req('/trend/api/catalog'),{TREND_ETI_WEIGHTS:'{"interest":1}'})).json();assert.equal(admin.eti.weightsSource,'default');
  assert.ok(new Set(TREND_SOURCES.map(s=>s.id)).size===TREND_SOURCES.length);
});

test('signal (light): Wikipedia only, separated blocks, provenance, zero days filled',async()=>{
  resetTrendStateForTest();const calls=[];
  const res=await routeTrend(req('/trend/api/signal?topic=humanoid'),{},null,{fetchImpl:fakeUpstream(calls),now:()=>NOW});
  assert.equal(res.status,200);const {signal}=await res.json();
  assert.equal(calls.length,4);assert.ok(calls.every(u=>!/gdelt|openalex/.test(u)));
  assert.equal(signal.observed.kind,'observed');assert.equal(signal.interpretation.kind,'ekodi_interpretation');assert.equal(signal.forecast.kind,'statistical_forecast');
  assert.equal(signal.resolved.ko,'휴머노이드');assert.equal(signal.provenance.length,2);assert.match(signal.provenance[0].url,/^https:\/\/pageviews\.wmcloud\.org\//);
  assert.ok(signal.interpretation.eti>0&&signal.interpretation.eti<=100);assert.equal(signal.interpretation.dimensions.find(d=>d.id==='social').score,null);
  assert.equal(signal.strategy.basis,'rule_based');assert.equal(signal.relatedStats.url,'/stats');
  const k=await (await routeTrend(req('/trend/api/signal?topic=humanoid&scope=korea'),{},null,{fetchImpl:fakeUpstream([]),now:()=>NOW})).json();
  assert.equal(k.signal.provenance.length,1);assert.equal(k.signal.observed.attentionWeekly.en,null);
});

test('signal (deep): news + research added; free text query validated',async()=>{
  resetTrendStateForTest();const calls=[];
  const {signal}=await (await routeTrend(req('/trend/api/signal?q='+encodeURIComponent('humanoid robot')+'&deep=1'),{},null,{fetchImpl:fakeUpstream(calls),now:()=>NOW})).json();
  assert.ok(calls.some(u=>u.includes('api.gdeltproject.org'))&&calls.some(u=>u.includes('api.openalex.org')));
  assert.ok(signal.interpretation.dimensions.find(d=>d.id==='social').score>50);assert.ok(signal.interpretation.dimensions.find(d=>d.id==='industrial').score>50);
  assert.equal(signal.provenance.length,6);assert.deepEqual(signal.observed.preprintsByYear,{2024:60,2025:120});assert.deepEqual(signal.observed.reposByYear,{2024:300,2025:500});
  assert.equal(signal.interpretation.dimensions.find(d=>d.id==='industrial').basis.sources.length,3);
  for(const bad of ['','x'.repeat(61)])assert.equal((await routeTrend(req('/trend/api/signal?q='+bad))).status,400);
  assert.equal((await routeTrend(req('/trend/api/signal?topic=__proto__'))).status,400);
  assert.throws(()=>cleanQuery('  '));assert.equal(cleanQuery('a<script>b'),'a script b');
});

test('failures: no data → no fake numbers; breaker opens; stale copy reused',async()=>{
  resetTrendStateForTest();
  const nf=await routeTrend(req('/trend/api/signal?topic=quantum'),{},null,{fetchImpl:fakeUpstream([],{pvStatus:404}),now:()=>NOW});
  assert.equal(nf.status,404);assert.equal((await nf.json()).error,'no_observed_data');
  resetTrendStateForTest();
  const down=async()=>({ok:false,status:503,json:async()=>({})});
  for(const id of ['quantum','aging','franchise']){const r=await routeTrend(req('/trend/api/signal?topic='+id),{},null,{fetchImpl:down,now:()=>NOW});assert.equal(r.status,503)}
  const h=trendHealth(NOW);assert.equal(h.providers.wikipedia.breakerOpen,true);assert.equal(h.storage.personalDataStored,false);
  resetTrendStateForTest();const url='https://example.invalid/x';
  const ok=async()=>({ok:true,status:200,json:async()=>({v:1})});
  assert.deepEqual((await providerFetch('wikipedia',url,j=>j,{fetchImpl:ok,now:()=>NOW})).data,{v:1});
  const st=await providerFetch('wikipedia',url,j=>j,{fetchImpl:down,now:()=>NOW});assert.equal(st.cache,'stale');
});

test('free-quota lock: OpenAlex daily cap and 429 lock until UTC midnight; never paid overage',async()=>{
  resetTrendStateForTest();let n=0;const ok=async()=>{n++;return {ok:true,status:200,json:async()=>({})}};
  for(let i=0;i<PROVIDERS.openalex.dailyMax+10;i++){await providerFetch('openalex','https://api.openalex.org/works?i='+i,j=>j,{fetchImpl:ok,now:()=>NOW+i*7000})}
  assert.equal(n,PROVIDERS.openalex.dailyMax);
  const h=trendHealth(NOW+1000);assert.equal(h.providers.openalex.locked,true);assert.equal(h.providers.openalex.lockReason,'free_quota_locked');assert.equal(h.providers.openalex.paidOverageAllowed,false);
  assert.equal(h.providers.openalex.lockedUntil,'2026-12-06T00:00:00.000Z');
  resetTrendStateForTest();const tooMany=async()=>({ok:false,status:429,json:async()=>({})});
  await providerFetch('openalex','https://api.openalex.org/works?z',j=>j,{fetchImpl:tooMany,now:()=>NOW});
  assert.equal(trendHealth(NOW).providers.openalex.lockReason,'free_quota_locked');
  resetTrendStateForTest();n=0;await providerFetch('gdelt','https://a/1',j=>j,{fetchImpl:ok,now:()=>NOW});await providerFetch('gdelt','https://a/2',j=>j,{fetchImpl:ok,now:()=>NOW+100});assert.equal(n,1);
});

test('adapters: fixed hosts, encoded input, normalizers',()=>{
  const pr=pageviewsRequest('A B/C','ko',{now:new Date(NOW),days:10});assert.match(pr.url,/^https:\/\/wikimedia\.org\/api\/rest_v1\/metrics\/pageviews\/per-article\/ko\.wikipedia\.org\/all-access\/user\/A_B%2FC\/daily\/2026112500\/2026120400$/);
  const pv=normalizePageviews({items:[{timestamp:'2026112500',views:3}]},pr);assert.equal(pv.length,10);assert.equal(pv[0].value,3);assert.equal(pv[1].value,0);
  assert.equal(new URL(wikiResolveRequest('x&action=delete','ko').url).searchParams.get('action'),'query');
  assert.throws(()=>wikiResolveRequest('x','fr'));
  assert.deepEqual(normalizeGdelt({timeline:[{data:[{date:'20261201T000000Z',value:5,norm:1000}]}]}),[{date:'2026-12-01',value:5000,count:5}]);
  assert.deepEqual(normalizeGdelt({}),[]);assert.throws(()=>normalizeGdelt({timeline:'x'}));
  assert.deepEqual(normalizeOpenalex({meta:{cost_usd:0.001},group_by:[{key:'2025',count:3}]}).years,{2025:3});
  assert.ok(!openalexRequest('x',{now:new Date(NOW)}).url.includes('api_key'));assert.ok(openalexRequest('x',{now:new Date(NOW),apiKey:'k'}).url.includes('api_key=k'));
});

test('breaker open after isolate restart: last-good copy from Cache API is served (no bare upstream_circuit_open)',async()=>{
  const store=new Map();const prev=globalThis.caches;
  globalThis.caches={default:{match:async k=>store.has(k)?new Response(store.get(k)):undefined,put:async(k,r)=>{store.set(typeof k==='string'?k:k.url,await r.text())}}};
  try{
    resetTrendStateForTest();const url='https://example.invalid/lg';
    const ok=async()=>({ok:true,status:200,json:async()=>({v:7})});const down=async()=>({ok:false,status:503,json:async()=>({})});
    assert.deepEqual((await providerFetch('wikipedia',url,j=>j,{fetchImpl:ok,now:()=>NOW})).data,{v:7});
    await new Promise(r=>setTimeout(r,10));
    for(const k of [...store.keys()])if(!k.includes('lastgood=1'))store.delete(k);
    resetTrendStateForTest();
    for(let i=0;i<3;i++)await providerFetch('wikipedia','https://example.invalid/other'+i,j=>j,{fetchImpl:down,now:()=>NOW});
    assert.equal(trendHealth(NOW).providers.wikipedia.breakerOpen,true);
    const r=await providerFetch('wikipedia',url,j=>j,{fetchImpl:down,now:()=>NOW});
    assert.equal(r.cache,'stale');assert.equal(r.reason,'upstream_circuit_open');assert.deepEqual(r.data,{v:7});
  }finally{globalThis.caches=prev;resetTrendStateForTest()}
});

test('trend client retries transient errors and offers a retry button',()=>{
  assert.match(TREND_JS,/attempt<3/);assert.match(TREND_JS,/trRetry/);
});

test('Naver DataLab: off without key, joins velocity when configured; shopping endpoint honest',async()=>{
  resetTrendStateForTest();const env={NAVER_DATALAB_CLIENT_ID:'nid',NAVER_DATALAB_CLIENT_SECRET:'nsec'};
  const off=await (await routeTrend(req('/trend/api/signal?topic=aging'),{},null,{fetchImpl:fakeUpstream([]),now:()=>NOW})).json();
  assert.ok(!off.signal.provenance.some(p=>p.source==='naver-datalab'));
  const calls=[];const on=await (await routeTrend(req('/trend/api/signal?topic=aging'),env,null,{fetchImpl:fakeUpstream(calls),now:()=>NOW})).json();
  assert.ok(calls.some(u=>u==='https://openapi.naver.com/v1/datalab/search'));
  const p=on.signal.provenance.find(x=>x.source==='naver-datalab');assert.ok(p);assert.match(p.label,/고령화/);
  const v=on.signal.interpretation.dimensions.find(d=>d.id==='velocity');assert.ok(v.basis.naverChange28d>0.5);assert.ok(on.signal.observed.naverWeekly.length>0);
  assert.equal((await routeTrend(req('/trend/api/shopping'))).status,503);
  const sh=await (await routeTrend(req('/trend/api/shopping'),env,null,{fetchImpl:fakeUpstream([]),now:()=>NOW})).json();
  assert.equal(sh.ok,true);assert.equal(sh.categories.length,10);assert.equal(sh.kind,'observed');assert.match(sh.note,/28일/);
  assert.ok(sh.categories.every(c=>Number.isFinite(c.change28d)));
});

test('daily research snapshot (R2) supplies news/research/preprints for watchlist topics; stale snapshot ignored',async()=>{
  const news=Array.from({length:92},(_,i)=>({date:new Date(NOW-(92-i)*86400000).toISOString().slice(0,10),value:i>63?20:10,count:i}));
  const snap=at=>({schema:'ekodi-trend-research-snapshot/1',generatedAt:new Date(at).toISOString(),topics:{humanoid:{phrase:'Humanoid robot',news,newsUrl:'https://api.gdeltproject.org/x',preprints:{2024:40,2025:80},preprintsUrl:'https://arxiv.org/search/?q',research:{2024:100,2025:300},researchUrl:'https://openalex.org/works?q'}}});
  const bucket=v=>({get:async k=>{assert.equal(k,SNAPSHOT_KEY);return {json:async()=>v}}});
  resetTrendStateForTest();resetTrendSnapshotForTest();const calls=[];
  const {signal}=await (await routeTrend(req('/trend/api/signal?topic=humanoid&deep=1'),{TREND_SNAPSHOTS:bucket(snap(NOW-3600e3))},null,{fetchImpl:fakeUpstream(calls),now:()=>NOW})).json();
  assert.ok(!calls.some(u=>/gdeltproject|arxiv|openalex/.test(u)));assert.ok(calls.some(u=>u.includes('api.github.com')));
  for(const id of ['gdelt-doc','openalex','arxiv'])assert.equal(signal.provenance.find(p=>p.source===id).cache,'snapshot');
  assert.match(signal.provenance.find(p=>p.source==='gdelt-doc').label,/에코디 일일 수집/);
  assert.ok(signal.interpretation.dimensions.find(d=>d.id==='social').score>50);assert.equal(signal.interpretation.dimensions.find(d=>d.id==='industrial').basis.sources.length,3);
  // light mode also benefits (no extra upstream calls)
  resetTrendStateForTest();resetTrendSnapshotForTest();
  const light=await (await routeTrend(req('/trend/api/signal?topic=humanoid'),{TREND_SNAPSHOTS:bucket(snap(NOW-3600e3))},null,{fetchImpl:fakeUpstream([]),now:()=>NOW})).json();
  assert.ok(light.signal.provenance.some(p=>p.cache==='snapshot'));
  resetTrendStateForTest();resetTrendSnapshotForTest();const c2=[];
  const old=await (await routeTrend(req('/trend/api/signal?topic=humanoid&deep=1'),{TREND_SNAPSHOTS:bucket(snap(NOW-80*3600e3))},null,{fetchImpl:fakeUpstream(c2),now:()=>NOW})).json();
  assert.ok(!old.signal.provenance.some(p=>p.cache==='snapshot'));assert.ok(c2.some(u=>u.includes('gdeltproject')));
});

test('daily brief: served from snapshot with default weights, hidden when admin weights or stale', async()=>{
  const brief={schema:'ekodi-trend-brief/1',weights:'default',briefs:{humanoid:{eti:61.2,lifecycle:'growth',change28d:0.3}},evaluation:{status:'no_prior_forecast',checks:[]}};
  const bucket=at=>({get:async()=>({json:async()=>({schema:'ekodi-trend-research-snapshot/1',generatedAt:new Date(at).toISOString(),topics:{},brief})})});
  resetTrendSnapshotForTest();
  const ok=await (await routeTrend(req('/trend/api/brief'),{TREND_SNAPSHOTS:bucket(NOW-3600e3)},null,{now:()=>NOW})).json();
  assert.equal(ok.ok,true);assert.equal(ok.kind,'daily_brief');assert.equal(ok.briefs.humanoid.eti,61.2);
  assert.equal((await routeTrend(req('/trend/api/brief'),{TREND_SNAPSHOTS:bucket(NOW-3600e3),TREND_ETI_WEIGHTS:'{}'},null,{now:()=>NOW})).status,409);
  resetTrendSnapshotForTest();assert.equal((await routeTrend(req('/trend/api/brief'),{TREND_SNAPSHOTS:bucket(NOW-100*3600e3)},null,{now:()=>NOW})).status,503);
  resetTrendSnapshotForTest();assert.equal((await routeTrend(req('/trend/api/brief'),{},null,{now:()=>NOW})).status,503);
  assert.ok(TREND_TABS.some(t=>t.id==='report'));
});

test('NAVER API HUB keys take precedence and use the HUB host and headers',async()=>{
  resetTrendStateForTest();resetTrendSnapshotForTest();const calls=[];
  const r=await (await routeTrend(req('/trend/api/signal?topic=aging&scope=korea'),{NAVER_API_HUB_CLIENT_ID:'nid',NAVER_API_HUB_CLIENT_SECRET:'s',NAVER_DATALAB_CLIENT_ID:'x',NAVER_DATALAB_CLIENT_SECRET:'y'},null,{fetchImpl:fakeUpstream(calls),now:()=>NOW})).json();
  assert.ok(calls.includes('https://naverapihub.apigw.ntruss.com/search-trend/v1/search'));assert.ok(!calls.some(u=>u.includes('openapi.naver.com')));
  assert.ok(r.signal.provenance.some(p=>p.source==='naver-datalab'));
  const sh=await (await routeTrend(req('/trend/api/shopping'),{NAVER_API_HUB_CLIENT_ID:'nid',NAVER_API_HUB_CLIENT_SECRET:'s'},null,{fetchImpl:fakeUpstream(calls),now:()=>NOW})).json();
  assert.equal(sh.ok,true);assert.ok(calls.includes('https://naverapihub.apigw.ntruss.com/shopping/v1/categories'));
  const cat=await (await routeTrend(req('/trend/api/catalog'),{NAVER_API_HUB_CLIENT_ID:'a',NAVER_API_HUB_CLIENT_SECRET:'b'})).json();
  assert.equal(cat.sources.find(s=>s.id==='naver-datalab').mode,'live_adapter');
});

test('catalog badge follows the last daily run: GDELT all-429 shows upstream_limited, OpenAlex shows success count',async()=>{
  resetTrendSnapshotForTest();
  const snap={schema:'ekodi-trend-research-snapshot/1',generatedAt:new Date(NOW-3600e3).toISOString(),topics:{a:{newsError:'http_429',research:{2025:1}},b:{newsError:'http_429',research:{2025:2}}}};
  const c=await (await routeTrend(req('/trend/api/catalog'),{TREND_SNAPSHOTS:{get:async()=>({json:async()=>snap})}},null,{now:()=>NOW})).json();
  const g=c.sources.find(s=>s.id==='gdelt-doc');assert.equal(g.mode,'upstream_limited');assert.match(g.note,/원출처가 대부분 응답하지 않음.*0\/2개 주제 성공/);
  const o=c.sources.find(s=>s.id==='openalex');assert.equal(o.mode,'live_adapter');assert.match(o.note,/2\/2개 주제 성공/);
  assert.match(TREND_JS,/upstream_limited/);
});

test('catalog never shows a source as live when it answered for fewer than half the topics (GDELT 1/3)',async()=>{
  resetTrendSnapshotForTest();
  const snap={schema:'ekodi-trend-research-snapshot/1',generatedAt:new Date(NOW-3600e3).toISOString(),topics:{a:{news:[{date:'2026-12-01',value:1}],research:{2025:1}},b:{newsError:'http_429',research:{2025:1}},c:{newsError:'fetch failed',research:{2025:1}}}};
  const c=await (await routeTrend(req('/trend/api/catalog'),{TREND_SNAPSHOTS:{get:async()=>({json:async()=>snap})}},null,{now:()=>NOW})).json();
  const g=c.sources.find(s=>s.id==='gdelt-doc');assert.equal(g.mode,'upstream_limited');assert.match(g.note,/1\/3개 주제 성공/);
  assert.equal(c.sources.find(s=>s.id==='openalex').mode,'live_adapter');
});

test('우리 지역: KOSIS·SGIS·ECOS appear as EKODI-statistics links only when their keys exist; client reads /stats APIs',async()=>{
  const off=await (await routeTrend(req('/trend/api/catalog'))).json();
  for(const id of ['kosis','ecos','sgis'])assert.equal(off.sources.find(s=>s.id===id).mode,'credential_required');
  const on=await (await routeTrend(req('/trend/api/catalog'),{KOSIS_API_KEY:'k',ECOS_API_KEY:'e',SGIS_CONSUMER_KEY:'a',SGIS_CONSUMER_SECRET:'b'})).json();
  for(const id of ['kosis','ecos','sgis'])assert.equal(on.sources.find(s=>s.id===id).mode,'linked_service');
  for(const p of ['/stats/api/kosis/population?','/stats/api/sgis/local?sigungu=','/stats/api/ecos/indicators?months=13'])assert.ok(TREND_JS.includes(p),p);
  assert.match(TREND_JS,/규칙 기반, AI 해석 아님/);assert.match(TREND_JS,/보합/);
});

test('world areas use their languages (northern Europe → sv/no/da/fi Wikipedia); invalid area falls back; Korea areas listed with KOSIS names',async()=>{
  resetTrendStateForTest();resetTrendSnapshotForTest();const calls=[];
  const {signal}=await (await routeTrend(req('/trend/api/signal?topic=humanoid&area=northeu'),{},null,{fetchImpl:fakeUpstream(calls),now:()=>NOW})).json();
  assert.equal(signal.area,'northeu');assert.deepEqual(signal.areaLangs,['sv','no','da','fi']);
  assert.ok(calls.some(u=>u.includes('/sv.wikipedia.org/'))&&calls.some(u=>u.includes('/fi.wikipedia.org/')));
  assert.ok(!calls.some(u=>u.includes('/ko.wikipedia.org/all-access')));
  assert.equal(signal.resolved.sv,'Humanoid robot SV');assert.ok(signal.observed.attentionWeekly.sv.length>0);
  assert.ok(signal.provenance.every(p=>/^(sv|fi)\.wikipedia/.test(p.label)));
  const bad=await (await routeTrend(req('/trend/api/signal?topic=humanoid&area=../x'),{},null,{fetchImpl:fakeUpstream([]),now:()=>NOW})).json();assert.equal(bad.signal.area,'all');
  const c=await (await routeTrend(req('/trend/api/catalog'))).json();
  assert.ok(c.areas.world.some(a=>a.id==='sea'&&a.langs.includes('vi')));assert.ok(c.areas.korea.some(a=>a.ko==='경상도'&&a.provinces.includes('경상남도')));
  const html=await (await routeTrend(req('/trend'))).text();assert.match(html,/data-scope="region"[^>]*>무안</);assert.doesNotMatch(html,/우리 지역/);
  assert.match(TREND_JS,/closeDetail\(\);render\(\)/);
});
