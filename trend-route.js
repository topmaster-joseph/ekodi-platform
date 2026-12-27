// EKODI TREND (에코디 트렌드) — public page and API at ekodi.kr/trend (2026-12-05).
// Owner request 2026-12-05 ("EKODI TREND 구축 및 실서비스 운영 지시서"). Public trends need no
// login. Every number is an observed value from a connected free source or a deterministic
// engine result (ETI); unconnected sources are labelled 미연동 and never shown as connected.
// Observed data, EKODI interpretation and statistical forecast are separate blocks on screen.
import { TREND_SOURCES, TREND_DOMAINS, TREND_WATCHLIST, TREND_CATALOG_AS_OF, watchlistById } from './trend-foundry/sources.mjs';
import { PROVIDERS, cleanQuery, isHangul, wikiResolveRequest, normalizeWikiResolve, pageviewsRequest, normalizePageviews, gdeltRequest, normalizeGdelt, openalexRequest, normalizeOpenalex, naverCredentials, naverHeaders, naverSearchRequest, normalizeNaverSearch, naverShoppingRequest, normalizeNaverShopping, SHOPPING_CATEGORIES, arxivYearRequest, parseArxivTotal, githubYearRequest, normalizeGithubTotal, wikiLanglinksRequest, normalizeLanglinks } from './trend-foundry/adapters.mjs';
import { WORLD_AREAS, KOREA_AREAS, worldArea } from './trend-foundry/areas.mjs';
import { computeEti, strategyFor, resolveWeights, weekly, ETI_VERSION, DIMENSIONS, LIFECYCLE, DEFAULT_WEIGHTS } from './trend-foundry/eti-engine.mjs';

export const TREND_ROUTE='ekodi-trend';
const PREFIX='/trend';
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
export function isTrendPath(pathname=''){return pathname===PREFIX||pathname.startsWith(PREFIX+'/')}
function headers(type,extra={}){return{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':TREND_ROUTE,'cache-control':'public, max-age=300',...extra}}
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8',{'cache-control':'no-store',...extra})});
const UA='EKODI-Trend/1.0 (+https://ekodi.kr/trend; joseph@ekodi.kr)';

// ---------- provider runtime: cache, stale copy, circuit breaker, window budget, free-quota lock ----------
const BREAKER={threshold:3,openMs:30000,timeoutMs:10000,lastGoodTtlSec:30*86400};
const fresh=()=>({windowStart:0,used:0,day:'',dayUsed:0,failures:0,openUntil:0,lockedUntil:0,lockReason:null,lastSuccessAt:null,lastFailureAt:null,lastError:null,lastGood:new Map()});
const state=Object.fromEntries(Object.keys(PROVIDERS).map(k=>[k,fresh()]));
export function resetTrendStateForTest(){for(const k of Object.keys(state))state[k]=fresh()}
function cacheStore(){try{return globalThis.caches?.default||null}catch{return null}}
async function cacheGet(key){const c=cacheStore();if(!c)return null;try{const hit=await c.match(key);return hit?await hit.json():null}catch{return null}}
function cachePut(key,value,ttl,ctx){const c=cacheStore();if(!c)return;const p=c.put(key,new Response(JSON.stringify(value),{headers:{'content-type':'application/json','cache-control':'public, max-age='+ttl}})).catch(()=>{});try{ctx?.waitUntil?.(p)}catch{}}
const nextUtcMidnight=t=>{const d=new Date(t);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1)};
function take(p,s,t){
  if(t<s.lockedUntil)return s.lockReason||'free_quota_locked';
  if(t-s.windowStart>=p.windowMs){s.windowStart=t;s.used=0}
  if(s.used>=p.maxCallsPerWindow)return 'request_budget_locked';
  const day=new Date(t).toISOString().slice(0,10);if(s.day!==day){s.day=day;s.dayUsed=0}
  if(p.dailyMax!=null&&s.dayUsed>=p.dailyMax){s.lockedUntil=nextUtcMidnight(t);s.lockReason='free_quota_locked';return 'free_quota_locked'}
  s.used++;s.dayUsed++;return null;
}
export async function providerFetch(providerId,url,normalize,{fetchImpl=globalThis.fetch,ctx,now=()=>Date.now(),notFoundValue,method='GET',body=null,headers:extraHeaders={},text=false,accept='application/json'}={}){
  const p=PROVIDERS[providerId],s=state[providerId],key='https://ekodi.kr/__trend_cache/'+providerId+'?u='+encodeURIComponent(url)+(body?'&b='+encodeURIComponent(body):'');
  const cached=await cacheGet(key);if(cached)return {data:cached,cache:'hit'};
  // Last-good copy survives isolate restarts (Cache API, 30 days): an upstream outage shows the last observed values, never a bare error.
  const lastGoodKey=key+'&lastgood=1';
  const memKey=body?url+'#'+body:url;const t=now(),stale=s.lastGood.get(memKey)??await cacheGet(lastGoodKey);
  if(t<s.openUntil){if(stale)return {data:stale,cache:'stale',reason:'upstream_circuit_open'};return {data:null,error:'upstream_circuit_open'}}
  const blocked=take(p,s,t);if(blocked){if(stale)return {data:stale,cache:'stale',reason:blocked};return {data:null,error:blocked}}
  try{
    const init={method,redirect:'manual',headers:{accept,'user-agent':UA,'api-user-agent':UA,...extraHeaders},signal:AbortSignal.timeout(p.timeoutMs||BREAKER.timeoutMs)};if(body){init.body=body;init.headers['content-type']='application/json'}
    const res=await fetchImpl(url,init);
    if(res.status===404&&notFoundValue!==undefined){s.failures=0;return {data:notFoundValue,cache:'miss'}}
    if(res.status===403&&providerId==='github'){s.lockedUntil=t+60000;s.lockReason='upstream_rate_limited';throw new Error('upstream_http_403')}
    if(res.status===429){s.lockedUntil=providerId==='openalex'?nextUtcMidnight(t):t+60000;s.lockReason=providerId==='openalex'?'free_quota_locked':'upstream_rate_limited';throw new Error('upstream_http_429')}
    if(res.status>=300&&res.status<400)throw new Error('upstream_redirect_refused');
    if(!res.ok)throw new Error('upstream_http_'+res.status);
    const data=normalize(text?await res.text():await res.json());
    s.failures=0;s.lastSuccessAt=new Date(t).toISOString();s.lastGood.set(memKey,data);if(s.lastGood.size>300)s.lastGood.delete(s.lastGood.keys().next().value);
    cachePut(key,data,p.ttl,ctx);cachePut(lastGoodKey,data,BREAKER.lastGoodTtlSec,ctx);return {data,cache:'miss'};
  }catch(error){
    s.failures++;s.lastFailureAt=new Date(t).toISOString();s.lastError=String(error?.message||error).slice(0,120);
    if(s.failures>=BREAKER.threshold)s.openUntil=t+BREAKER.openMs;
    if(stale)return {data:stale,cache:'stale',reason:'upstream_failed'};
    return {data:null,error:'upstream_unavailable',detail:s.lastError};
  }
}
export function trendHealth(now=Date.now(),env={},snapshot=null){const TREND_SOURCES=sourcesWithStatus(env,snapshot);
  return {service:'ekodi-trend',engine:ETI_VERSION,checkedAt:new Date(now).toISOString(),
    sources:{live:TREND_SOURCES.filter(s=>s.mode==='live_adapter').map(s=>s.id),credentialRequired:TREND_SOURCES.filter(s=>s.mode==='credential_required').map(s=>s.id),catalogOnly:TREND_SOURCES.filter(s=>s.mode==='catalog_only').map(s=>s.id),noOfficialApi:TREND_SOURCES.filter(s=>s.mode==='no_official_api').map(s=>s.id)},
    providers:Object.fromEntries(Object.entries(PROVIDERS).map(([id,p])=>{const s=state[id];return [id,{costPerCall:p.costPerCall,paidOverageAllowed:false,breakerOpen:now<s.openUntil,locked:now<s.lockedUntil,lockReason:now<s.lockedUntil?s.lockReason:null,lockedUntil:now<s.lockedUntil?new Date(s.lockedUntil).toISOString():null,usedToday:s.day===new Date(now).toISOString().slice(0,10)?s.dayUsed:0,dailyMax:p.dailyMax,consecutiveFailures:s.failures,lastSuccessAt:s.lastSuccessAt,lastFailureAt:s.lastFailureAt,lastError:s.lastError,scope:'per_worker_isolate'}]})),
    storage:{personalDataStored:false,interestsStoredIn:'browser_localStorage'}};
}
// Keyed sources become live only when their credential is actually configured on the Worker.
const has=(e,k)=>typeof e[k]==='string'&&e[k].trim().length>0;
const KEYED={'naver-datalab':e=>!!naverCredentials(e)&&'live_adapter','naver-shopping-insight':e=>!!naverCredentials(e)&&'live_adapter',
  kosis:e=>has(e,'KOSIS_API_KEY')&&'linked_service',ecos:e=>has(e,'ECOS_API_KEY')&&'linked_service',sgis:e=>has(e,'SGIS_CONSUMER_KEY')&&has(e,'SGIS_CONSUMER_SECRET')&&'linked_service'};
// Snapshot-fed sources show what the last daily run actually got (2026-12-09: GDELT was
// labelled 실시간 연동 while every topic returned 429 — a connection badge must reflect data).
const SNAPSHOT_FIELDS={'gdelt-doc':'news','openalex':'research','arxiv':'preprints'};
export function sourcesWithStatus(env={},snapshot=null){
  return TREND_SOURCES.map(s=>{
    if(KEYED[s.id])return {...s,mode:KEYED[s.id](env)||'credential_required'};
    const f=SNAPSHOT_FIELDS[s.id];
    if(f&&snapshot?.topics){const rows=Object.values(snapshot.topics),ok=rows.filter(r=>r[f]&&(!Array.isArray(r[f])||r[f].length)).length;
      // A source that answered for fewer than half the topics is not presented as live.
      if(rows.length&&ok*2<rows.length)return {...s,mode:'upstream_limited',note:s.note+` · 최근 수집(${snapshot.generatedAt.slice(0,10)})에서 원출처가 대부분 응답하지 않음(접속 제한, ${ok}/${rows.length}개 주제 성공) — 매일 자동 재시도`};
      if(rows.length)return {...s,note:s.note+` · 최근 수집 ${ok}/${rows.length}개 주제 성공`};}
    return s;
  });
}
export function trendCatalog(env={},snapshot=null){
  const w=resolveWeights(env.TREND_ETI_WEIGHTS);
  return {areas:{world:WORLD_AREAS,korea:KOREA_AREAS},domains:TREND_DOMAINS,watchlist:TREND_WATCHLIST,sources:sourcesWithStatus(env,snapshot),dimensions:DIMENSIONS,lifecycle:LIFECYCLE,
    eti:{engine:ETI_VERSION,weights:w.weights,weightsSource:w.source,defaultWeights:DEFAULT_WEIGHTS,range:[0,100]},asOf:TREND_CATALOG_AS_OF};
}

// ---------- daily research snapshot (GitHub runner → R2) ----------
export const SNAPSHOT_KEY='trend/research-snapshot.json';
export const SNAPSHOT_MAX_AGE_MS=72*3600*1000;
let snapshotMemo={at:0,value:null};
export function resetTrendSnapshotForTest(){snapshotMemo={at:0,value:null}}
export async function readResearchSnapshot(env={},now=Date.now()){
  if(!env.TREND_SNAPSHOTS?.get)return null;
  if(now-snapshotMemo.at<30*60*1000)return snapshotMemo.value;
  let value=null;
  try{const obj=await env.TREND_SNAPSHOTS.get(SNAPSHOT_KEY);if(obj){const j=await obj.json();if(j?.schema==='ekodi-trend-research-snapshot/1'&&j.topics)value=j}}catch{value=null}
  snapshotMemo={at:now,value};return value;
}
// ---------- signal assembly ----------
export async function buildSignal({topic=null,query=null,scope='world',area='all',deep=false},{env={},fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  const opt={fetchImpl,ctx,now};const t=now();const base=topic||{id:null,domain:null,ko:isHangul(query)?query:null,en:isHangul(query)?null:query,stats:null};
  const notes=[];const provenance=[];
  // 1) resolve Wikipedia articles (ko first for Korean text, en otherwise)
  const primary=base.ko?'ko':'en',reqR=wikiResolveRequest(base[primary],primary);
  const r=await providerFetch('wikipedia',reqR.url,j=>normalizeWikiResolve(j,reqR),opt);
  let titles=r.data||{ko:null,en:null};if(r.error)notes.push('wikipedia_resolve_'+r.error);
  // Watchlist topics carry a curated English phrase; resolve it directly instead of trusting the
  // Korean article's interlanguage link (2026-12-07: '피지컬 AI' linked to a company article).
  if(primary==='ko'&&base.en&&scope!=='korea'){const r2req=wikiResolveRequest(base.en,'en');const r2=await providerFetch('wikipedia',r2req.url,j=>normalizeWikiResolve(j,r2req),opt);if(r2.data?.en)titles={...titles,en:r2.data.en}}
  // 2) attention series — world areas use their languages' Wikipedia editions (proxy, 2026-12-12)
  const attention={};
  const wa=scope==='korea'?null:worldArea(area);const langs=scope==='korea'?['ko']:wa.langs;
  if(langs.some(l=>l!=='ko'&&l!=='en')&&titles.en){const lr=wikiLanglinksRequest(titles.en);const ll=await providerFetch('wikipedia',lr.url,normalizeLanglinks,opt);if(ll.data)titles={...ll.data,...titles,en:titles.en};else notes.push('wikipedia_langlinks_'+ll.error)}
  for(const lang of langs){
    if(!titles[lang])continue;const pr=pageviewsRequest(titles[lang],lang,{now:new Date(t)});
    const pv=await providerFetch('wikipedia',pr.url,j=>normalizePageviews(j,pr),{...opt,notFoundValue:[]});
    if(pv.data?.length){attention[lang]=pv.data;provenance.push({source:'wikipedia-pageviews',label:`${lang}.wikipedia — ${titles[lang]}`,url:pr.sourceUrl,period:`${pr.start}~${pr.end}`,cache:pv.cache,stale:pv.cache==='stale'})}
    else if(pv.error)notes.push(`wikipedia_${lang}_`+pv.error);
  }
  // 2b) Naver DataLab search interest (Korean) when the key is configured
  let search=null;const nc=naverCredentials(env),kw=base.ko||(isHangul(String(query||''))?query:null)||titles.ko;
  if(nc&&kw){const nr=naverSearchRequest(kw,{now:new Date(t),mode:nc.mode});const nv=await providerFetch('naver',nr.url,j=>normalizeNaverSearch(j,nr),{...opt,method:'POST',body:nr.body,headers:naverHeaders(nc)});
    if(nv.data?.length){search={naver:nv.data};provenance.push({source:'naver-datalab',label:'네이버 데이터랩 검색어트렌드 — '+kw,url:nr.sourceUrl,period:`${nr.start}~${nr.end}`,cache:nv.cache,stale:nv.cache==='stale'})}else notes.push('naver_'+nv.error)}
  // 3) deep sources (news, research) on demand only — protects free quotas
  let news=null,research=null,preprints=null,repos=null;const phrase=base.en||titles.en;
  // Watchlist topics use the daily snapshot (collected off-Worker) for news and research;
  // a stale (>72h) or missing snapshot falls back to the live calls below.
  const snap=base.id?await readResearchSnapshot(env,t):null,row=snap&&t-Date.parse(snap.generatedAt)<=SNAPSHOT_MAX_AGE_MS?snap.topics?.[base.id]:null;
  const snapLabel=snap?' · 에코디 일일 수집 '+snap.generatedAt.slice(0,16).replace('T',' ')+' UTC':'';
  if(row){
    if(row.news?.length>=84){news=row.news;provenance.push({source:'gdelt-doc',label:'GDELT — "'+row.phrase+'"'+snapLabel,url:row.newsUrl,period:`${row.news[0].date}~${row.news.at(-1).date}`,cache:'snapshot',stale:false})}else if(row.newsError)notes.push('gdelt_snapshot_'+row.newsError);
    if(row.research){research=row.research;provenance.push({source:'openalex',label:'OpenAlex — "'+row.phrase+'"'+snapLabel,url:row.researchUrl,period:Object.keys(row.research).join(','),cache:'snapshot',stale:false})}else if(row.researchError)notes.push('openalex_snapshot_'+row.researchError);
    if(row.preprints){preprints=row.preprints;provenance.push({source:'arxiv',label:'arXiv — "'+row.phrase+'"'+snapLabel,url:row.preprintsUrl,period:Object.keys(row.preprints).join(','),cache:'snapshot',stale:false})}else if(row.preprintsError)notes.push('arxiv_snapshot_'+row.preprintsError);
  }
  if(deep&&phrase){
    if(!news){const g=gdeltRequest(phrase);const gr=await providerFetch('gdelt',g.url,normalizeGdelt,opt);
    if(gr.data?.length>=84){news=gr.data;provenance.push({source:'gdelt-doc',label:'GDELT — '+g.phrase,url:g.sourceUrl,period:`${gr.data[0].date}~${gr.data.at(-1).date}`,cache:gr.cache,stale:gr.cache==='stale'})}
    else notes.push('gdelt_'+(gr.error||'too_short')+(gr.detail?':'+gr.detail:''));}
    if(!research){const o=openalexRequest(phrase,{now:new Date(t),apiKey:env.OPENALEX_API_KEY||null});const or=await providerFetch('openalex',o.url,normalizeOpenalex,opt);
    if(or.data){research=or.data.years;provenance.push({source:'openalex',label:'OpenAlex — "'+phrase+'"',url:o.sourceUrl,period:Object.keys(research).join(','),cache:or.cache,stale:or.cache==='stale'})}
    else notes.push('openalex_'+or.error+(or.detail?':'+or.detail:''));}
    const y=new Date(t).getUTCFullYear(),sleep=ms=>new Promise(r=>setTimeout(r,ms));
    const yearly=async(id,mk,parse,o2={})=>{const out={};let srcUrl=null;for(const yr of [y-2,y-1]){const rq=mk(phrase,yr);srcUrl=rq.sourceUrl;const r=await providerFetch(id,rq.url,parse,{...opt,...o2});if(r.data==null)return {error:r.error+(r.detail?':'+r.detail:'')};if(id==='arxiv'&&r.cache==='miss'&&yr===y-2)await sleep(3100);out[yr]=typeof r.data==='number'?r.data:r.data.total}return {years:out,url:srcUrl}};
    if(!preprints){const ax=await yearly('arxiv',arxivYearRequest,parseArxivTotal,{text:true,accept:'application/atom+xml'});
    if(ax.years){preprints=ax.years;provenance.push({source:'arxiv',label:'arXiv — "'+phrase+'"',url:ax.url,period:Object.keys(ax.years).join(','),cache:'miss',stale:false})}else notes.push('arxiv_'+ax.error);}
    const gh=await yearly('github',githubYearRequest,normalizeGithubTotal,{accept:'application/vnd.github+json',headers:env.GITHUB_TRENDS_TOKEN?{authorization:'Bearer '+env.GITHUB_TRENDS_TOKEN}:{}});
    if(gh.years){repos=gh.years;provenance.push({source:'github',label:'GitHub 저장소 — "'+phrase+'"',url:gh.url,period:Object.keys(gh.years).join(','),cache:'miss',stale:false})}else notes.push('github_'+gh.error);
  }
  const w=resolveWeights(env.TREND_ETI_WEIGHTS);
  const analysis=computeEti({attention,search,news,research,preprints,repos},{weights:w.weights,now:new Date(t)});
  const weeks=s=>s?weekly(s).slice(-60).map(v=>Math.round(v*10)/10):null;
  return {notes,topic:{id:base.id,domain:base.domain,ko:base.ko,en:base.en,stats:base.stats},resolved:Object.fromEntries(langs.concat(['ko','en']).filter((l,i,a)=>a.indexOf(l)===i&&titles[l]).map(l=>[l,titles[l]])),scope,area:wa?wa.id:'all',areaLangs:langs,deep,
    observed:{kind:'observed',attentionWeekly:{ko:weeks(attention.ko),en:weeks(attention.en),...Object.fromEntries(Object.keys(attention).filter(l=>l!=='ko'&&l!=='en').map(l=>[l,weeks(attention[l])]))},attentionLastDate:Object.values(attention)[0]?.at(-1)?.date||null,newsWeekly:weeks(news),naverWeekly:weeks(search?.naver),researchByYear:research,preprintsByYear:preprints,reposByYear:repos},
    interpretation:{kind:'ekodi_interpretation',engine:analysis.engine,status:analysis.status,eti:analysis.eti,dimensions:analysis.dimensions,reliability:analysis.reliability,uncertainty:analysis.uncertainty,lifecycle:analysis.lifecycle,explanation:analysis.explanation,weightsSource:w.source},
    forecast:{kind:'statistical_forecast',...analysis.forecast},
    strategy:strategyFor(analysis.lifecycle),
    relatedStats:base.stats?{url:'/stats#'+base.stats,label:'에코디통계 관련 공식 지표'}:{url:'/stats',label:'에코디통계'},
    provenance,retrievedAt:new Date(t).toISOString()};
}

export async function routeTrend(request,env={},ctx,{fetchImpl=globalThis.fetch,now}={}){
  const url=new URL(request.url);if(!isTrendPath(url.pathname))return null;
  const path=url.pathname;
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD','cache-control':'no-store'})});
  const head=request.method==='HEAD';
  if(path===PREFIX+'/app.css')return new Response(head?null:TREND_CSS,{headers:headers('text/css; charset=utf-8')});
  if(path===PREFIX+'/app.js')return new Response(head?null:TREND_JS,{headers:headers('text/javascript; charset=utf-8')});
  if(path===PREFIX+'/api/catalog')return json({ok:true,...trendCatalog(env,await readResearchSnapshot(env,(now||Date.now)()))},200,{'cache-control':'public, max-age=600'});
  if(path===PREFIX+'/api/health')return json({ok:true,...trendHealth(Date.now(),env,await readResearchSnapshot(env,(now||Date.now)()))});
  if(path===PREFIX+'/api/brief'){
    // Daily brief computed by the runner with default weights; hidden when admin weights differ.
    const t=(now||Date.now)();const snap=await readResearchSnapshot(env,t);
    if(env.TREND_ETI_WEIGHTS)return json({ok:false,error:'admin_weights_active'},409);
    if(!snap?.brief?.briefs||t-Date.parse(snap.generatedAt)>SNAPSHOT_MAX_AGE_MS)return json({ok:false,error:'brief_unavailable'},503,{'retry-after':'300'});
    return json({ok:true,kind:'daily_brief',generatedAt:snap.generatedAt,weights:snap.brief.weights,briefs:snap.brief.briefs,evaluation:snap.brief.evaluation},200,{'cache-control':'public, max-age=900'});
  }
  if(path===PREFIX+'/api/shopping'){
    const nc=naverCredentials(env);if(!nc)return json({ok:false,error:'credential_required',source:'naver-shopping-insight'},503);
    const t=(now||Date.now)();const out=[];const notes=[];
    for(let i=0;i<SHOPPING_CATEGORIES.length;i+=3){const rq=naverShoppingRequest(SHOPPING_CATEGORIES.slice(i,i+3),{now:new Date(t),mode:nc.mode});
      const r=await providerFetch('naver',rq.url,j=>normalizeNaverShopping(j,rq),{fetchImpl,ctx,now:now||Date.now,method:'POST',body:rq.body,headers:naverHeaders(nc)});
      if(!r.data){notes.push(r.error);continue}
      for(const c of r.data){const v=c.series.map(p=>p.value),n=v.length,m=(a,b)=>v.slice(n-b,n-a).reduce((x,y)=>x+y,0)/(b-a);const prev=m(28,56),rec=m(0,28);out.push({name:c.name,change28d:prev>0?Math.round((rec/prev-1)*1e4)/1e4:null,weekly:weekly(c.series).map(x=>Math.round(x*10)/10),period:`${rq.start}~${rq.end}`,stale:r.cache==='stale'})}}
    if(!out.length)return json({ok:false,error:'no_observed_data',notes},503,{'retry-after':'60'});
    return json({ok:true,kind:'observed',source:'naver-shopping-insight',sourceUrl:'https://datalab.naver.com/shoppingInsight/sCategory.naver',note:'분야별 비율은 같은 요청(최대 3개 분야) 안에서만 비교 가능해, 각 분야의 최근 28일 변화율만 표시합니다.',categories:out,retrievedAt:new Date(t).toISOString(),notes},200,{'cache-control':'public, max-age=900'});
  }
  if(path===PREFIX+'/api/signal'){
    const scope=url.searchParams.get('scope')==='korea'?'korea':'world',deep=url.searchParams.get('deep')==='1';
    const area=scope==='world'&&WORLD_AREAS.some(a=>a.id===url.searchParams.get('area'))?url.searchParams.get('area'):'all';
    let topic=null,query=null;
    if(url.searchParams.has('topic')){topic=watchlistById(String(url.searchParams.get('topic')));if(!topic)return json({ok:false,error:'unknown_topic'},400)}
    else{try{query=cleanQuery(url.searchParams.get('q'))}catch(e){return json({ok:false,error:e.message},400)}}
    const key='https://ekodi.kr/__trend_cache/signal?'+new URLSearchParams({t:topic?.id||'',q:query||'',scope,area,deep:deep?'1':'0',w:String(env.TREND_ETI_WEIGHTS||'')});
    const hit=await cacheGet(key);if(hit)return json({ok:true,cache:'hit',signal:hit},200,{'cache-control':'public, max-age=900'});
    const signal=await buildSignal({topic,query,scope,area,deep},{env,fetchImpl,ctx,now});
    if(!signal.provenance.length)return json({ok:false,error:'no_observed_data',notes:signal.notes,resolved:signal.resolved},signal.notes.some(n=>/unavailable|circuit|locked|rate/.test(n))?503:404,{'retry-after':'60'});
    if(!signal.provenance.some(p=>p.stale))cachePut(key,signal,6*3600,ctx);
    return json({ok:true,cache:'miss',signal},200,{'cache-control':'public, max-age=900'});
  }
  if(path===PREFIX+'/')return new Response(null,{status:308,headers:{location:new URL(PREFIX+url.search,url).toString(),'cache-control':'no-store','x-ekodi-route':TREND_ROUTE}});
  if(path!==PREFIX)return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8',{'cache-control':'no-store'})});
  return new Response(head?null:trendHtml(),{headers:headers('text/html; charset=utf-8',{'content-security-policy':CSP})});
}

const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export const TREND_TABS=Object.freeze([['today','오늘의 트렌드','Today'],['domains','분야별 변화','By field'],['radar','미래 변화 레이더','Future radar'],['opportunity','기회 발굴','Opportunities'],['report','일일 보고서','Daily report'],['mine','나의 관심','My trends'],['method','출처·방법론','Sources & method']].map(([id,ko,en])=>Object.freeze({id,ko,en})));
export function trendHtml(){
  const tabs=TREND_TABS.map((m,i)=>`<button type="button" class="tr-tab" role="tab" data-tab="${m.id}" aria-selected="${i===0}"><span data-ko="${esc(m.ko)}" data-en="${esc(m.en)}">${esc(m.ko)}</span></button>`).join('');
  const rays=Array.from({length:36},(_,i)=>{const a=i*10*Math.PI/180,r=60+((i*37)%50);return `<line x1="160" y1="160" x2="${(160+Math.cos(a)*r).toFixed(1)}" y2="${(160+Math.sin(a)*r).toFixed(1)}"/>`}).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에코디 트렌드 EKODI TREND</title><meta name="description" content="세상의 변화를 읽고, 내일의 가능성을 발견하다. 공개 데이터로 변화를 감지하고 에코디 트렌드 지수(ETI)·생애주기·통계적 전망을 출처와 함께 제공합니다.">
<link rel="canonical" href="https://ekodi.kr/trend"><link rel="stylesheet" href="/trend/app.css"></head><body>
<main class="tr-wrap" id="ekodiTrend">
<header class="tr-hero"><svg class="tr-art" viewBox="0 0 320 320" aria-hidden="true"><circle cx="160" cy="160" r="120"/><circle cx="160" cy="160" r="80"/><circle cx="160" cy="160" r="40"/><g>${rays}</g></svg>
<div class="tr-hero-top"><p class="tr-brand">EKODI <b>TREND</b></p><button type="button" class="tr-lang" id="trLang" aria-label="Language">EN</button></div>
<h1 data-ko="세상의 변화를 읽고, 내일의 가능성을 발견하다" data-en="Read the world's change, discover tomorrow's possibilities">세상의 변화를 읽고, 내일의 가능성을 발견하다</h1>
<form class="tr-search" id="trSearch" role="search"><input id="trQuery" type="search" maxlength="60" autocomplete="off" placeholder="예: 휴머노이드, 탄소 중립, 1인 가구" aria-label="트렌드 검색"><button type="submit" data-ko="분석" data-en="Analyse">분석</button></form>
<div class="tr-scope" role="radiogroup" aria-label="범위"><button type="button" data-scope="world" aria-pressed="true" data-ko="세계" data-en="World">세계</button><button type="button" data-scope="korea" aria-pressed="false" data-ko="대한민국" data-en="Korea">대한민국</button><button type="button" data-scope="region" aria-pressed="false" data-ko="무안" data-en="Muan">무안</button></div>
<div class="tr-areas" id="trAreas" role="radiogroup" aria-label="세부 지역"></div>
</header>
<section class="tr-detail" id="trDetail" aria-live="polite" hidden></section>
<nav class="tr-tabs" role="tablist" aria-label="트렌드 메뉴">${tabs}</nav>
<section class="tr-panel" id="trPanel" aria-live="polite"><p class="tr-muted">불러오는 중…</p></section>
<p class="tr-foot"><span data-ko="관측 데이터·에코디 해석·통계적 예측을 구분해 표시합니다. 가상 수치나 임의 순위를 쓰지 않으며, 자료가 부족하면 '데이터 부족'으로 표시합니다." data-en="Observed data, EKODI interpretation and statistical forecasts are shown separately. No synthetic numbers or arbitrary rankings.">관측 데이터·에코디 해석·통계적 예측을 구분해 표시합니다. 가상 수치나 임의 순위를 쓰지 않으며, 자료가 부족하면 '데이터 부족'으로 표시합니다.</span> <span id="trUpdated"></span></p>
</main><script src="/trend/app.js" defer></script></body></html>`;
}

export const TREND_CSS=`:root{--tr-ink:#0d1626;--tr-sub:#5b6678;--tr-line:#e4e8ef;--tr-bg:#f5f7fa;--tr-accent:#0e7c6b;--tr-gold:#c9a24a;--tr-up:#0e7c6b;--tr-down:#c2410c}
.tr-wrap{max-width:1120px;margin:0 auto;padding:0 16px 56px;font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;color:var(--tr-ink);line-height:1.55}
.tr-hero{position:relative;overflow:hidden;margin:16px 0 14px;padding:28px 24px 22px;border-radius:20px;color:#fff;background:radial-gradient(900px 380px at 85% -10%,rgba(201,162,74,.32),transparent 60%),linear-gradient(140deg,#06121f 0%,#0b2a33 50%,#0e4f4a 100%);box-shadow:0 18px 40px rgba(13,22,38,.2)}
.tr-art{position:absolute;right:-40px;top:-40px;width:320px;height:320px;opacity:.28;pointer-events:none}.tr-art circle{fill:none;stroke:#9fe3d6;stroke-width:.8}.tr-art line{stroke:#c9a24a;stroke-width:1.2}
.tr-hero-top{position:relative;display:flex;justify-content:space-between;align-items:center}
.tr-brand{margin:0;letter-spacing:.16em;font-size:.8rem;opacity:.9}.tr-brand b{color:var(--tr-gold)}
.tr-lang{border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff;border-radius:999px;padding:4px 12px;font-weight:700;cursor:pointer}
.tr-hero h1,#ekodiTrend .tr-hero h1{position:relative;margin:.5em 0 .8em;line-height:1.3;font-size:clamp(1.3rem,3.1vw,2.05rem);font-weight:800;letter-spacing:-.02em;max-width:720px}
.tr-search{position:relative;display:flex;gap:8px;background:#fff;border-radius:14px;padding:6px;max-width:720px}
.tr-search input{flex:1;min-width:0;border:0;outline:0;font-size:1rem;padding:10px 12px;color:var(--tr-ink);background:transparent}
.tr-search button{border:0;border-radius:10px;background:var(--tr-accent);color:#fff;font-weight:700;padding:0 18px;cursor:pointer}
.tr-scope{position:relative;display:inline-flex;gap:4px;margin-top:12px;background:rgba(255,255,255,.12);border-radius:999px;padding:4px}
.tr-areas{position:relative;display:flex;flex-wrap:wrap;gap:4px;margin-top:8px}.tr-areas:empty{display:none}.tr-areas button{border:1px solid rgba(255,255,255,.3);background:transparent;color:#e6f2ef;font:inherit;font-size:.8rem;padding:3px 10px;border-radius:999px;cursor:pointer}.tr-areas button[aria-pressed="true"]{background:#c9a24a;border-color:#c9a24a;color:#0d1626;font-weight:700}
.tr-scope button{border:0;background:transparent;color:#fff;font:inherit;font-size:.9rem;padding:5px 14px;border-radius:999px;cursor:pointer}.tr-scope button[aria-pressed="true"]{background:#fff;color:var(--tr-ink);font-weight:700}
.tr-tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 12px;padding-bottom:2px;scrollbar-width:thin}
.tr-tab{flex:0 0 auto;border:1px solid var(--tr-line);background:#fff;border-radius:999px;padding:8px 14px;font:inherit;font-size:.92rem;font-weight:600;color:var(--tr-ink);cursor:pointer}
.tr-tab[aria-selected="true"]{background:var(--tr-ink);color:#fff;border-color:var(--tr-ink)}
.tr-panel,.tr-detail{background:#fff;border:1px solid var(--tr-line);border-radius:16px;padding:18px;min-height:200px}.tr-detail{margin:0 0 14px}
.tr-rank{list-style:none;margin:0;padding:0}.tr-rank li{display:grid;grid-template-columns:28px 1fr auto;gap:10px;align-items:center;border-bottom:1px solid var(--tr-line);padding:10px 2px}
button.tr-name{border:0;background:none;font:inherit;font-weight:700;text-align:left;color:var(--tr-ink);cursor:pointer;padding:0}button.tr-name:hover{color:var(--tr-accent);text-decoration:underline}.tr-rank .tr-n{color:var(--tr-gold);font-weight:800;font-size:.85rem}
.tr-score{font-variant-numeric:tabular-nums;font-weight:800;font-size:1.05rem;text-align:right}.tr-score small{display:block;font-weight:600;font-size:.74rem;color:var(--tr-sub)}
.tr-up{color:var(--tr-up)}.tr-down{color:var(--tr-down)}.tr-meta{font-size:.8rem;color:var(--tr-sub)}
.tr-sub{display:inline-flex;border:1px solid var(--tr-line);border-radius:10px;overflow:hidden;margin:0 0 10px}.tr-sub button{border:0;background:#fff;padding:7px 12px;font:inherit;font-size:.88rem;cursor:pointer}.tr-sub button[aria-pressed="true"]{background:var(--tr-ink);color:#fff}
.tr-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 12px}.tr-chip{border:1px solid var(--tr-line);background:var(--tr-bg);border-radius:999px;padding:5px 11px;font:inherit;font-size:.86rem;cursor:pointer}.tr-chip[aria-pressed="true"]{background:var(--tr-accent);border-color:var(--tr-accent);color:#fff}
.tr-block{border-top:1px solid var(--tr-line);padding-top:12px;margin-top:12px}.tr-block h3{margin:0 0 6px;font-size:1rem}
.tr-kind{display:inline-block;font-size:.72rem;font-weight:800;border-radius:6px;padding:1px 7px;margin-right:6px;vertical-align:middle}.k-obs{background:#e0f2fe;color:#075985}.k-int{background:#ecfdf5;color:#065f46}.k-fc{background:#fef3c7;color:#92400e}.k-rule{background:#f1f5f9;color:#334155}
.tr-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.tr-chart{width:100%;height:auto;display:block}.tr-chart text{font-size:11px;fill:#5b6678}
.tr-eti{font-size:2.4rem;font-weight:900;letter-spacing:-.03em;line-height:1}.tr-eti small{font-size:.9rem;color:var(--tr-sub);font-weight:600}
.tr-table{overflow-x:auto}.tr-table table{border-collapse:collapse;width:100%;font-size:.88rem}.tr-table th,.tr-table td{border-bottom:1px solid var(--tr-line);padding:6px 8px;text-align:left;vertical-align:top}.tr-table thead th{background:var(--tr-bg)}
.tr-source{margin-top:12px;padding:12px;border-left:3px solid var(--tr-gold);background:#fbf8f0;border-radius:8px;font-size:.82rem;color:var(--tr-sub)}.tr-source a{color:var(--tr-accent);word-break:break-all}
.tr-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.74rem;font-weight:700}.b-live{background:#dcfce7;color:#166534}.b-key{background:#fef3c7;color:#92400e}.b-cat{background:#eef2f8;color:#475569}.b-no{background:#fee2e2;color:#991b1b}
.tr-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}.tr-list li{border:1px solid var(--tr-line);border-radius:10px;padding:10px;font-size:.88rem}
.tr-btn{border:0;border-radius:10px;background:var(--tr-ink);color:#fff;font:inherit;font-weight:700;padding:8px 13px;cursor:pointer}.tr-btn.alt{background:#eef2f8;color:var(--tr-ink)}
.tr-head{display:flex;justify-content:space-between;align-items:center;gap:8px}.tr-head h2{margin:0;font-size:1.3rem}.tr-key.c0{color:#0e7c6b}.tr-key.c1{color:#c9a24a}.tr-key.c2{color:#1f5eff}.tr-key.c3{color:#03a94d}.tr-key.c4{color:#7c3aed}.tr-key.c5{color:#db2777}.tr-key.c6{color:#0891b2}.tr-key.c7{color:#65a30d}.tr-hl{background:#fbf3dc}
.tr-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-top:10px}
.tr-retry{margin-top:8px;padding:8px 14px;border:1px solid #d6dbe4;border-radius:10px;background:#fff;font:inherit;cursor:pointer}.tr-alert{padding:10px 12px;border-radius:10px;background:#fff4f2;color:#9a2b16;font-size:.9rem}.tr-muted{color:var(--tr-sub);font-size:.88rem}.tr-foot{color:var(--tr-sub);font-size:.8rem;margin:14px 2px}
@media (max-width:720px){.tr-grid{grid-template-columns:1fr}#ekodiTrend.tr-wrap{padding:0 6px 40px;line-height:1.4}#ekodiTrend .tr-hero{margin:8px 0 10px;padding:14px 12px 12px;border-radius:14px}#ekodiTrend .tr-hero h1{font-size:1.25rem;line-height:1.3;margin:.35em 0 .55em}.tr-search{padding:4px}.tr-search input{padding:8px 10px;font-size:.95rem}.tr-search button{padding:0 14px}.tr-scope{margin-top:8px;padding:3px}.tr-scope button{padding:4px 11px;font-size:.85rem}.tr-art{width:180px;height:180px;right:-60px;top:-50px}
.tr-tabs{gap:4px;margin:0 0 8px}.tr-tab{padding:6px 11px;font-size:.86rem}.tr-panel,.tr-detail{padding:10px;border-radius:12px}
.tr-chips{gap:4px;margin:0 0 8px}.tr-chip{padding:4px 9px;font-size:.82rem}.tr-rank li{grid-template-columns:22px 1fr auto;gap:6px;padding:7px 0}.tr-block{padding-top:8px;margin-top:8px}.tr-table th,.tr-table td{padding:4px 5px}.tr-foot{margin:8px 2px}}
/* 2026-12-11 owner (mobile screenshot): '좌우 여백 및 줄간격 줄여줘' — compact phone layout. */
@media print{.tr-hero,.tr-tabs,.tr-panel,.tr-row{display:none!important}.tr-detail{border:0}body.tr-print-report .tr-panel{display:block!important;border:0}body.tr-print-report .tr-detail{display:none!important}}`;

export const TREND_JS=`(()=>{'use strict';
const $=id=>document.getElementById(id);let C=null,lang='ko',tab='today',scope='world',wArea='all',kArea='all',sub='top',domain='world',current=null;const S=new Map();
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const L=(ko,en)=>lang==='en'?en:ko;const tName=t=>lang==='en'?t.en:t.ko;
const lcName=id=>{const l=C.lifecycle.find(x=>x.id===id);return l?L(l.ko,l.en):id};
function applyLang(){document.documentElement.lang=lang;document.querySelectorAll('[data-ko]').forEach(n=>{n.textContent=n.dataset[lang]});$('trLang').textContent=lang==='ko'?'EN':'한';$('trQuery').placeholder=L('예: 휴머노이드, 탄소 중립, 1인 가구','e.g. humanoid robot, carbon neutrality')}
async function api(p){const r=await fetch(p,{headers:{accept:'application/json'}});const j=await r.json().catch(()=>({ok:false,error:'http_'+r.status}));if(!j.ok)throw Object.assign(new Error(j.error||'error'),{status:r.status});return j}
let BRIEF=null;
function briefSignal(id){const b=BRIEF&&BRIEF.briefs[id];if(!b)return null;return {brief:true,interpretation:{eti:b.eti,lifecycle:b.lifecycle,dimensions:[{id:'velocity',basis:{change28dVsPrev28d:b.change28d}}]}}}
async function signal(id){const k=id+'|'+scope+'|'+(scope==='korea'?'':wArea);if(S.has(k))return S.get(k);if(scope!=='korea'&&wArea==='all'){const b=briefSignal(id);if(b){const p=Promise.resolve(b);S.set(k,p);return p}}const p=api('/trend/api/signal?'+new URLSearchParams(scope==='korea'?{topic:id,scope:'korea'}:{topic:id,scope:'world',area:wArea})).then(j=>j.signal).catch(e=>({error:e.message}));S.set(k,p);return p}
const vel=s=>s&&s.interpretation?(s.interpretation.dimensions.find(d=>d.id==='velocity')||{}).basis:null;
function row(t,s,i,mode){const it=s&&s.interpretation;const v=vel(s);const ch=v&&v.change28dVsPrev28d!=null?Math.round(v.change28dVsPrev28d*100):null;
 const score=!s?'<span class="tr-meta">…</span>':s.error?'<span class="tr-meta">'+L('조회 실패','unavailable')+'</span>':it&&it.eti!=null?it.eti.toFixed(1)+'<small>ETI</small>':'<span class="tr-meta">'+L('데이터 부족','insufficient')+'</span>';
 return '<li><span class="tr-n">'+String(i+1).padStart(2,'0')+'</span><div><button type="button" class="tr-name" data-topic="'+t.id+'">'+esc(tName(t))+'</button><div class="tr-meta">'+(it?esc(lcName(it.lifecycle))+' · ':'')+(ch!=null?'<span class="'+(ch>=0?'tr-up':'tr-down')+'">'+(ch>=0?'▲ +':'▼ ')+ch+'%</span> '+L('(28일)','(28d)'):'')+'</div></div><div class="tr-score">'+score+'</div></li>'}
function bindRows(root){root.querySelectorAll('[data-topic]').forEach(b=>b.onclick=()=>openTopic(b.dataset.topic))}
async function rankView(ids,sortFn,filterFn,note){const P=$('trPanel');const topics=ids.map(id=>C.watchlist.find(t=>t.id===id));
 const draw=res=>{let list=topics.map(t=>({t,s:res[t.id]}));if(filterFn)list=list.filter(x=>x.s&&!x.s.error&&filterFn(x.s));list.sort((a,b)=>sortFn(a.s,b.s));
  const done=Object.keys(res).length;P.querySelector('#trRank').innerHTML=list.length?list.map((x,i)=>row(x.t,x.s,i)).join(''):'<li class="tr-muted">'+L('해당하는 주제가 없습니다.','No topics match.')+'</li>';bindRows(P);
  const pr=P.querySelector('#trProg');if(pr)pr.textContent=done<ids.length?L('불러오는 중 ','Loading ')+done+'/'+ids.length:''};
 P.querySelector('#trRankWrap').innerHTML='<p class="tr-muted">'+note+' <span id="trProg"></span></p><ol class="tr-rank" id="trRank"></ol>';
 const res={};let i=0;const token=Symbol();P._tok=token;async function worker(){while(i<ids.length){const id=ids[i++];res[id]=await signal(id);if(P._tok===token&&P.querySelector('#trRank'))draw(res)}}await Promise.all([worker(),worker(),worker(),worker()])}
const byEti=(a,b)=>((b&&b.interpretation&&b.interpretation.eti)??-1)-((a&&a.interpretation&&a.interpretation.eti)??-1);
const byVel=dir=>(a,b)=>dir*(((vel(b)||{}).change28dVsPrev28d??-9)-((vel(a)||{}).change28dVsPrev28d??-9));
function areaObj(){return scope==='korea'?(C.areas.korea.find(a=>a.id===kArea)||C.areas.korea[0]):(C.areas.world.find(a=>a.id===wArea)||C.areas.world[0])}
function scopeNote(){if(scope==='korea')return L('한국어 위키백과 관심도 기준(전국)','Korean Wikipedia attention (national)')+(kArea!=='all'?L(' · 권역별 관심도 공개 API가 없어 순위는 전국 기준',' · ranking is national'):'');const a=areaObj();return a.id==='all'?L('한국어·영어 위키백과 관심도 기준','ko+en Wikipedia attention'):L(esc(a.ko)+' — '+esc(a.note)+' 관심도 기준(언어권 근사, 국가별 값 아님)',esc(a.en)+' — language-edition proxy')}
function render(){const P=$('trPanel');document.querySelectorAll('.tr-tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.tab===tab)));
 const ids=C.watchlist.map(t=>t.id);const base=L('에코디 감시목록 '+ids.length+'개 주제 · ','EKODI watchlist of '+ids.length+' topics · ')+scopeNote();
 if(scope==='region'&&['today','domains','radar','opportunity'].includes(tab)){region(P);return}
 if(scope==='korea'&&kArea!=='all'&&['today','domains','radar','opportunity'].includes(tab))setTimeout(()=>areaStats(P),0);
 if(tab==='today'){P.innerHTML='<div class="tr-sub">'+[['top',L('핵심','Top')],['up',L('급상승','Rising')],['down',L('급하락','Falling')]].map(([k,v])=>'<button type="button" data-sub="'+k+'" aria-pressed="'+(sub===k)+'">'+v+'</button>').join('')+'</div><div id="trRankWrap"></div>';
  P.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{sub=b.dataset.sub;render()});
  rankView(ids,sub==='top'?byEti:sub==='up'?byVel(1):byVel(-1),sub==='up'?s=>(vel(s)||{}).change28dVsPrev28d>0.05:sub==='down'?s=>(vel(s)||{}).change28dVsPrev28d<-0.05:null,base);return}
 if(tab==='domains'){P.innerHTML='<div class="tr-chips">'+C.domains.map(d=>'<button type="button" class="tr-chip" data-d="'+d.id+'" aria-pressed="'+(d.id===domain)+'">'+esc(L(d.ko,d.en))+'</button>').join('')+'</div><div id="trRankWrap"></div>';
  P.querySelectorAll('[data-d]').forEach(b=>b.onclick=()=>{domain=b.dataset.d;render()});if(domain==='consumer')shopping(P);rankView(C.watchlist.filter(t=>t.domain===domain).map(t=>t.id),byEti,null,base);return}
 if(tab==='radar'){P.innerHTML='<p class="tr-muted">'+L('아직 대중화되지 않았지만 관심이 빠르게 늘어나는 초기징후·출현·재부상 단계 주제입니다. 판정은 관측 데이터에 대한 규칙 기반 분류입니다.','Topics in weak-signal, emerging or resurgence stages (rule-based classification of observed data).')+'</p><div id="trRankWrap"></div>';
  rankView(ids,byVel(1),s=>['signal','emerging','resurgence','growth'].includes(s.interpretation.lifecycle)&&s.interpretation.eti!=null,base);return}
 if(tab==='opportunity'){P.innerHTML='<p class="tr-muted">'+L('성장·출현 단계 주제를 대상별 실행 제안과 함께 봅니다(규칙 기반 제안, AI 해석 아님). 주제를 누르면 무엇을·왜·언제·어떻게를 확인할 수 있습니다.','Growth/emerging topics with rule-based action prompts per audience.')+'</p><div id="trRankWrap"></div>';
  rankView(ids,byEti,s=>['growth','emerging','signal'].includes(s.interpretation.lifecycle),base);return}
 if(tab==='report'){report(P);return}
 if(tab==='mine'){const f=store.get('ekodiTrendMine',[]);P.innerHTML='<p class="tr-muted">'+L('이 브라우저에 저장한 관심 트렌드입니다. 로그인 계정 저장·알림은 다음 단계에서 제공합니다.','Saved in this browser. Account sync and alerts come next.')+'</p>'+(f.length?'<ol class="tr-rank">'+f.map((x,i)=>'<li><span class="tr-n">'+(i+1)+'</span><div><button type="button" class="tr-name" data-mine="'+i+'">'+esc(x.label)+'</button></div><div><button type="button" class="tr-btn alt" data-del="'+i+'">'+L('삭제','Remove')+'</button></div></li>').join('')+'</ol>':'<p>'+L('아직 저장한 트렌드가 없습니다. 주제 상세에서 ‘관심 저장’을 누르세요.','Nothing saved yet.')+'</p>');
  P.querySelectorAll('[data-mine]').forEach(b=>b.onclick=()=>{const x=f[+b.dataset.mine];x.topic?openTopic(x.topic):openQuery(x.q)});P.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{f.splice(+b.dataset.del,1);store.set('ekodiTrendMine',f);render()});return}
 if(tab==='method'){const badge=m=>m==='upstream_limited'?'<span class="tr-badge b-no">'+L('원출처 제한 · 재시도 중','source limited · retrying')+'</span>':m==='linked_service'?'<span class="tr-badge b-live">'+L('에코디 서비스 연계','linked EKODI service')+'</span>':m==='live_adapter'?'<span class="tr-badge b-live">'+L('실시간 연동','live')+'</span>':m==='credential_required'?'<span class="tr-badge b-key">'+L('인증키 필요 · 미연동','key required')+'</span>':m==='no_official_api'?'<span class="tr-badge b-no">'+L('공식 API 없음 · 미연동','no official API')+'</span>':'<span class="tr-badge b-cat">'+L('출처 안내 · 미연동','catalog only')+'</span>';
  P.innerHTML='<h3>EKODI Trend Index (ETI) '+esc(C.eti.engine)+'</h3><p class="tr-muted">'+L('0~100 지수. 차원별 점수를 가중 평균하며, 산출에 필요한 가중치 합이 0.55 미만이거나 관심도·변화속도 자료가 없으면 지수를 만들지 않습니다. 데이터 신뢰도와 예측 불확실성은 별도 지표입니다. 가중치 출처: ','0–100 weighted index; withheld when data is insufficient. Reliability and uncertainty are separate. Weights: ')+esc(C.eti.weightsSource)+'</p><div class="tr-table"><table><thead><tr><th>'+L('차원','Dimension')+'</th><th>'+L('가중치','Weight')+'</th><th>'+L('근거 데이터','Basis')+'</th></tr></thead><tbody>'+
  C.dimensions.map(d=>'<tr><td>'+esc(L(d.ko,d.en))+'</td><td>'+C.eti.weights[d.id]+'</td><td>'+esc(({interest:L('최근 28일 일평균 위키백과 조회수(로그 척도)','28-day mean Wikipedia views (log)'),velocity:L('최근 28일 대비 직전 28일 변화율(위키백과, 연동 시 네이버 검색 평균)','28d vs prior 28d (Wikipedia; Naver search averaged when connected)'),acceleration:L('변화율의 변화','change of change'),persistence:L('최근 12주 중 52주 중앙값 이상인 주 비율','share of recent weeks above 52w median'),spread:L('상승 중인 독립 출처 비율(위키 ko·en·네이버·뉴스·연구·개발)','share of rising independent sources'),industrial:L('연구 논문(OpenAlex)·프리프린트(arXiv)·신규 저장소(GitHub) 전년 대비 증가율 평균','YoY growth of works, preprints and repositories'),social:L('GDELT 뉴스 언급 비중 변화','GDELT news share change')})[d.id])+'</td></tr>').join('')+'</tbody></table></div>'+
  '<p class="tr-muted">'+L('생애주기: ','Lifecycle: ')+C.lifecycle.map(l=>esc(L(l.ko,l.en))).join(' → ')+'</p><h3>'+L('데이터 출처와 연동 상태','Sources and connection status')+'</h3><ul class="tr-list">'+C.sources.map(s=>'<li><b>'+esc(s.name)+'</b> '+badge(s.mode)+'<br><span class="tr-meta">'+esc(s.note)+'</span><br><a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.url)+'</a></li>').join('')+'</ul><p class="tr-muted">'+L('글로벌 트렌드 지도는 국가별 출처 연동 후 제공합니다(현재 미제공). 목록 기준일 ','Global map comes after country-level sources are connected. Catalog as of ')+esc(C.asOf)+'</p>';return}
}
// 우리 지역(2026-12-11): 에코디통계가 이미 연결한 KOSIS·SGIS·ECOS를 그대로 읽어 변화만 보여 준다(중복 수집 없음).
function region(P){
 P.innerHTML='<p class="tr-muted">'+L('에코디통계의 공식 통계(KOSIS·SGIS·한국은행)를 읽어 지역 변화를 보여 줍니다. 아래 값은 모두 관측값입니다.','Official statistics via EKODI Statistics; all values are observed.')+'</p><div id="trRegPop" class="tr-block"><p class="tr-muted">'+L('인구 변화 불러오는 중…','Loading population…')+'</p></div><div id="trRegLocal" class="tr-block"><p class="tr-muted">'+L('읍면 통계 불러오는 중…','Loading town statistics…')+'</p></div><div id="trRegEco" class="tr-block"><p class="tr-muted">'+L('경제 지표 불러오는 중…','Loading economic indicators…')+'</p></div><div id="trRegAct" class="tr-block"></div><div class="tr-block"><h3>'+L('지역사회·소상공인 관련 감시주제(전국 관심도)','Local-community topics (national attention)')+'</h3><div id="trRankWrap"></div></div>';
 const get=u=>fetch(u,{headers:{accept:'application/json'}}).then(r=>r.json()).catch(()=>({ok:false,error:'network'}));
 const fail=(el,j)=>{el.innerHTML='<p class="tr-alert">'+L('공식 통계를 받지 못했습니다','Official statistics unavailable')+' ('+esc(j.error||'error')+') · <a href="/stats#region">'+L('에코디통계에서 보기','Open EKODI Statistics')+'</a></p>'};
 const pct=v=>v==null?'—':(v>=0?'+':'')+(Math.round(v*1000)/10)+'%';const num=v=>v==null?'—':Number(v).toLocaleString();
 const facts={};
 Promise.all([get('/stats/api/kosis/population?'+new URLSearchParams({regions:'전남광주통합특별시,목포시,무안군',months:'13'})),get('/stats/api/sgis/local?sigungu='+encodeURIComponent('무안군')),get('/stats/api/ecos/indicators?months=13')]).then(([pop,loc,eco])=>{
  const ep=$('trRegPop'),el=$('trRegLocal'),ee=$('trRegEco');if(!ep)return;
  if(pop.ok&&pop.series&&pop.series.length){const rows=pop.series.map(s=>{const pts=s.points.filter(p=>p.value!=null);const a=pts[0],b=pts[pts.length-1];const ch=a&&b&&a.value?b.value/a.value-1:null;facts[s.name]=ch;return '<tr><th scope="row">'+esc(s.name)+'</th><td>'+num(b&&b.value)+'</td><td class="'+(ch==null?'':ch>=0?'tr-up':'tr-down')+'">'+pct(ch)+'</td><td class="tr-meta">'+esc(a?a.period:'')+'→'+esc(b?b.period:'')+'</td></tr>'}).join('');
   ep.innerHTML='<h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+L('주민등록인구 변화(약 1년)','Resident population change (~1 year)')+'</h3><div class="tr-table"><table><thead><tr><th>'+L('지역','Region')+'</th><th>'+L('최근 인구','Latest')+'</th><th>'+L('변화','Change')+'</th><th>'+L('기간','Period')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="tr-meta">'+L('출처','Source')+': <a href="'+esc(pop.sourceUrl)+'" target="_blank" rel="noopener">'+esc((pop.table&&pop.table.publisher)||'KOSIS')+'</a> · '+esc(pop.retrievedAt||'')+(pop.stale?' · '+L('직전 확인본','last verified copy'):'')+'</p>'}else fail(ep,pop);
  if(loc.ok&&loc.rows){const rows=[...loc.rows].sort((a,b)=>(b.population||0)-(a.population||0)).map(d=>'<tr'+(d.name==='청계면'?' class="tr-hl"':'')+'><th scope="row">'+esc(d.name)+'</th><td>'+num(d.population)+'</td><td>'+(d.avgAge==null?'—':esc(String(d.avgAge)))+'</td><td>'+num(d.companies)+'</td><td>'+num(d.workers)+'</td></tr>').join('');
   const cg=loc.rows.find(d=>d.name==='청계면');if(cg)facts.cheonggye=cg;
   el.innerHTML='<h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+esc(loc.sigungu||'무안군')+L(' 읍면별 인구·사업체',' by town')+'</h3><div class="tr-table"><table><thead><tr><th>'+L('읍면','Town')+'</th><th>'+L('인구','Population')+' ('+esc(String(loc.populationYear||''))+')</th><th>'+L('평균나이','Avg age')+'</th><th>'+L('사업체','Businesses')+' ('+esc(String(loc.businessYear||''))+')</th><th>'+L('종사자','Workers')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="tr-meta">'+L('출처','Source')+': <a href="'+esc(loc.sourceUrl)+'" target="_blank" rel="noopener">'+esc(loc.publisher||'SGIS')+'</a> · '+L('연 1회 공표 통계라 연도 간 비교는 다음 공표 후 제공','Annual statistics; year-over-year comparison after the next release')+'</p>'}else fail(el,loc);
  if(eco.ok&&eco.series&&eco.series.length){const rows=eco.series.map(s=>{const pts=s.points.filter(p=>p.value!=null);const a=pts[0],b=pts[pts.length-1];const ch=a&&b&&a.value?b.value/a.value-1:null;facts['eco_'+s.id]={latest:b&&b.value,change:ch};const pp=/%/.test(s.unit||'')&&a&&b?Math.round((b.value-a.value)*100)/100:null;return '<tr><th scope="row">'+esc(L(s.name,s.nameEn||s.name))+'</th><td>'+(b?esc(String(b.value))+' '+esc(s.unit||''):'—')+'</td><td>'+(pp!=null?(pp>=0?'+':'')+pp+'%p':pct(ch))+'</td><td class="tr-meta">'+esc(a?a.period:'')+'→'+esc(b?b.period:'')+'</td></tr>'}).join('');
   ee.innerHTML='<h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+L('경제 여건(전국)','Economic conditions (national)')+'</h3><div class="tr-table"><table><thead><tr><th>'+L('지표','Indicator')+'</th><th>'+L('최근값','Latest')+'</th><th>'+L('약 1년 변화','~1y change')+'</th><th>'+L('기간','Period')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="tr-meta">'+L('출처','Source')+': <a href="'+esc(eco.sourceUrl)+'" target="_blank" rel="noopener">'+esc(eco.publisher||'ECOS')+'</a> · '+esc(eco.retrievedAt||'')+'</p>'}else fail(ee,eco);
  const acts=[];const m=facts['무안군'],mk=facts['목포시'];
  // 변화가 ±0.5% 안이면 '보합'(2026-12-11 운영 확인: 무안군 +4명을 '증가'로 말하지 않도록).
  const dir=v=>v==null?null:v>0.005?'up':v<-0.005?'down':'flat';
  if(m!=null)acts.push(dir(m)==='up'?L('무안군 인구가 늘고 있습니다 → 생활 서비스(돌봄·교육·외식) 수요 증가에 맞춘 상품·운영시간 점검','Muan population rising → review daily-life services'):dir(m)==='down'?L('무안군 인구가 줄고 있습니다 → 단골 유지·배달·온라인 판매로 상권 밖 수요 확보','Muan population falling → retain regulars, add delivery/online'):L('무안군 인구는 1년간 거의 변화 없음(보합) → 기존 고객 유지와 재방문 혜택에 집중','Muan population flat → focus on retention'));
  if(mk!=null)acts.push(dir(mk)==='up'?L('목포시 인구 증가 → 목포권 고객 대상 홍보 확대 검토','Mokpo rising → widen promotion'):dir(mk)==='down'?L('목포시 인구 감소 → 목포 고객 의존도 점검, 무안·남악 신도심 수요로 분산','Mokpo falling → diversify toward Namak'):L('목포시 인구 보합 → 현 고객층 유지 전략 유지','Mokpo flat → keep current base'));
  const cpi=facts.eco_cpi;if(cpi&&cpi.change!=null)acts.push(L('물가 '+pct(cpi.change)+' 변화 → 원가·가격표 재점검, 가성비 메뉴·묶음상품 검토','Prices '+pct(cpi.change)+' → review costs and pricing'));
  const br=facts.eco_base_rate;if(br&&br.latest!=null)acts.push(L('기준금리 '+br.latest+'% → 대출·시설투자 시점 판단 시 반영, 정부 정책자금 우선 확인','Base rate '+br.latest+'% → check policy loans first'));
  $('trRegAct').innerHTML=acts.length?'<h3><span class="tr-kind k-rule">'+L('제안','ACTION')+'</span>'+L('지역 소상공인 대응 제안(규칙 기반, AI 해석 아님)','Local small-business prompts (rule-based)')+'</h3><ul>'+acts.map(a=>'<li>'+esc(a)+'</li>').join('')+'</ul><p class="tr-meta"><a href="/support">'+L('정부 지원사업 보기','Support programs')+' →</a> · <a href="/stats#region">'+L('에코디통계 지역 통계','EKODI Statistics regions')+' →</a></p>':'';
 });
 rankView(C.watchlist.filter(t=>t.domain==='region'||t.domain==='smallbiz').map(t=>t.id),byEti,null,L('전국 단위 관심도 신호이며 지역 값이 아닙니다.','National signal, not a regional value.'));
}
function closeDetail(){const D=$('trDetail');if(D&&!D.hidden){D.hidden=true;D.innerHTML='';current=null;try{history.replaceState(null,'','/trend')}catch(e){}}}
function renderAreas(){const box=$('trAreas');if(!box)return;if(scope==='region'){box.innerHTML='';return}const list=scope==='korea'?C.areas.korea:C.areas.world,cur=scope==='korea'?kArea:wArea;
 box.innerHTML=list.map(a=>'<button type="button" data-area="'+a.id+'" aria-pressed="'+(a.id===cur)+'">'+esc(L(a.ko,a.en))+'</button>').join('');
 box.querySelectorAll('[data-area]').forEach(b=>b.onclick=()=>{if(scope==='korea')kArea=b.dataset.area;else wArea=b.dataset.area;closeDetail();renderAreas();render()})}
function areaStats(P){const a=areaObj();if(!a.provinces)return;const box=document.createElement('div');box.className='tr-block';box.id='trAreaStats';P.insertBefore(box,P.firstChild);
 box.innerHTML='<p class="tr-muted">'+esc(a.ko)+L(' 공식 통계 불러오는 중…',' statistics loading…')+'</p>';
 fetch('/stats/api/kosis/population?'+new URLSearchParams({regions:a.provinces.join(','),months:'13'}),{headers:{accept:'application/json'}}).then(r=>r.json()).then(j=>{
  if(!j.ok||!j.series||!j.series.length){box.innerHTML='<p class="tr-alert">'+L('지역 공식 통계를 받지 못했습니다','Regional statistics unavailable')+' ('+esc(j.error||'')+') · <a href="/stats">'+L('에코디통계','EKODI Statistics')+'</a></p>';return}
  const pct=v=>v==null?'—':(v>=0?'+':'')+(Math.round(v*1000)/10)+'%';
  const rows=j.series.map(x=>{const pts=x.points.filter(p=>p.value!=null);const f=pts[0],l=pts[pts.length-1];const ch=f&&l&&f.value?l.value/f.value-1:null;return '<tr><th scope="row">'+esc(x.name)+'</th><td>'+(l?Number(l.value).toLocaleString():'—')+'</td><td class="'+(ch==null?'':ch>=0?'tr-up':'tr-down')+'">'+pct(ch)+'</td><td class="tr-meta">'+esc(f?f.period:'')+'→'+esc(l?l.period:'')+'</td></tr>'}).join('');
  const miss=(j.missing||[]).map(m=>m.name||m).filter(Boolean);
  box.innerHTML='<h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+esc(a.ko)+L(' 주민등록인구 변화(약 1년)',' population change (~1y)')+'</h3><div class="tr-table"><table><thead><tr><th>'+L('시도','Province')+'</th><th>'+L('최근 인구','Latest')+'</th><th>'+L('변화','Change')+'</th><th>'+L('기간','Period')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="tr-meta">'+L('출처','Source')+': <a href="'+esc(j.sourceUrl)+'" target="_blank" rel="noopener">KOSIS</a>'+(miss.length?' · '+L('통계표에 없는 지역: ','Not in table: ')+esc(miss.join(', ')):'')+' · '+L('아래 순위는 전국 관심도 기준입니다(권역별 검색 관심도 공개 API 없음).','Ranking below is national.')+'</p>'}).catch(()=>{box.innerHTML='<p class="tr-alert">'+L('지역 공식 통계를 받지 못했습니다','Regional statistics unavailable')+'</p>'})}
function shopping(P){const live=(C.sources.find(x=>x.id==='naver-shopping-insight')||{}).mode==='live_adapter';const box=document.createElement('div');box.className='tr-block';P.appendChild(box);
 if(!live){box.innerHTML='<p class="tr-muted">'+L('네이버 쇼핑인사이트(쇼핑 분야별 클릭 추이)는 인증키 등록 후 표시됩니다 — 미연동.','Naver Shopping Insight appears once its key is registered (not connected).')+'</p>';return}
 box.innerHTML='<p class="tr-muted">'+L('쇼핑 분야별 클릭 변화 불러오는 중…','Loading shopping categories…')+'</p>';
 api('/trend/api/shopping').then(j=>{box.innerHTML='<h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+L('쇼핑 분야별 클릭 변화(최근 28일)','Shopping category clicks, 28-day change')+'</h3><ol class="tr-rank">'+j.categories.sort((a,b)=>(b.change28d??-9)-(a.change28d??-9)).map((c,i)=>{const ch=c.change28d==null?null:Math.round(c.change28d*100);return '<li><span class="tr-n">'+String(i+1).padStart(2,'0')+'</span><div><b>'+esc(c.name)+'</b></div><div class="tr-score '+(ch==null?'':ch>=0?'tr-up':'tr-down')+'">'+(ch==null?'—':(ch>=0?'+':'')+ch+'%')+'</div></li>'}).join('')+'</ol><p class="tr-meta">'+esc(j.note)+' · '+L('출처','Source')+': <a href="'+esc(j.sourceUrl)+'" target="_blank" rel="noopener">'+L('네이버 데이터랩 쇼핑인사이트','Naver DataLab Shopping Insight')+'</a> · '+esc(j.retrievedAt)+'</p>'}).catch(e=>{box.innerHTML='<p class="tr-alert">'+L('쇼핑인사이트 응답을 받지 못했습니다.','Shopping Insight did not respond.')+' ('+esc(e.message)+')</p>'})}
function report(P){
 if(!BRIEF){P.innerHTML='<p class="tr-muted">'+L('일일 보고서는 매일 새벽 수집·계산이 끝난 뒤 제공됩니다. 현재 사용할 수 있는 최신 계산본이 없습니다.','The daily report appears after the overnight run; none is available now.')+'</p>';return}
 const rows=C.watchlist.map(t=>({t,b:BRIEF.briefs[t.id]})).filter(x=>x.b);const ok=rows.filter(x=>x.b.eti!=null);
 const top=[...ok].sort((a,b)=>b.b.eti-a.b.eti).slice(0,5),up=[...ok].filter(x=>x.b.change28d>0.05).sort((a,b)=>b.b.change28d-a.b.change28d).slice(0,5),down=[...ok].filter(x=>x.b.change28d<-0.05).sort((a,b)=>a.b.change28d-b.b.change28d).slice(0,5);
 const li=(x,v)=>'<li><button type="button" class="tr-name" data-topic="'+x.t.id+'">'+esc(tName(x.t))+'</button> <span class="tr-meta">'+v+'</span></li>';
 const pct=v=>(v>=0?'+':'')+Math.round(v*100)+'%';const lc={};ok.forEach(x=>lc[x.b.lifecycle]=(lc[x.b.lifecycle]||0)+1);
 const ev=BRIEF.evaluation||{};
 const evH=ev.status==='ok'?L('4주 전 예측 ','4-week-old forecasts: ')+ev.topics+L('개 주제 평균 오차(MAPE) ',' topics, MAPE ')+Math.round(ev.mape*1000)/10+'% · '+L('80% 구간 적중률 ','80% interval hit rate ')+Math.round(ev.intervalHitRate*100)+'%':L('예측-실측 비교는 첫 계산 28일 뒤부터 자동으로 기록됩니다(현재 비교할 과거 예측 없음).','Forecast-vs-actual checks start 28 days after the first run.');
 P.innerHTML='<h3>'+L('에코디 트렌드 일일 보고서','EKODI TREND daily report')+' · '+esc(BRIEF.generatedAt.slice(0,10))+'</h3><p class="tr-meta">'+L('감시주제 ','Watchlist ')+rows.length+L('개 중 지수 산출 ',' topics, index computed for ')+ok.length+L('개 · 가중치: 기본값 · 산출 시각 ',' · default weights · computed ')+esc(BRIEF.generatedAt)+'</p>'+
  '<div class="tr-grid"><div><h3><span class="tr-kind k-int">'+L('해석','EKODI')+'</span>'+L('지수 상위 5','Top 5 by ETI')+'</h3><ol>'+top.map(x=>li(x,'ETI '+x.b.eti.toFixed(1)+' · '+esc(lcName(x.b.lifecycle)))).join('')+'</ol></div>'+
  '<div><h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+L('급상승(28일)','Rising (28d)')+'</h3><ol>'+(up.map(x=>li(x,pct(x.b.change28d))).join('')||'<li class="tr-muted">—</li>')+'</ol><h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+L('급하락(28일)','Falling (28d)')+'</h3><ol>'+(down.map(x=>li(x,pct(x.b.change28d))).join('')||'<li class="tr-muted">—</li>')+'</ol></div></div>'+
  '<div class="tr-block"><h3>'+L('생애주기 분포','Lifecycle mix')+'</h3><p>'+C.lifecycle.filter(l=>lc[l.id]).map(l=>esc(L(l.ko,l.en))+' '+lc[l.id]).join(' · ')+'</p></div>'+
  '<div class="tr-block"><h3><span class="tr-kind k-fc">'+L('예측 검증','FORECAST CHECK')+'</span>'+L('예측과 실제 비교','Forecast vs actual')+'</h3><p class="tr-meta">'+evH+'</p></div>'+
  '<div class="tr-row"><button type="button" class="tr-btn alt" id="trRepCsv">CSV</button><button type="button" class="tr-btn alt" id="trRepPrint">'+L('인쇄·PDF','Print / PDF')+'</button></div>';
 bindRows(P);$('trRepPrint').onclick=()=>{document.body.classList.add('tr-print-report');window.print();setTimeout(()=>document.body.classList.remove('tr-print-report'),500)};
 $('trRepCsv').onclick=()=>{const head=['topic_id','topic','eti','lifecycle','change28d','reliability','uncertainty','forecast4_mid','forecast4_lo80','forecast4_hi80','sources'];const lines=[head].concat(rows.map(x=>[x.t.id,tName(x.t),x.b.eti??'insufficient_data',x.b.lifecycle,x.b.change28d??'',x.b.reliability??'',x.b.uncertainty??'',x.b.forecast4?x.b.forecast4.mid:'',x.b.forecast4?x.b.forecast4.lo80:'',x.b.forecast4?x.b.forecast4.hi80:'',(x.b.sources||[]).join(' ')]));lines.push(['generated_at',BRIEF.generatedAt]);
  const text='\\ufeff'+lines.map(r=>r.map(v=>{v=String(v);return /[",\\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\\r\\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download='ekodi-trend-daily-'+BRIEF.generatedAt.slice(0,10)+'.csv';document.body.appendChild(a);a.click();a.remove()}}
// ---------- detail ----------
function lineChart(series,labels){const all=series.flatMap(s=>s.data.filter(v=>v!=null));if(!all.length)return '';const W=520,H=200,Lm=48,R=10,T=10,B=24,n=Math.max(...series.map(s=>s.data.length));let hi=Math.max(...all),lo=0;if(hi===lo)hi=lo+1;
 const X=i=>Lm+(n<2?0:i/(n-1))*(W-Lm-R),Y=v=>T+(1-(v-lo)/(hi-lo))*(H-T-B);let g='';for(let k=0;k<=3;k++){const v=lo+(hi-lo)*k/3,y=Y(v);g+='<line x1="'+Lm+'" x2="'+(W-R)+'" y1="'+y+'" y2="'+y+'" stroke="#e4e8ef"/><text x="'+(Lm-5)+'" y="'+(y+4)+'" text-anchor="end">'+(v>=1000?Math.round(v/100)/10+'k':Math.round(v*10)/10)+'</text>'}
 series.forEach(s=>{const off=n-s.data.length;let d='';s.data.forEach((v,i)=>{if(v==null)return;d+=(d?'L':'M')+X(i+off).toFixed(1)+' '+Y(v).toFixed(1)});g+='<path d="'+d+'" fill="none" stroke="'+s.color+'" stroke-width="2.2"/>'});
 g+='<text x="'+Lm+'" y="'+(H-6)+'">'+esc(labels[0])+'</text><text x="'+(W-R)+'" y="'+(H-6)+'" text-anchor="end">'+esc(labels[1])+'</text>';
 return '<div class="tr-meta">'+series.map(s=>'<span class="tr-key '+s.cls+'">■</span> '+esc(s.name)).join(' &nbsp; ')+'</div><svg class="tr-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="trend chart">'+g+'</svg>'}
function radar(dims){const W=260,c=130,r=95,n=dims.length;const pt=(i,v)=>{const a=-Math.PI/2+i*2*Math.PI/n;return [c+Math.cos(a)*r*v/100,c+Math.sin(a)*r*v/100]};let g='';
 for(const k of [25,50,75,100])g+='<polygon points="'+dims.map((_,i)=>pt(i,k).join(',')).join(' ')+'" fill="none" stroke="#e4e8ef"/>';
 dims.forEach((d,i)=>{const [x,y]=pt(i,118);g+='<text x="'+x.toFixed(0)+'" y="'+y.toFixed(0)+'" text-anchor="middle">'+esc(L(d.ko,d.en))+'</text>'});
 const ok=dims.filter(d=>d.score!=null);if(ok.length>=3)g+='<polygon points="'+dims.map((d,i)=>pt(i,d.score??0).join(',')).join(' ')+'" fill="rgba(14,124,107,.22)" stroke="#0e7c6b" stroke-width="2"/>';
 return '<svg class="tr-chart" viewBox="-30 0 320 260" role="img" aria-label="ETI radar">'+g+'</svg>'}
function detailHtml(s){const it=s.interpretation,fc=s.forecast,t=s.topic,ob=s.observed;const title=esc(t.ko&&lang==='ko'?t.ko:(t.en||t.ko));
 const ser=[];if(ob.attentionWeekly.ko)ser.push({name:L('한국어 위키백과 주간 일평균 조회','ko Wikipedia weekly mean views'),data:ob.attentionWeekly.ko,color:'#0e7c6b',cls:'c0'});if(ob.attentionWeekly.en)ser.push({name:L('영어 위키백과','en Wikipedia'),data:ob.attentionWeekly.en,color:'#c9a24a',cls:'c1'});
 const XC=[['#7c3aed','c4'],['#db2777','c5'],['#0891b2','c6'],['#65a30d','c7']];Object.keys(ob.attentionWeekly).filter(l=>l!=='ko'&&l!=='en'&&ob.attentionWeekly[l]).forEach((l,i)=>{const c=XC[i%XC.length];ser.push({name:l+L(' 위키백과',' Wikipedia'),data:ob.attentionWeekly[l],color:c[0],cls:c[1]})});
 const news=ob.newsWeekly?lineChart([{name:L('GDELT 뉴스 언급 비중(전체 기사 100만 건당)','GDELT news share per million articles'),data:ob.newsWeekly,color:'#1f5eff',cls:'c2'}],[L('약 12주 전','~12w ago'),L('최근','latest')]):'<p class="tr-muted">'+L('뉴스 언급량: 상세 분석 시 조회(무료 한도 보호). ','News volume loads in deep analysis. ')+(s.deep?L('이번 조회에서는 받지 못했습니다(일시 제한·장애).','Not available this time.'):'')+'</p>';
 const rs=[[L('연구 논문(OpenAlex)','Works (OpenAlex)'),ob.researchByYear],[L('프리프린트(arXiv)','Preprints (arXiv)'),ob.preprintsByYear],[L('신규 공개 저장소(GitHub)','New repositories (GitHub)'),ob.reposByYear]].filter(x=>x[1]);
 const yrs=[...new Set(rs.flatMap(x=>Object.keys(x[1])))].sort();
 const res=rs.length?'<div class="tr-table"><table><thead><tr><th>'+L('출처','Source')+'</th>'+yrs.map(y=>'<th>'+y+'</th>').join('')+'</tr></thead><tbody>'+rs.map(([n,v])=>'<tr><td>'+esc(n)+'</td>'+yrs.map(y=>'<td>'+(v[y]==null?'—':Number(v[y]).toLocaleString())+'</td>').join('')+'</tr>').join('')+'</tbody></table><p class="tr-meta">'+L('올해 값은 진행 중인 연도라 부분 집계이며, 지수에는 지난 2개 완결 연도만 씁니다.','Current year is partial; the index uses the last two complete years.')+'</p></div>':'';
 const nav=ob.naverWeekly?lineChart([{name:L('네이버 검색 관심(데이터랩, 최대=100 상대값)','Naver search interest (relative, max=100)'),data:ob.naverWeekly,color:'#03a94d',cls:'c3'}],[L('약 60주 전','~60w ago'),L('최근','latest')]):'';
 const eti=it.eti!=null?'<div class="tr-eti">'+it.eti.toFixed(1)+' <small>/ 100 ETI</small></div>':'<div class="tr-eti"><small>'+L('분석 불가 · 데이터 부족','Insufficient data')+'</small></div>';
 const fcH=fc.status==='ok'?'<div class="tr-table"><table><thead><tr><th>'+L('기간','Horizon')+'</th><th>'+L('예상 주간 일평균 조회','Expected')+'</th><th>'+L('80% 구간','80% interval')+'</th></tr></thead><tbody>'+fc.horizons.map(h=>'<tr><td>'+h.weeks+L('주 후',' weeks')+'</td><td>'+h.mid+'</td><td>'+h.lo80+' ~ '+h.hi80+'</td></tr>').join('')+'</tbody></table></div><p class="tr-meta">'+L('방법: 최근 ','Method: OLS on log weekly means over ')+fc.fitWeeks+L('주 로그 주간평균 선형추세(OLS) 외삽. 검증: 직전 4주를 숨기고 예측한 평균절대백분율오차(MAPE) ',' weeks. Backtest MAPE on held-out 4 weeks: ')+(fc.backtest.mape!=null?Math.round(fc.backtest.mape*1000)/10+'%':L('확인필요','n/a'))+'. '+L('추세 외삽은 사건·정책 변화를 반영하지 못합니다.','Extrapolation cannot foresee events.')+'</p>':'<p class="tr-muted">'+L('예측에 필요한 30주 이상의 관측 자료가 없어 예측하지 않습니다.','Not enough history to forecast.')+'</p>';
 const st=s.strategy;const stH='<div class="tr-table"><table><thead><tr><th>'+L('대상','For')+'</th><th>'+L('무엇을','What')+'</th><th>'+L('왜','Why')+'</th><th>'+L('언제','When')+'</th><th>'+L('어떻게','How')+'</th></tr></thead><tbody>'+st.actions.map(a=>'<tr><td>'+esc(a.audienceKo)+'</td><td>'+esc(a.what)+'</td><td>'+esc(a.why)+'</td><td>'+esc(a.when)+'</td><td>'+esc(a.how)+'</td></tr>').join('')+'</tbody></table></div>';
 const prov='<div class="tr-source"><b>'+L('출처','Sources')+'</b><br>'+s.provenance.map(p=>esc(p.label)+' · '+esc(p.period)+(p.stale?' · <span class="tr-badge b-key">'+L('원출처 장애로 직전 확인본','last verified copy')+'</span>':'')+'<br><a href="'+esc(p.url)+'" target="_blank" rel="noopener">'+esc(p.url)+'</a>').join('<br>')+'<br>'+L('조회 시각 ','Retrieved ')+esc(s.retrievedAt)+' · '+esc(it.engine)+'</div>';
 return '<div class="tr-head"><h2>'+title+'</h2><button type="button" class="tr-btn alt" id="trClose">'+L('닫기','Close')+'</button></div>'+
  '<p class="tr-meta">'+L('위키백과 문서: ','Articles: ')+esc(Object.values(s.resolved||{}).filter(Boolean).join(' · ')||'—')+' · '+(s.scope==='korea'?L('대한민국 범위(전국)','Korea (national)'):L('세계 · ','World · ')+esc(((C.areas.world.find(a=>a.id===s.area)||{}).ko)||L('세계 전체','Whole world')))+'</p>'+
  '<div class="tr-block"><h3><span class="tr-kind k-obs">'+L('관측','OBSERVED')+'</span>'+L('실제 관측 데이터','Observed data')+'</h3>'+(ser.length?lineChart(ser,[L('약 60주 전','~60w ago'),esc(ob.attentionLastDate||'')]):'')+nav+news+res+'</div>'+
  '<div class="tr-block tr-grid"><div><h3><span class="tr-kind k-int">'+L('해석','EKODI')+'</span>'+L('에코디 트렌드 지수','EKODI Trend Index')+'</h3>'+eti+'<p class="tr-meta">'+L('생애주기 ','Lifecycle ')+'<b>'+esc(lcName(it.lifecycle))+'</b> · '+L('데이터 신뢰도 ','Reliability ')+(it.reliability??'—')+' · '+L('불확실성 ','Uncertainty ')+(it.uncertainty??'—')+'</p><ul class="tr-meta">'+it.explanation.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul></div><div>'+radar(it.dimensions)+'<div class="tr-table"><table><tbody>'+it.dimensions.map(d=>'<tr><td>'+esc(L(d.ko,d.en))+'</td><td>'+(d.score==null?L('자료 없음','n/a'):d.score)+'</td><td class="tr-meta">×'+d.weight+'</td></tr>').join('')+'</tbody></table></div></div></div>'+
  '<div class="tr-block"><h3><span class="tr-kind k-fc">'+L('예측','FORECAST')+'</span>'+L('통계적 전망(관심도)','Statistical outlook')+'</h3>'+fcH+'</div>'+
  '<div class="tr-block"><h3><span class="tr-kind k-rule">'+L('제안','ACTION')+'</span>'+esc(st.label)+'</h3>'+stH+'</div>'+
  '<div class="tr-row">'+(s.deep?'':'<button type="button" class="tr-btn" id="trDeep">'+L('상세 분석(뉴스·연구 포함)','Deep analysis (news + research)')+'</button>')+'<button type="button" class="tr-btn alt" id="trSave">'+L('관심 저장','Save')+'</button><button type="button" class="tr-btn alt" id="trCsv">CSV</button><button type="button" class="tr-btn alt" id="trPrint">'+L('보고서 인쇄·PDF','Print / PDF')+'</button><a class="tr-btn alt" href="'+esc(s.relatedStats.url)+'">'+esc(L(s.relatedStats.label,'Related statistics'))+' →</a><a class="tr-btn alt" href="/support">'+L('정부 지원사업','Support programs')+' →</a></div>'+prov}
function showDetail(s,ref){const D=$('trDetail');current={s,ref};D.hidden=false;D.innerHTML=detailHtml(s);$('trClose').onclick=()=>{D.hidden=true;D.innerHTML='';current=null;try{history.replaceState(null,'','/trend')}catch{}};
 const deep=$('trDeep');if(deep)deep.onclick=()=>load(ref,true);$('trPrint').onclick=()=>window.print();
 $('trSave').onclick=()=>{const f=store.get('ekodiTrendMine',[]);const item=ref.topic?{topic:ref.topic,label:tName(C.watchlist.find(t=>t.id===ref.topic))}:{q:ref.q,label:ref.q};if(!f.some(x=>x.label===item.label))f.unshift(item);store.set('ekodiTrendMine',f.slice(0,30));$('trSave').textContent='✓'};
 $('trCsv').onclick=()=>{const rows=[['series','week_index','value']];for(const [k,v] of Object.entries(s.observed.attentionWeekly))if(v)v.forEach((x,i)=>rows.push(['wikipedia_'+k,i,x]));if(s.observed.newsWeekly)s.observed.newsWeekly.forEach((x,i)=>rows.push(['gdelt_share_per_million',i,x]));
  rows.push([]);rows.push(['eti',s.interpretation.eti??'insufficient_data']);s.interpretation.dimensions.forEach(d=>rows.push(['dim_'+d.id,d.weight,d.score??'']));rows.push(['retrieved_at',s.retrievedAt]);s.provenance.forEach(p=>rows.push(['source',p.label,p.url]));
  const text='\\ufeff'+rows.map(r=>r.map(v=>{v=String(v);return /[",\\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\\r\\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download='ekodi-trend.csv';document.body.appendChild(a);a.click();a.remove()};
 D.scrollIntoView({behavior:'smooth',block:'start'})}
async function load(ref,deep){const D=$('trDetail');D.hidden=false;D.innerHTML='<p class="tr-muted">'+L('원출처에서 불러와 분석하는 중…','Fetching and analysing…')+'</p>';
 const p=new URLSearchParams(ref.topic?{topic:ref.topic}:{q:ref.q});p.set('scope',scope==='korea'?'korea':'world');if(scope!=='korea')p.set('area',wArea);if(deep)p.set('deep','1');
 for(let attempt=0;attempt<3;attempt++){try{const j=await api('/trend/api/signal?'+p);showDetail(j.signal,ref);return}catch(e){if((!e.status||e.status>=500||e.status===429)&&attempt<2){D.innerHTML='<p class="tr-muted">'+L('원출처 응답이 늦어 자동으로 다시 시도하는 중…','The source is slow — retrying automatically…')+'</p>';await new Promise(f=>setTimeout(f,attempt?12000:4000));continue}D.innerHTML='<p class="tr-alert">'+(e.message==='no_observed_data'?L('관측 데이터를 찾지 못했습니다. 다른 표현으로 검색해 보세요.','No observed data found. Try another phrase.'):L('원출처 응답을 받지 못했습니다. 잠시 후 다시 시도하세요.','The source did not respond. Please retry.'))+' ('+esc(e.message)+')</p> <button type="button" class="tr-retry" id="trRetry">'+L('다시 시도','Retry')+'</button>';const b=$('trRetry');if(b)b.onclick=()=>load(ref,deep);return}}}
function openTopic(id){try{history.replaceState(null,'','#topic='+id)}catch{}load({topic:id},false)}
function openQuery(q){try{history.replaceState(null,'','#q='+encodeURIComponent(q))}catch{}load({q},false)}
async function init(){
 try{C=await api('/trend/api/catalog')}catch(e){$('trPanel').innerHTML='<p class="tr-alert">'+esc(e.message)+'</p>';return}
 try{BRIEF=await api('/trend/api/brief')}catch(e){BRIEF=null}
 $('trLang').onclick=()=>{lang=lang==='ko'?'en':'ko';applyLang();renderAreas();render();if(current)showDetail(current.s,current.ref)};
 document.querySelectorAll('.tr-tab').forEach(b=>b.onclick=()=>{tab=b.dataset.tab;closeDetail();render()});
 document.querySelectorAll('.tr-scope button').forEach(b=>b.onclick=()=>{scope=b.dataset.scope;closeDetail();renderAreas();document.querySelectorAll('.tr-scope button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));render()});
 $('trSearch').onsubmit=e=>{e.preventDefault();const q=$('trQuery').value.trim();if(!q)return;const hit=C.watchlist.find(t=>t.ko===q||t.en.toLowerCase()===q.toLowerCase());hit?openTopic(hit.id):openQuery(q)};
 $('trUpdated').textContent=L('목록 기준일 ','Catalog as of ')+C.asOf+(BRIEF?L(' · 지수 일일 계산 ',' · daily index ')+BRIEF.generatedAt.slice(0,16).replace('T',' ')+' UTC':'');
 applyLang();renderAreas();render();
 const h=location.hash;if(h.startsWith('#topic='))openTopic(h.slice(7));else if(h.startsWith('#q='))openQuery(decodeURIComponent(h.slice(3)));
}
init();})();`;
