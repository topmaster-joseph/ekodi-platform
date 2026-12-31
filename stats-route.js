// EKODI Statistics (에코디통계) — public page and API at ekodi.kr/stats (2026-12-05).
// Owner request 2026-12-05 ("에코디통계 통합 플랫폼 구축 및 운영 실증"), continuing
// PR #10884/#10885 (stats-foundry). Public statistics need no login; uploaded data
// for analysis is processed in memory and never stored. Numbers come only from
// official sources (World Bank WDI live) or the deterministic engine; sources that
// are not connected are labelled as such, never shown as connected.
import { sources, indicators, countries, regionPath, worldBankRequest, normalizeWorldBank, comparability } from './stats-foundry/public-statistics.mjs';
import { analyze, ENGINE_VERSION, LIMITS } from './stats-foundry/analysis-engine.mjs';
import { ASOS_STATIONS, storeBoundaryUrl, storeListUrl, asosUrl, datagokrCacheId, parseStoreText, parseAsosText, normalizeAsos, summarizeStores, listStores } from './stats-foundry/datagokr.mjs';
import { SGIS_PROVINCE_NAMES, sgisAuthUrl, sgisStatsUrl, sgisCacheId, parseSgisAuth, parseSgisStats, normalizeSgisRows, findByName } from './stats-foundry/sgis.mjs';
import { ECOS_SERIES, ecosUrl, ecosCacheId, parseEcos, normalizeEcos, ym as ecosYm } from './stats-foundry/ecos.mjs';
import { MUAN, aptTradeUrl, stdgPopUrl, realdataCacheId, parseAptTradeText, summarizeAptTrades, parseStdgPopText, parseStdgPopPage, sumArea } from './stats-foundry/realdata.mjs';
import { SITE_TOPICS, resolveSiteTopic, kosisSearchUrl, kosisSearchCacheId, parseKosisSearch } from './stats-foundry/site-topics.mjs';
import { KOSIS_POPULATION, DEFAULT_KOSIS_REGIONS, kosisUrl, kosisCacheId, parseKosisRows, regionIndex, resolveRegions, normalizeKosisSeries, predecessorNames, shiftMonth, stitchSeries } from './stats-foundry/kosis.mjs';

export const STATS_ROUTE='ekodi-stats';
const PREFIX='/stats';
const CSP="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'";
// STATS-LINK-CHECK-003 (2026-12-31 owner 「해외접속으로 차단되는 것을 우회하거나 개선」): 서버(해외 클라우드)가 막힌 기관
// 링크는 방문자 기기(국내)에서 한 번 더 확인한다. 화면 CSP는 목록에 있는 공식 기관 출처(https)만 connect-src에 더하고,
// 요청은 no-cors·자격증명 없음으로 보내 응답 내용은 읽지 않는다(연결 가능 여부만).
const LINK_ORIGINS=[...new Set(sources.map(s=>{try{const u=new URL(s.url);return u.protocol==='https:'?u.origin:''}catch{return ''}}).filter(Boolean))];
const PAGE_CSP=CSP.replace("connect-src 'self'","connect-src 'self' "+LINK_ORIGINS.join(' '));
export const STATS_MENUS=Object.freeze([
  ['korea','대한민국 통계','Korea'],['world','세계 통계','World'],['region','지역 통계','Regions'],['economy','경제·산업','Economy'],
  ['population','인구·사회','Population'],['health','보건·복지','Health'],['education','교육·문화','Education'],['environment','환경·기후','Environment'],
  ['mydata','나의 데이터','My data'],['academic','학술통계','Academic'],['ai','AI 통계분석','AI analysis'],['report','통계보고서','Reports']
].map(([id,ko,en])=>Object.freeze({id,ko,en})));

export function isStatsPath(pathname=''){return pathname===PREFIX||pathname.startsWith(PREFIX+'/')}
function headers(type,extra={}){return{'content-type':type,'x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-ekodi-route':STATS_ROUTE,'cache-control':'public, max-age=300',...extra}}
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:headers('application/json; charset=utf-8',{'cache-control':'no-store',...extra})});

// ---------- World Bank adapter runtime: cache, stale fallback, circuit breaker, budget ----------
const SERIES_TTL=12*3600;
export const UPSTREAM_POLICY=Object.freeze({provider:'world-bank',costPerCall:0,windowMs:60000,maxCallsPerWindow:40,breakerThreshold:3,breakerOpenMs:30000,timeoutMs:10000,lastGoodTtlSec:30*86400});
const state={windowStart:0,used:0,failures:0,openUntil:0,lastSuccessAt:null,lastFailureAt:null,lastError:null,lastGood:new Map()};
export function resetStatsStateForTest(){Object.assign(state,{windowStart:0,used:0,failures:0,openUntil:0,lastSuccessAt:null,lastFailureAt:null,lastError:null,lastGood:new Map()})}
export function __resetBreakerForTest(){state.failures=0;state.openUntil=0}
function cacheStore(){try{return globalThis.caches?.default||null}catch{return null}}
async function cacheGet(key){const c=cacheStore();if(!c)return null;try{const hit=await c.match(key);return hit?await hit.json():null}catch{return null}}
function cachePut(key,value,ctx,ttl=SERIES_TTL){const c=cacheStore();if(!c)return;const p=c.put(key,new Response(JSON.stringify(value),{headers:{'content-type':'application/json','cache-control':'public, max-age='+ttl}})).catch(()=>{});try{ctx?.waitUntil?.(p)}catch{}}
function takeBudget(now){if(now-state.windowStart>=UPSTREAM_POLICY.windowMs){state.windowStart=now;state.used=0}if(state.used>=UPSTREAM_POLICY.maxCallsPerWindow)return false;state.used++;return true}

export async function loadSeries(query,{fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  const request=worldBankRequest(query);
  const key='https://ekodi.kr/__stats_cache/wb?u='+encodeURIComponent(request.url);
  const cached=await cacheGet(key);
  if(cached)return {...cached,cache:'hit',stale:false};
  const t=now();
  // Last-good copy survives isolate restarts (Cache API, 30 days) so a World Bank outage shows the last verified values, never a bare error.
  const lastGoodKey=key+'&lastgood=1';
  const stale=state.lastGood.get(request.url)||await cacheGet(lastGoodKey);
  if(t<state.openUntil){if(stale)return {...stale,cache:'stale',stale:true,staleReason:'upstream_circuit_open'};throw Object.assign(new Error('upstream_circuit_open'),{status:503})}
  if(!takeBudget(t)){if(stale)return {...stale,cache:'stale',stale:true,staleReason:'request_budget_locked'};throw Object.assign(new Error('request_budget_locked'),{status:429})}
  try{
    // Cloudflare Workers reject redirect:'error'; use manual and refuse any 3xx so the official host stays fixed.
    const response=await fetchImpl(request.url,{method:'GET',redirect:'manual',headers:{accept:'application/json','user-agent':'EKODI-Statistics/1.0 (+https://ekodi.kr/stats)'},signal:AbortSignal.timeout(UPSTREAM_POLICY.timeoutMs)});
    if(response.status>=300&&response.status<400)throw new Error('upstream_redirect_refused');
    if(!response.ok)throw new Error('upstream_http_'+response.status);
    const result=normalizeWorldBank(await response.json(),request,new Date(t).toISOString());
    state.failures=0;state.lastSuccessAt=new Date(t).toISOString();state.lastGood.set(request.url,result);
    if(state.lastGood.size>200)state.lastGood.delete(state.lastGood.keys().next().value);
    cachePut(key,result,ctx);cachePut(lastGoodKey,result,ctx,UPSTREAM_POLICY.lastGoodTtlSec);
    return {...result,cache:'miss',stale:false};
  }catch(error){
    state.failures++;state.lastFailureAt=new Date(t).toISOString();state.lastError=String(error?.message||error).slice(0,120);
    if(state.failures>=UPSTREAM_POLICY.breakerThreshold)state.openUntil=t+UPSTREAM_POLICY.breakerOpenMs;
    if(stale)return {...stale,cache:'stale',stale:true,staleReason:'upstream_failed'};
    throw Object.assign(new Error('upstream_unavailable'),{status:502,cause:error});
  }
}
const LIVE_KEYS=Object.freeze({kosis:['KOSIS_API_KEY'],ecos:['ECOS_API_KEY'],sgis:['SGIS_CONSUMER_KEY','SGIS_CONSUMER_SECRET'],'public-data':['DATA_GO_KR_SERVICE_KEY'],'kma-data':['DATA_GO_KR_SERVICE_KEY'],'molit-rtms':['DATA_GO_KR_SERVICE_KEY'],'mois-population':['DATA_GO_KR_SERVICE_KEY']}); // 실거래가·주민등록: 2026-12-31 활용신청 승인 후 운영 응답 확인
function liveSources(env){const has=k=>Boolean(env&&typeof env[k]==='string'&&env[k].trim());return sources.map(s=>LIVE_KEYS[s.id]&&LIVE_KEYS[s.id].every(has)?{...s,mode:'live_adapter'}:s)}
// 연결 상태는 정적 목록이 아니라 실제 인증키 유무로 판단한다(2026-12-11: KOSIS 연결 후에도 '인증키 필요'로 표시되던 문제).
export function statsHealth(now=Date.now(),env={}){
  const srcs=liveSources(env);
  return {service:'ekodi-stats',engine:ENGINE_VERSION,checkedAt:new Date(now).toISOString(),
    sources:{live:srcs.filter(s=>s.mode==='live_adapter').map(s=>s.id),credentialRequired:srcs.filter(s=>s.mode==='credential_required').map(s=>s.id),catalogOnly:srcs.filter(s=>s.mode==='catalog_only').map(s=>s.id)},
    worldBank:{breakerOpen:now<state.openUntil,consecutiveFailures:state.failures,lastSuccessAt:state.lastSuccessAt,lastFailureAt:state.lastFailureAt,lastError:state.lastError,isolateCachedSeries:state.lastGood.size},
    budget:{costPerCall:UPSTREAM_POLICY.costPerCall,windowMs:UPSTREAM_POLICY.windowMs,maxCallsPerWindow:UPSTREAM_POLICY.maxCallsPerWindow,usedInWindow:now-state.windowStart<UPSTREAM_POLICY.windowMs?state.used:0,scope:'per_worker_isolate'},
    upstreams:Object.fromEntries([...upstreamStates.entries()].map(([k,v])=>[k,{breakerOpen:now<v.openUntil,consecutiveFailures:v.failures,lastSuccessAt:v.lastSuccessAt,lastFailureAt:v.lastFailureAt,lastError:v.lastError}])),
    storage:{uploadedDataStored:false}};
}
// ---------- KOSIS runtime (own breaker/budget; key only from env.KOSIS_API_KEY) ----------
export const KOSIS_POLICY=Object.freeze({costPerCall:0,windowMs:60000,maxCallsPerWindow:20,breakerThreshold:3,breakerOpenMs:30000,timeoutMs:12000,snapshotTtl:24*3600,seriesTtl:6*3600,lastGoodTtlSec:30*86400});
const kstate={windowStart:0,used:0,failures:0,openUntil:0,lastSuccessAt:null,lastFailureAt:null,lastError:null};
export function resetKosisStateForTest(){Object.assign(kstate,{windowStart:0,used:0,failures:0,openUntil:0,lastSuccessAt:null,lastFailureAt:null,lastError:null})}
export const kosisConnected=env=>Boolean(env&&typeof env.KOSIS_API_KEY==='string'&&env.KOSIS_API_KEY.trim());
async function kosisFetchRows(url,ttl,{fetchImpl,ctx,now}){
  const key='https://ekodi.kr/__stats_cache/kosis?u='+encodeURIComponent(kosisCacheId(url)),lgKey=key+'&lastgood=1';
  const hit=await cacheGet(key);if(hit)return {rows:hit,cache:'hit',stale:false};
  const t=now(),stale=await cacheGet(lgKey);
  if(t<kstate.openUntil){if(stale)return {rows:stale,cache:'stale',stale:true,staleReason:'upstream_circuit_open'};throw Object.assign(new Error('upstream_circuit_open'),{status:503})}
  if(t-kstate.windowStart>=KOSIS_POLICY.windowMs){kstate.windowStart=t;kstate.used=0}
  if(kstate.used>=KOSIS_POLICY.maxCallsPerWindow){if(stale)return {rows:stale,cache:'stale',stale:true,staleReason:'request_budget_locked'};throw Object.assign(new Error('request_budget_locked'),{status:429})}
  kstate.used++;
  try{
    const res=await fetchImpl(url,{method:'GET',redirect:'manual',headers:{accept:'application/json','user-agent':'EKODI-Statistics/1.0 (+https://ekodi.kr/stats)'},signal:AbortSignal.timeout(KOSIS_POLICY.timeoutMs)});
    if(res.status>=300&&res.status<400)throw new Error('upstream_redirect_refused');
    if(!res.ok)throw new Error('upstream_http_'+res.status);
    const rows=parseKosisRows(await res.json());
    kstate.failures=0;kstate.lastSuccessAt=new Date(t).toISOString();cachePut(key,rows,ctx,ttl);cachePut(lgKey,rows,ctx,KOSIS_POLICY.lastGoodTtlSec);
    return {rows,cache:'miss',stale:false};
  }catch(error){
    const msg=String(error?.message||error).slice(0,80);
    // A KOSIS error payload (bad key, bad parameter) is our request's fault, not an outage: do not trip the breaker.
    if(!/^kosis_error_/.test(msg)){kstate.failures++;if(kstate.failures>=KOSIS_POLICY.breakerThreshold)kstate.openUntil=t+KOSIS_POLICY.breakerOpenMs}
    kstate.lastFailureAt=new Date(t).toISOString();kstate.lastError=msg;
    if(stale)return {rows:stale,cache:'stale',stale:true,staleReason:'upstream_failed'};
    throw Object.assign(new Error(/^kosis_error_/.test(msg)?msg:'upstream_unavailable'),{status:502});
  }
}
export async function loadKosisPopulation(env,{regions=DEFAULT_KOSIS_REGIONS,months=24,fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!kosisConnected(env))throw Object.assign(new Error('kosis_not_connected'),{status:503});
  const apiKey=env.KOSIS_API_KEY.trim(),spec=KOSIS_POPULATION,opt={fetchImpl,ctx,now};
  const snap=await kosisFetchRows(kosisUrl(apiKey,{objL1:'ALL',itmId:'ALL',newEstPrdCnt:1},spec),KOSIS_POLICY.snapshotTtl,opt);
  const {found,missing,ambiguous}=resolveRegions(regions,regionIndex(snap.rows,spec));
  if(!found.length)throw Object.assign(new Error('regions_not_found'),{status:404,missing,ambiguous});
  const ser=await kosisFetchRows(kosisUrl(apiKey,{objL1:found.map(r=>r.code).join('+'),itmId:'ALL',newEstPrdCnt:months},spec),KOSIS_POLICY.seriesTtl,opt);
  const out=normalizeKosisSeries(ser.rows,spec,found,new Date(now()).toISOString());
  // Fill the months before a region-code change from the previous codes (official values only).
  let lineageNote=null;
  try{
    const short=out.series.filter(x=>x.points.length&&x.points.length<months);
    if(short.length){
      const firstNew=short.map(x=>x.points[0].period).sort()[0],prev=shiftMonth(firstNew,-1);
      const oldSnap=await kosisFetchRows(kosisUrl(apiKey,{objL1:'ALL',itmId:'ALL',startPrdDe:prev,endPrdDe:prev},spec),KOSIS_POLICY.lastGoodTtlSec,opt);
      const oldIdx=regionIndex(oldSnap.rows,spec),oldCodes=new Map();
      for(const x of short){const names=predecessorNames(x.name);const r=resolveRegions(names,oldIdx);if(r.found.length===names.length)oldCodes.set(x.name,r.found)}
      const codes=[...new Set([...oldCodes.values()].flat().map(x=>x.code))];
      if(codes.length&&codes.length<=8){
        const oldSer=await kosisFetchRows(kosisUrl(apiKey,{objL1:codes.join('+'),itmId:'ALL',startPrdDe:shiftMonth(firstNew,-months),endPrdDe:prev},spec),KOSIS_POLICY.lastGoodTtlSec,opt);
        out.series=stitchSeries(out.series,oldSer.rows,oldCodes,spec,months);
      }
    }
  }catch(error){lineageNote=String(error?.message||error).slice(0,60)}
  return {...out,lineageError:lineageNote,missing,ambiguous,cache:ser.cache,stale:ser.stale||snap.stale,staleReason:ser.staleReason||snap.staleReason||null};
}
export async function listKosisRegions(env,{fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!kosisConnected(env))throw Object.assign(new Error('kosis_not_connected'),{status:503});
  const snap=await kosisFetchRows(kosisUrl(env.KOSIS_API_KEY.trim(),{objL1:'ALL',itmId:'ALL',newEstPrdCnt:1},KOSIS_POPULATION),KOSIS_POLICY.snapshotTtl,{fetchImpl,ctx,now});
  const idx=regionIndex(snap.rows,KOSIS_POPULATION);
  return {regions:[...idx.entries()].map(([name,codes])=>({name,ambiguous:codes.length>1})),count:idx.size,stale:snap.stale};
}
// ---------- 공통 원출처 호출기 (ECOS·SGIS·공공데이터·기상청 공용, 2026-12-11) ----------
// 원출처별 차단기·호출예산을 따로 두고, 마지막 정상값 30일 보관, 인증키는 캐시키·로그에서 제거한다.
// '<source>_error_*' 응답(키·요청 문제)은 장애가 아니므로 차단기를 열지 않는다.
const SOURCE_POLICY=Object.freeze({windowMs:60000,maxCallsPerWindow:30,breakerThreshold:3,breakerOpenMs:30000,timeoutMs:12000,lastGoodTtlSec:30*86400});
const upstreamStates=new Map();
function upState(name){if(!upstreamStates.has(name))upstreamStates.set(name,{windowStart:0,used:0,failures:0,openUntil:0,lastSuccessAt:null,lastFailureAt:null,lastError:null});return upstreamStates.get(name)}
export function resetUpstreamStateForTest(){upstreamStates.clear()}
export function upstreamHealth(name,now=Date.now()){const st=upState(name);return {breakerOpen:now<st.openUntil,consecutiveFailures:st.failures,lastSuccessAt:st.lastSuccessAt,lastFailureAt:st.lastFailureAt,lastError:st.lastError}}
export async function sourceFetch(name,url,ttl,{parse,cacheId,fetchImpl,ctx,now,text=false}){
  const st=upState(name);
  const key='https://ekodi.kr/__stats_cache/'+name+'?u='+encodeURIComponent(cacheId(url)),lgKey=key+'&lastgood=1';
  const hit=await cacheGet(key);if(hit)return {data:hit,cache:'hit',stale:false};
  const t=now(),stale=await cacheGet(lgKey);
  if(t<st.openUntil){if(stale)return {data:stale,cache:'stale',stale:true,staleReason:'upstream_circuit_open'};throw Object.assign(new Error('upstream_circuit_open'),{status:503})}
  if(t-st.windowStart>=SOURCE_POLICY.windowMs){st.windowStart=t;st.used=0}
  if(st.used>=SOURCE_POLICY.maxCallsPerWindow){if(stale)return {data:stale,cache:'stale',stale:true,staleReason:'request_budget_locked'};throw Object.assign(new Error('request_budget_locked'),{status:429})}
  st.used++;
  try{
    const res=await fetchImpl(url,{method:'GET',redirect:'manual',headers:{accept:'application/json','user-agent':'EKODI-Statistics/1.0 (+https://ekodi.kr/stats)'},signal:AbortSignal.timeout(SOURCE_POLICY.timeoutMs)});
    if(res.status>=300&&res.status<400)throw new Error('upstream_redirect_refused');
    if(!res.ok){ // 공공데이터포털 게이트웨이는 활용신청 전 키에 401/403과 사유 본문을 돌려준다 → 사유를 숨기지 않는다
      if((name==='molit'||name==='mois')&&[400,401,403].includes(res.status)){let b='';try{b=(await res.text()).slice(0,600)}catch{}
        const m=b.match(/<returnAuthMsg>([^<]{1,80})<\/returnAuthMsg>|<resultMsg>([^<]{1,80})<\/resultMsg>|"(?:resultMsg|message)"\s*:\s*"([^"]{1,80})"/);
        throw new Error('datagokr_error_http_'+res.status+(m?'_'+String(m[1]||m[2]||m[3]).replace(/[^0-9A-Za-z_]/g,'').slice(0,40):''))}
      throw new Error('upstream_http_'+res.status)}
    const data=parse(text?await res.text():await res.json());
    st.failures=0;st.lastSuccessAt=new Date(t).toISOString();cachePut(key,data,ctx,ttl);cachePut(lgKey,data,ctx,SOURCE_POLICY.lastGoodTtlSec);
    return {data,cache:'miss',stale:false};
  }catch(error){
    const msg=String(error?.message||error).slice(0,80),own=msg.startsWith(name+'_error_')||(name==='molit'||name==='mois')&&msg.startsWith('datagokr_error_'); // 실거래가·주민등록은 공공데이터포털 게이트웨이 오류 형식을 쓴다
    if(!own){st.failures++;if(st.failures>=SOURCE_POLICY.breakerThreshold)st.openUntil=t+SOURCE_POLICY.breakerOpenMs}
    st.lastFailureAt=new Date(t).toISOString();st.lastError=msg;
    if(stale)return {data:stale,cache:'stale',stale:true,staleReason:'upstream_failed'};
    throw Object.assign(new Error(own?msg:'upstream_unavailable'),{status:502,detail:msg}); // detail: 원인 진단용(키 미포함)
  }
}
export const ecosConnected=env=>Boolean(env&&typeof env.ECOS_API_KEY==='string'&&env.ECOS_API_KEY.trim());
export async function loadEcosIndicators(env,{months=24,fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!ecosConnected(env))throw Object.assign(new Error('ecos_not_connected'),{status:503});
  const apiKey=env.ECOS_API_KEY.trim(),d=new Date(now()),end=ecosYm(d),startD=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()-months,1)),start=ecosYm(startD);
  const series=[],missing=[];let stale=false;
  for(const sp of ECOS_SERIES){
    try{const r=await sourceFetch('ecos',ecosUrl(apiKey,sp,start,end),6*3600,{parse:parseEcos,cacheId:ecosCacheId,fetchImpl,ctx,now});
      const n=normalizeEcos(sp,r.data);if(n.points.length)series.push(n);else missing.push({id:sp.id,reason:'no_data'});stale=stale||r.stale}
    catch(error){missing.push({id:sp.id,reason:String(error?.message||error).slice(0,60)})}
  }
  if(!series.length)throw Object.assign(new Error(missing[0]?.reason||'ecos_failed'),{status:502,missing});
  return {source:'ecos',publisher:'한국은행 경제통계시스템(ECOS)',sourceUrl:'https://ecos.bok.or.kr/',retrievedAt:new Date(now()).toISOString(),series,missing,stale};
}
// ---------- 공공데이터포털: 상가(상권)정보·기상청 ASOS (2026-12-11) ----------
export const datagokrConnected=env=>Boolean(env&&typeof env.DATA_GO_KR_SERVICE_KEY==='string'&&env.DATA_GO_KR_SERVICE_KEY.trim());
const DG_PROVINCES=['전남광주통합특별시','전라남도'];
export async function loadLocalStores(env,{sigungu='무안군',highlight='청계면',list=false,fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!datagokrConnected(env))throw Object.assign(new Error('datagokr_not_connected'),{status:503});
  const key=env.DATA_GO_KR_SERVICE_KEY.trim(),opt={fetchImpl,ctx,now,text:true,cacheId:datagokrCacheId};
  const cty=(await sourceFetch('datagokr',storeBoundaryUrl(key,'cty'),7*86400,{...opt,parse:parseStoreText})).data.items;
  let hits=cty.filter(r=>String(r.signguNm||'').trim()===sigungu);
  if(hits.length>1)hits=hits.filter(r=>DG_PROVINCES.includes(String(r.ctprvnNm||'').trim()));
  if(hits.length!==1||!/^\d{5}$/.test(String(hits[0].signguCd||'')))throw Object.assign(new Error('regions_not_found'),{status:404});
  const code=String(hits[0].signguCd),all=[];let total=0,stale=false;
  for(let page=1;page<=20;page++){
    const r=await sourceFetch('datagokr',storeListUrl(key,{divId:'signguCd',code,pageNo:page,numOfRows:1000}),7*86400,{...opt,parse:parseStoreText});
    stale=stale||r.stale;all.push(...r.data.items);total=r.data.totalCount||total;if(!r.data.items.length||all.length>=total)break;
  }
  const sum=summarizeStores(all,{highlight});
  return {source:'datagokr-store',publisher:'소상공인시장진흥공단 상가(상권)정보 (공공데이터포털)',sourceUrl:'https://www.data.go.kr/data/15012005/openapi.do',
    retrievedAt:new Date(now()).toISOString(),sigungu,sigunguCd:code,highlight,complete:all.length>=total,reportedTotal:total,stale,...sum,...(list?{stores:listStores(all,{dong:highlight})}:{})};
}
const kstDate=(ms,days)=>{const d=new Date(ms+9*3600e3-days*86400e3);return d.toISOString().slice(0,10).replace(/-/g,'')};
export async function loadWeather(env,{station='mokpo',days=30,fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!datagokrConnected(env))throw Object.assign(new Error('datagokr_not_connected'),{status:503});
  const st=ASOS_STATIONS[station];if(!st)throw Object.assign(new Error('invalid_station'),{status:400});
  const end=kstDate(now(),1),start=kstDate(now(),days); // ASOS 일자료는 전날까지 제공
  const r=await sourceFetch('datagokr',asosUrl(env.DATA_GO_KR_SERVICE_KEY.trim(),{station:st.id,start,end}),6*3600,{fetchImpl,ctx,now,text:true,cacheId:datagokrCacheId,parse:parseAsosText});
  const daysOut=normalizeAsos(r.data);if(!daysOut.length)throw Object.assign(new Error('no_observed_data'),{status:404});
  const v=k=>daysOut.map(d=>d[k]).filter(x=>x!=null);const avg=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length*10)/10:null;
  return {source:'kma-asos',publisher:'기상청 지상(종관, ASOS) 일자료 (공공데이터포털)',sourceUrl:'https://www.data.go.kr/data/15059093/openapi.do',
    retrievedAt:new Date(now()).toISOString(),station:st.ko,stationEn:st.en,stationId:st.id,start,end,stale:r.stale,
    summary:{avgTa:avg(v('avgTa')),minTa:v('minTa').length?Math.min(...v('minTa')):null,maxTa:v('maxTa').length?Math.max(...v('maxTa')):null,sumRn:Math.round(v('sumRn').reduce((x,y)=>x+y,0)*10)/10,rainDays:daysOut.filter(d=>(d.sumRn||0)>=0.1).length},days:daysOut};
}
// ---------- 국토교통부 실거래가 · 행정안전부 주민등록 인구 (EKODI-STATS-003, 2026-12-31) ----------
const kstYm=(ms,back)=>{const d=new Date(ms+9*3600e3);d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()-back);return d.toISOString().slice(0,7).replace('-','')};
// 2026-12-31 운영 확인: 전남광주통합특별시 출범(2026.07)으로 법정동코드가 새로 바뀌어 옛 무안군 코드(46840)는
// 2026.07 이후 실거래 0건·주민등록 NODATA였다. 새 코드는 이름으로 찾고(상가정보 시군구 목록), 옛 코드는 이전 기간용으로 함께 쓴다.
async function muanCodes(env,opt){
  const out=[];
  try{const key=env.DATA_GO_KR_SERVICE_KEY.trim();
    const cty=(await sourceFetch('datagokr',storeBoundaryUrl(key,'cty'),7*86400,{...opt,text:true,cacheId:datagokrCacheId,parse:parseStoreText})).data.items;
    for(const r of cty)if(String(r.signguNm||'').trim()===MUAN.ko&&DG_PROVINCES.includes(String(r.ctprvnNm||'').trim())&&/^\d{5}$/.test(String(r.signguCd||'')))out.push(String(r.signguCd));
  }catch{}
  for(const c of String(env.MUAN_LAWD_CODES||'').split(','))if(/^\d{5}$/.test(c.trim()))out.push(c.trim());
  out.push(MUAN.newLawd,MUAN.lawd);
  return [...new Set(out)];
}
export async function loadAptTrades(env,{months=6,fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!datagokrConnected(env))throw Object.assign(new Error('datagokr_not_connected'),{status:503});
  const key=env.DATA_GO_KR_SERVICE_KEY.trim(),opt={fetchImpl,ctx,now,text:true,cacheId:realdataCacheId,parse:parseAptTradeText};
  const yms=Array.from({length:Math.max(1,Math.min(12,months))},(_,i)=>kstYm(now(),months-1-i));
  const codes=await muanCodes(env,{fetchImpl,ctx,now});
  const jobs=yms.flatMap((ym,i)=>codes.map(lawd=>({ym,lawd,ttl:i===yms.length-1?6*3600:7*86400})));
  const settled=await Promise.allSettled(jobs.map(j=>sourceFetch('molit',aptTradeUrl(key,{lawd:j.lawd,ym:j.ym}),j.ttl,opt)));
  const usedCodes=new Set();
  const res=yms.map(ym=>{const mine=settled.map((r,k)=>({r,j:jobs[k]})).filter(x=>x.j.ym===ym);
    const good=mine.filter(x=>x.r.status==='fulfilled');
    if(!good.length)return mine[0]?.r||{status:'rejected',reason:new Error('molit_failed')};
    for(const g of good)if(g.r.value.data.length)usedCodes.add(g.j.lawd);
    return {status:'fulfilled',value:{data:good.flatMap(g=>g.r.value.data),stale:good.some(g=>g.r.value.stale)}}});
  const ok=res.map((r,i)=>r.status==='fulfilled'?{ym:yms[i],rows:r.value.data,stale:r.value.stale}:null).filter(Boolean);
  if(!ok.length){const e=res.find(r=>r.status==='rejected')?.reason;throw Object.assign(new Error(String(e?.message||'molit_failed').slice(0,60)),{status:e?.status||502})}
  const sum=summarizeAptTrades(ok);
  return {source:'molit-rtms',publisher:'국토교통부 아파트 매매 실거래가 자료 (공공데이터포털)',sourceUrl:'https://www.data.go.kr/data/15126469/openapi.do',
    retrievedAt:new Date(now()).toISOString(),region:MUAN.ko,lawdCd:[...usedCodes][0]||codes[0],lawdCodesTried:codes,from:ok[0].ym,to:ok[ok.length-1].ym,missingMonths:yms.filter(y=>!ok.some(o=>o.ym===y)),
    stale:ok.some(o=>o.stale),note:'계약일 기준 신고 자료로, 최근 달은 신고기한(30일) 때문에 더 늘어날 수 있습니다. 해제된 거래는 뺐습니다.',...sum};
}
export async function loadResidentPopulation(env,{fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!datagokrConnected(env))throw Object.assign(new Error('datagokr_not_connected'),{status:503});
  const key=env.DATA_GO_KR_SERVICE_KEY.trim(),opt={fetchImpl,ctx,now,text:true,cacheId:u=>realdataCacheId(u)+'&shape=page2',parse:parseStdgPopPage};
  let last=null;const tried=[];const codes=await muanCodes(env,{fetchImpl,ctx,now});
  for(const back of [1,2,3])for(const code of codes){ // 매월 말일 집계 → 지난달부터, 새 코드 먼저
    const ym=kstYm(now(),back);
    try{const first=await sourceFetch('mois',stdgPopUrl(key,{stdgCd:code+'00000',ym,lv:3,pageNo:1}),12*3600,opt);
      let rest=[];
      if(first.data.totalCount){const pages=Math.min(15,Math.ceil(first.data.totalCount/100));
        rest=await Promise.all(Array.from({length:Math.max(0,pages-1)},(_,i)=>sourceFetch('mois',stdgPopUrl(key,{stdgCd:code+'00000',ym,lv:3,pageNo:i+2}),12*3600,opt)));}
      else for(let p=2,prev=first;p<=15&&prev.data.rows.length>=100;p++){prev=await sourceFetch('mois',stdgPopUrl(key,{stdgCd:code+'00000',ym,lv:3,pageNo:p}),12*3600,opt);rest.push(prev)} // totalCount를 못 읽으면 100줄 미만 페이지까지
      const r={stale:first.stale||rest.some(x=>x.stale)},rows=[first,...rest].flatMap(x=>x.data.rows);
      if(first.data.totalCount&&rows.length<Math.min(first.data.totalCount,1500))throw Object.assign(new Error('mois_incomplete_'+rows.length+'_of_'+first.data.totalCount),{status:502});
      const focus=sumArea(rows,MUAN.focus);
      if(!rows.length){last=new Error('no_rows_'+ym);tried.push(code+'@'+ym+':no_rows');continue}
      const total=rows.every(x=>x.pop!=null)?rows.reduce((a,x)=>a+x.pop,0):null;
      return {source:'mois-jumin',publisher:'행정안전부 법정동별 주민등록 인구 및 세대현황 (공공데이터포털)',sourceUrl:'https://www.data.go.kr/data/15108071/openapi.do',
        retrievedAt:new Date(now()).toISOString(),ym,region:MUAN.ko,stdgCd:code+'00000',rowCount:rows.length,totalCount:first.data.totalCount,stale:r.stale,focus,
        areas:rows.map(x=>({name:x.name,pop:x.pop,hh:x.hh,male:x.male,female:x.female})).sort((a,b)=>(b.pop||0)-(a.pop||0)).slice(0,20),total};
    }catch(e){last=e;tried.push(code+'@'+ym+':'+String(e?.detail||e?.message||'failed').replace(/[^0-9A-Za-z_@:.-]/g,'').slice(0,50))} // 후보 코드·달마다 끝까지 시도
  }
  throw Object.assign(new Error(String(last?.message||'mois_failed').slice(0,60)),{status:last?.status||502,tried});
}
// ---------- 오늘의 지표 brief (EKODI-STATS-001, 2026-12-25) ----------
// 모든 에코디 사이트가 공통으로 쓰는 가벼운 요약. 각 항목은 이미 검증된 원출처 어댑터의 캐시를 재사용하고,
// 실패한 항목은 빼고 보낸다(가상 수치 없음). 공개 통계라 자격증명 없이 어느 에코디 도메인에서도 읽을 수 있다.
export async function loadStatsBrief(env,{fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  const opt={fetchImpl,ctx,now},items=[];
  const [sg,st,ec,wx]=await Promise.allSettled([
    sgisConnected(env)?loadSgisLocal(env,opt):Promise.reject(new Error('off')),
    datagokrConnected(env)?loadLocalStores(env,opt):Promise.reject(new Error('off')),
    ecosConnected(env)?loadEcosIndicators(env,{...opt,months:13}):Promise.reject(new Error('off')),
    datagokrConnected(env)?loadWeather(env,opt):Promise.reject(new Error('off'))]);
  if(sg.status==='fulfilled'){const c=sg.value.rows.find(r=>r.name==='청계면');
    if(c&&c.population!=null)items.push({id:'cheonggye_population',ko:'청계면 인구',en:'Cheonggye pop.',value:c.population,unit:'명',basis:sg.value.populationYear+'년 총조사',source:'SGIS'});}
  if(st.status==='fulfilled'){const c=st.value.byDong.find(r=>r.name==='청계면');
    if(c)items.push({id:'cheonggye_stores',ko:'청계면 점포',en:'Cheonggye shops',value:c.count,unit:'곳',basis:'상가(상권)정보',source:'소상공인시장진흥공단'});}
  if(ec.status==='fulfilled'){for(const id of ['base_rate','usdkrw']){const s=ec.value.series.find(x=>x.id===id);const p=s&&[...s.points].reverse().find(x=>x.value!=null);
    if(p)items.push({id,ko:id==='base_rate'?'기준금리':'원/달러',en:id==='base_rate'?'Base rate':'KRW/USD',value:p.value,unit:id==='base_rate'?'%':'원',basis:p.period.slice(0,4)+'.'+p.period.slice(4),source:'한국은행 ECOS'});}}
  if(wx.status==='fulfilled'&&wx.value.summary.avgTa!=null)items.push({id:'mokpo_temp30',ko:'목포 30일 평균기온',en:'Mokpo 30-day temp',value:wx.value.summary.avgTa,unit:'℃',basis:'~'+wx.value.end.slice(4,6)+'.'+wx.value.end.slice(6),source:'기상청 ASOS'});
  return {service:'ekodi-stats',generatedAt:new Date(now()).toISOString(),link:'https://ekodi.kr/stats',items};
}
// ---------- 사이트별 주제 통계 (EKODI-STATS-002, 2026-12-27) ----------
// 바닥글 「에코디통계」 팝업이 그 사이트 주제에 맞는 공식 수치와 관련 국가통계표를 함께 보여준다.
// 필요한 어댑터만 부르고, 실패한 항목은 빼며(가상 수치 없음), 응답에 키를 싣지 않는다.
const fmtYm=p=>String(p).slice(0,4)+'.'+String(p).slice(4,6);
function lastAndYearAgo(points){const pts=(points||[]).filter(x=>x.value!=null);const last=pts[pts.length-1];if(!last)return null;
  const want=shiftMonth(last.period,-12),prev=pts.find(x=>x.period===want);
  return {last,diff:prev?last.value-prev.value:null,yoy:prev&&prev.value?Math.round((last.value-prev.value)/prev.value*10000)/100:null}}
const signed=v=>(v>0?'+':'')+Number(v).toLocaleString('ko-KR');
export async function loadSiteTopic(env,site,{fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  const topic=resolveSiteTopic(site),opt={fetchImpl,ctx,now},want=new Set(topic.items);
  const off=Promise.reject(new Error('off'));off.catch(()=>{});
  const [sg,st,kp,ec,wx,tb,apt,jm]=await Promise.allSettled([
    ['cheonggye_population','cheonggye_avg_age','cheonggye_households','cheonggye_companies','cheonggye_workers'].some(id=>want.has(id))&&sgisConnected(env)?loadSgisLocal(env,opt):off,
    (want.has('cheonggye_stores')||want.has('cheonggye_top_industry'))&&datagokrConnected(env)?loadLocalStores(env,opt):off,
    (want.has('muan_population')||want.has('region_yoy'))&&kosisConnected(env)?loadKosisPopulation(env,{...opt,regions:['전남광주통합특별시','무안군'],months:13}):off,
    (want.has('base_rate')||want.has('cpi')||want.has('usdkrw'))&&ecosConnected(env)?loadEcosIndicators(env,{...opt,months:13}):off,
    (want.has('mokpo_temp30')||want.has('mokpo_rain30'))&&datagokrConnected(env)?loadWeather(env,opt):off,
    kosisConnected(env)?sourceFetch('kosis',kosisSearchUrl(env.KOSIS_API_KEY.trim(),topic.search,4,topic.org||''),24*3600,{...opt,cacheId:kosisSearchCacheId,parse:p=>parseKosisSearch(p,4)}):off,
    (want.has('muan_apt_deals')||want.has('muan_apt_price'))&&datagokrConnected(env)?loadAptTrades(env,opt):off,
    want.has('cheonggye_resident_pop')&&datagokrConnected(env)?loadResidentPopulation(env,opt):off]);
  const pool=new Map(),put=(id,x)=>pool.set(id,{id,...x});
  if(sg.status==='fulfilled'){const c=sg.value.rows.find(r=>r.name==='청계면'),y=sg.value.populationYear,by=sg.value.businessYear;
    if(c?.population!=null)put('cheonggye_population',{ko:'청계면 인구',en:'Cheonggye population',value:c.population,unit:'명',basis:y+'년 총조사',source:'SGIS'});
    if(c?.avgAge!=null)put('cheonggye_avg_age',{ko:'청계면 평균연령',en:'Cheonggye average age',value:c.avgAge,unit:'세',basis:y+'년 총조사',source:'SGIS'});
    if(c?.households!=null)put('cheonggye_households',{ko:'청계면 가구',en:'Cheonggye households',value:c.households,unit:'가구',basis:y+'년 총조사',source:'SGIS'});
    if(c?.companies!=null)put('cheonggye_companies',{ko:'청계면 사업체',en:'Cheonggye businesses',value:c.companies,unit:'곳',basis:by+'년 사업체조사',source:'SGIS'});
    if(c?.workers!=null)put('cheonggye_workers',{ko:'청계면 종사자',en:'Cheonggye workers',value:c.workers,unit:'명',basis:by+'년 사업체조사',source:'SGIS'});}
  if(st.status==='fulfilled'){const c=st.value.byDong.find(r=>r.name==='청계면'),top=st.value.highlightIndustries?.[0];
    if(c)put('cheonggye_stores',{ko:'청계면 점포',en:'Cheonggye shops',value:c.count,unit:'곳',basis:'상가(상권)정보',source:'소상공인시장진흥공단'});
    if(top)put('cheonggye_top_industry',{ko:'청계면 최다 업종 · '+top.name,en:'Top industry · '+top.name,value:top.count,unit:'곳',basis:'상가(상권)정보',source:'소상공인시장진흥공단'});}
  if(kp.status==='fulfilled'){const ser=n=>kp.value.series.find(x=>x.name===n);
    const m=lastAndYearAgo(ser('무안군')?.points),r=lastAndYearAgo(ser('전남광주통합특별시')?.points);
    if(m)put('muan_population',{ko:'무안군 인구',en:'Muan population',value:m.last.value,unit:'명',basis:fmtYm(m.last.period)+(m.diff!=null?' · 1년 '+signed(m.diff)+'명'+(m.yoy?' ('+signed(m.yoy)+'%)':''):''),source:'KOSIS 주민등록인구'});
    if(r&&r.yoy!=null)put('region_yoy',{ko:'전남광주 인구 1년 변화',en:'Jeonnam-Gwangju 1-yr change',value:r.yoy,unit:'%',basis:fmtYm(r.last.period),source:'KOSIS 주민등록인구'});}
  if(ec.status==='fulfilled'){const L={base_rate:['기준금리','Base rate','%'],cpi:['소비자물가지수','Consumer price index','2020=100'],usdkrw:['원/달러','KRW/USD','원']};
    for(const id of ['base_rate','cpi','usdkrw']){const s=ec.value.series.find(x=>x.id===id),p=s&&[...s.points].reverse().find(x=>x.value!=null);
      if(p)put(id,{ko:L[id][0],en:L[id][1],value:p.value,unit:L[id][2],basis:fmtYm(p.period),source:'한국은행 ECOS'});}}
  if(wx.status==='fulfilled'){const w=wx.value,end='~'+w.end.slice(4,6)+'.'+w.end.slice(6);
    if(w.summary.avgTa!=null)put('mokpo_temp30',{ko:'목포 30일 평균기온',en:'Mokpo 30-day temp',value:w.summary.avgTa,unit:'℃',basis:end,source:'기상청 ASOS'});
    if(w.summary.sumRn!=null)put('mokpo_rain30',{ko:'목포 30일 강수량 · '+w.summary.rainDays+'일',en:'Mokpo 30-day rain · '+w.summary.rainDays+' days',value:w.summary.sumRn,unit:'mm',basis:end,source:'기상청 ASOS'});}
  if(apt.status==='fulfilled'&&apt.value.latest){const a=apt.value,l=a.latest,ym=l.ym.slice(0,4)+'.'+l.ym.slice(4);
    put('muan_apt_deals',{ko:'무안군 아파트 매매',en:'Muan apartment sales',value:l.count,unit:'건',basis:ym+' 계약 · 신고 진행 중',source:'국토교통부 실거래가'});
    if(a.medianPrice!=null)put('muan_apt_price',{ko:'무안군 아파트 중위 매매가',en:'Muan median apt price',value:a.medianPrice,unit:'만원',basis:a.from.slice(0,4)+'.'+a.from.slice(4)+'~'+ym+' · '+a.total+'건',source:'국토교통부 실거래가'});}
  if(jm.status==='fulfilled'&&jm.value.focus?.pop!=null){const f=jm.value.focus,ym=jm.value.ym;
    put('cheonggye_resident_pop',{ko:'청계면 주민등록 인구',en:'Cheonggye registered pop.',value:f.pop,unit:'명',basis:ym.slice(0,4)+'.'+ym.slice(4)+' 말'+(f.hh!=null?' · '+f.hh.toLocaleString('ko-KR')+'세대':''),source:'행정안전부 주민등록'});
    pool.delete('cheonggye_population');} // 월별 주민등록 수치가 있으면 연 1회 총조사 수치는 겹쳐 보이지 않게 뺀다
  const items=topic.items.map(id=>pool.get(id)).filter(Boolean);
  const tables=tb.status==='fulfilled'?tb.value.data:[];
  return {service:'ekodi-stats',generatedAt:new Date(now()).toISOString(),site:topic.site,
    topic:{id:topic.id,ko:topic.ko,en:topic.en,lead:topic.lead,leadEn:topic.leadEn,search:topic.search},
    link:'https://ekodi.kr/stats'+(topic.site?'?site='+topic.site:''),items,tables,
    tablesLink:'https://kosis.kr/search/search.do?query='+encodeURIComponent(topic.search)};
}
// ---------- SGIS 읍면동 통계 (2026-12-11) ----------
export const sgisConnected=env=>Boolean(env&&typeof env.SGIS_CONSUMER_KEY==='string'&&env.SGIS_CONSUMER_KEY.trim()&&typeof env.SGIS_CONSUMER_SECRET==='string'&&env.SGIS_CONSUMER_SECRET.trim());
const sgisToken={token:null,expiresAt:0};
export function resetSgisTokenForTest(){sgisToken.token=null;sgisToken.expiresAt=0}
async function sgisAccessToken(env,fetchImpl,now,force=false){
  if(!force&&sgisToken.token&&(!sgisToken.expiresAt||sgisToken.expiresAt>now()+60000))return sgisToken.token;
  const res=await fetchImpl(sgisAuthUrl(env.SGIS_CONSUMER_KEY.trim(),env.SGIS_CONSUMER_SECRET.trim()),{method:'GET',redirect:'manual',headers:{accept:'application/json'},signal:AbortSignal.timeout(SOURCE_POLICY.timeoutMs)});
  if(!res.ok)throw Object.assign(new Error('upstream_http_'+res.status),{status:502});
  const t=parseSgisAuth(await res.json());sgisToken.token=t.token;sgisToken.expiresAt=t.expiresAt;return t.token;
}
async function sgisStats(env,opt,q){
  const go=async force=>{const tok=await sgisAccessToken(env,opt.fetchImpl,opt.now,force);
    return (await sourceFetch('sgis',sgisStatsUrl(tok,q),24*3600,{parse:parseSgisStats,cacheId:sgisCacheId,...opt})).data};
  try{return normalizeSgisRows(await go(false))}
  catch(error){if(/^sgis_error_-40[01]/.test(String(error.message))){return normalizeSgisRows(await go(true))}throw error}
}
async function sgisLevel(env,opt,year,sigungu){
  const provinces=await sgisStats(env,opt,{year,lowSearch:1});if(!provinces.length)return null;
  const prov=findByName(provinces,SGIS_PROVINCE_NAMES);if(!prov)return {missing:'province'};
  const sggs=await sgisStats(env,opt,{year,admCd:prov.code,lowSearch:1});const sgg=findByName(sggs,[sigungu]);if(!sgg)return {missing:'sigungu'};
  const dongs=await sgisStats(env,opt,{year,admCd:sgg.code,lowSearch:1});
  return {year,province:prov,sigungu:sgg,dongs};
}
export async function loadSgisLocal(env,{sigungu='무안군',fetchImpl=globalThis.fetch,ctx,now=()=>Date.now()}={}){
  if(!sgisConnected(env))throw Object.assign(new Error('sgis_not_connected'),{status:503});
  const opt={fetchImpl,ctx,now},thisYear=new Date(now()).getUTCFullYear();
  let pop=null;for(let y=Math.min(2025,thisYear);y>=2020&&!(pop&&pop.dongs);y--){const r=await sgisLevel(env,opt,y,sigungu);if(r&&r.dongs&&r.dongs.length)pop=r}
  if(!pop)throw Object.assign(new Error('regions_not_found'),{status:404});
  let corp=null;for(let y=Math.min(2024,thisYear);y>=2018&&!corp;y--){const r=await sgisLevel(env,opt,y,sigungu);if(r&&r.dongs&&r.dongs.some(d=>d.corp_cnt!=null))corp=r}
  const byName=new Map((corp?.dongs||[]).map(d=>[d.name,d]));
  const rows=pop.dongs.map(d=>({name:d.name,code:d.code,population:d.tot_ppltn,avgAge:d.avg_age,households:d.tot_family,
    companies:byName.get(d.name)?.corp_cnt??null,workers:byName.get(d.name)?.employee_cnt??null}));
  return {source:'sgis',publisher:'국가데이터처 통계지리정보서비스(SGIS)',sourceUrl:'https://sgis.mods.go.kr/',retrievedAt:new Date(now()).toISOString(),
    province:pop.province.name,sigungu:pop.sigungu.name,populationYear:pop.year,businessYear:corp?.year??null,
    total:{population:pop.sigungu.tot_ppltn,avgAge:pop.sigungu.avg_age,households:pop.sigungu.tot_family,companies:corp?.sigungu.corp_cnt??null,workers:corp?.sigungu.employee_cnt??null},rows};
}
function parseKosisQuery(url){
  const raw=url.searchParams.get('regions');const regions=raw?String(raw).split(',').map(x=>x.trim()).filter(Boolean):[...DEFAULT_KOSIS_REGIONS];
  if(regions.length<1||regions.length>8||regions.some(r=>r.length>20||!/^[가-힣0-9·()]+$/.test(r)))throw new TypeError('invalid_regions');
  const months=Number(url.searchParams.get('months')||24);if(!Number.isInteger(months)||months<1||months>60)throw new TypeError('invalid_period');
  return {regions,months};
}
export function statsCatalog(env){
  const live=kosisConnected(env);
  const srcs=liveSources(env);
  const path=live?regionPath.map(r=>r.status==='needs_kosis_key'?{...r,status:'live'}:r):regionPath;
  return {menus:STATS_MENUS,sources:srcs,regionPath:path,kosis:{connected:live,table:live?{label:KOSIS_POPULATION.label,publisher:KOSIS_POPULATION.publisher}:null},ecos:{connected:ecosConnected(env)},sgis:{connected:sgisConnected(env)},datagokr:{connected:datagokrConnected(env)},countries,indicators:Object.entries(indicators).map(([id,v])=>({id,...v})),
    limits:{maxCountries:8,maxYears:30,analysis:LIMITS},asOf:'2026-12-05'};
}
function parseSeriesQuery(url){
  const list=String(url.searchParams.get('countries')||'KOR').toUpperCase().split(/[,;\s]+/).filter(Boolean);
  const year=new Date().getUTCFullYear();
  const end=Number(url.searchParams.get('end')||year-1),start=Number(url.searchParams.get('start')||end-14);
  return {indicator:String(url.searchParams.get('indicator')||'population'),countries:list,start,end};
}

export async function routeStats(request,env,ctx,{fetchImpl=globalThis.fetch}={}){
  const url=new URL(request.url);
  if(!isStatsPath(url.pathname))return null;
  const path=url.pathname;
  if(path===PREFIX+'/api/analyze'){
    if(request.method!=='POST')return json({ok:false,error:'method_not_allowed'},405,{allow:'POST'});
    if(!String(request.headers.get('content-type')||'').toLowerCase().startsWith('application/json'))return json({ok:false,error:'json_required'},415);
    const declared=Number(request.headers.get('content-length')||0);
    if(declared>LIMITS.maxTextBytes+20000)return json({ok:false,error:'payload_too_large'},413);
    let body;try{const text=await request.text();if(text.length>LIMITS.maxTextBytes+20000)return json({ok:false,error:'payload_too_large'},413);body=JSON.parse(text)}catch{return json({ok:false,error:'invalid_json'},400)}
    try{return json({ok:true,...analyze(body)})}catch(error){return json({ok:false,error:String(error?.message||'analysis_failed').slice(0,80)},422)}
  }
  if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers:headers('text/plain; charset=utf-8',{allow:'GET, HEAD','cache-control':'no-store'})});
  const head=request.method==='HEAD';
  if(path===PREFIX+'/app.css')return new Response(head?null:STATS_CSS,{headers:headers('text/css; charset=utf-8')});
  if(path===PREFIX+'/app.js')return new Response(head?null:STATS_JS,{headers:headers('text/javascript; charset=utf-8')});
  if(path===PREFIX+'/api/catalog')return json(statsCatalog(env),200,{'cache-control':'public, max-age=600'});
  if(path===PREFIX+'/api/health')return json({ok:true,...statsHealth(Date.now(),env),kosis:{connected:kosisConnected(env),breakerOpen:Date.now()<kstate.openUntil,consecutiveFailures:kstate.failures,lastSuccessAt:kstate.lastSuccessAt,lastFailureAt:kstate.lastFailureAt,lastError:kstate.lastError},ecos:{connected:ecosConnected(env),...upstreamHealth('ecos')},sgis:{connected:sgisConnected(env),...upstreamHealth('sgis')},datagokr:{connected:datagokrConnected(env),...upstreamHealth('datagokr')}});
  // STATS-LINK-CHECK-001 (owner 2026-12-26 「링크연결상태 확인」): server checks each source link, cached 6h.
  if(path===PREFIX+'/api/links')return json({ok:true,...await checkSourceLinks({fetchImpl})},200,{'cache-control':'public, max-age=1800'});
  if(path===PREFIX+'/api/brief'){
    const body=await loadStatsBrief(env,{fetchImpl,ctx});
    return json({ok:true,...body},200,{'cache-control':'public, max-age=1800','access-control-allow-origin':'*','vary':'Origin'});
  }
  if(path===PREFIX+'/api/topic'){
    const raw=url.searchParams.get('site')||'';const body=await loadSiteTopic(env,raw,{fetchImpl,ctx});
    return json({ok:true,...body},200,{'cache-control':'public, max-age=1800','access-control-allow-origin':'*','vary':'Origin'});
  }
  if(path===PREFIX+'/api/stores/local'){
    try{return json({ok:true,...await loadLocalStores(env,{fetchImpl,ctx,list:url.searchParams.get('list')==='1'})},200,{'cache-control':'public, max-age=3600'})}
    catch(error){return json({ok:false,error:String(error?.message||'stores_failed').slice(0,60),source:'datagokr'},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/molit/apt'){
    try{return json({ok:true,...await loadAptTrades(env,{fetchImpl,ctx})},200,{'cache-control':'public, max-age=3600','access-control-allow-origin':'*'})}
    catch(error){return json({ok:false,error:String(error?.message||'molit_failed').slice(0,60),source:'molit'},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/mois/population'){
    try{return json({ok:true,...await loadResidentPopulation(env,{fetchImpl,ctx})},200,{'cache-control':'public, max-age=3600','access-control-allow-origin':'*'})}
    catch(error){return json({ok:false,error:String(error?.message||'mois_failed').slice(0,60),source:'mois',...(Array.isArray(error.tried)?{tried:error.tried.slice(0,9)}:{})},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/weather/daily'){
    try{return json({ok:true,...await loadWeather(env,{fetchImpl,ctx})},200,{'cache-control':'public, max-age=1800'})}
    catch(error){return json({ok:false,error:String(error?.message||'weather_failed').slice(0,60),source:'datagokr'},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/sgis/local'){
    const sg=String(url.searchParams.get('sigungu')||'무안군');if(!/^[가-힣]{2,10}$/.test(sg))return json({ok:false,error:'invalid_region'},400);
    try{return json({ok:true,...await loadSgisLocal(env,{sigungu:sg,fetchImpl,ctx})},200,{'cache-control':'public, max-age=3600'})}
    catch(error){return json({ok:false,error:String(error?.message||'sgis_failed').slice(0,60),source:'sgis'},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/ecos/indicators'){
    const months=Number(url.searchParams.get('months')||24);if(!Number.isInteger(months)||months<1||months>60)return json({ok:false,error:'invalid_period'},400);
    try{return json({ok:true,...await loadEcosIndicators(env,{months,fetchImpl,ctx})},200,{'cache-control':'public, max-age=900'})}
    catch(error){return json({ok:false,error:String(error?.message||'ecos_failed').slice(0,60),source:'ecos',missing:error.missing},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/kosis/regions'){
    try{return json({ok:true,...await listKosisRegions(env,{fetchImpl,ctx})},200,{'cache-control':'public, max-age=3600'})}
    catch(error){return json({ok:false,error:String(error?.message||'kosis_failed').slice(0,60)},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/kosis/population'){
    let q;try{q=parseKosisQuery(url)}catch(error){return json({ok:false,error:String(error?.message||'invalid_query')},400)}
    try{const data=await loadKosisPopulation(env,{...q,fetchImpl,ctx});return json({ok:true,...data},200,{'cache-control':'public, max-age=900'})}
    catch(error){return json({ok:false,error:String(error?.message||'kosis_failed').slice(0,60),source:'kosis',missing:error.missing,ambiguous:error.ambiguous},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/series'){
    let query;try{query=parseSeriesQuery(url);worldBankRequest(query)}catch(error){return json({ok:false,error:String(error?.message||'invalid_query')},400)}
    try{const series=await loadSeries(query,{fetchImpl,ctx});return json({ok:true,series},200,{'cache-control':'public, max-age=900'})}
    catch(error){return json({ok:false,error:error.message==='upstream_unavailable'?'upstream_unavailable':error.message,source:'world-bank'},error.status||502,{'retry-after':'60'})}
  }
  if(path===PREFIX+'/api/compare'){
    // Server-side compatibility check for two indicator ids (definition/unit guard).
    const ids=String(url.searchParams.get('indicators')||'').split(',').filter(id=>Object.hasOwn(indicators,id)).slice(0,4);
    return json({ok:true,...comparability(ids.map(id=>({source:'world-bank',indicator:indicators[id].code,unit:indicators[id].unit})))});
  }
  if(path===PREFIX+'/')return new Response(null,{status:308,headers:{location:new URL(PREFIX+url.search,url).toString(),'cache-control':'no-store','x-ekodi-route':STATS_ROUTE}});
  if(path!==PREFIX)return new Response(head?null:'Not Found',{status:404,headers:headers('text/plain; charset=utf-8',{'cache-control':'no-store'})});
  return new Response(head?null:statsHtml(),{headers:headers('text/html; charset=utf-8',{'content-security-policy':PAGE_CSP})});
}

const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
export function statsHtml(){
  const cards=STATS_MENUS.map((m,i)=>`<button type="button" class="st-tab" role="tab" data-menu="${m.id}" aria-selected="${i===0}"><span class="st-tab-n">${String(i+1).padStart(2,'0')}</span><span data-ko="${esc(m.ko)}" data-en="${esc(m.en)}">${esc(m.ko)}</span></button>`).join('');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>에코디통계 EKODI Statistics</title><meta name="description" content="대한민국·세계 공식 통계를 출처·기준일과 함께 검색·비교하고, 내 데이터를 재현 가능한 계산 엔진으로 분석합니다.">
<link rel="canonical" href="https://ekodi.kr/stats"><link rel="stylesheet" href="/stats/app.css"></head><body>
<main class="st-wrap" id="ekodiStats">
<header class="st-hero"><div class="st-hero-top"><p class="st-brand">EKODI <b>Statistics</b></p><button type="button" class="st-lang" id="stLang" aria-label="Language">EN</button></div>
<h1 data-ko="데이터로 공동체의 내일을 읽다" data-en="Read tomorrow's community through data">데이터로 공동체의 내일을 읽다</h1>
<form class="st-search" id="stSearch" role="search"><input id="stQuery" type="search" autocomplete="off" placeholder="예: 한국 65세 이상 인구 비율, 일본 기대수명, GDP 성장률" aria-label="통합 통계 검색"><button type="submit" data-ko="검색" data-en="Search">검색</button></form>
<ul class="st-suggest" id="stSuggest" hidden></ul></header>
<section class="st-brief st-topic" id="stTopic" aria-label="사이트 관련 통계" hidden></section>
<section class="st-brief" id="stBrief" aria-label="오늘의 지표"></section>
<nav class="st-tabs" role="tablist" aria-label="통계 메뉴">${cards}</nav>
<section class="st-panel" id="stPanel" aria-live="polite"><p class="st-muted">불러오는 중…</p></section>
<p class="st-foot"><span data-ko="표시되는 수치는 원출처 API 응답 또는 계산 엔진 결과이며, 가상 수치를 쓰지 않습니다. 미연동 기관은 '미연동'으로 표시합니다." data-en="All figures come from official source APIs or the deterministic engine; no synthetic numbers are shown. Unconnected sources are labelled as such.">표시되는 수치는 원출처 API 응답 또는 계산 엔진 결과이며, 가상 수치를 쓰지 않습니다. 미연동 기관은 '미연동'으로 표시합니다.</span> <a href="/trend">에코디 트렌드(변화 감지·전망) →</a></p>
</main><script src="/stats/app.js" defer></script></body></html>`;
}

export const STATS_CSS=`:root{--st-ink:#0f1b2d;--st-sub:#5a6577;--st-line:#e3e8ef;--st-bg:#f6f8fb;--st-accent:#1f5eff;--st-gold:#c9a24a}
.st-wrap{max-width:1120px;margin:0 auto;padding:0 16px 56px;font-family:"Pretendard","Noto Sans KR",system-ui,sans-serif;color:var(--st-ink);line-height:1.55}
.st-hero{margin:16px 0 14px;padding:26px 24px 22px;border-radius:20px;color:#fff;background:radial-gradient(1200px 400px at 90% -20%,rgba(201,162,74,.35),transparent 60%),linear-gradient(135deg,#0b1a33 0%,#13305f 55%,#1d4ea8 100%);box-shadow:0 18px 40px rgba(15,27,45,.18);position:relative}
.st-hero-top{display:flex;justify-content:space-between;align-items:center}
.st-brand{margin:0;letter-spacing:.14em;font-size:.78rem;opacity:.85}.st-brand b{color:var(--st-gold)}
.st-lang{border:1px solid rgba(255,255,255,.4);background:transparent;color:#fff;border-radius:999px;padding:4px 12px;font-weight:700;cursor:pointer}
.st-hero h1{margin:.5em 0 .7em;font-size:clamp(1.35rem,3.2vw,2.1rem);font-weight:800;letter-spacing:-.02em}
.st-search{display:flex;gap:8px;background:#fff;border-radius:14px;padding:6px}
.st-search input{flex:1;min-width:0;border:0;outline:0;font-size:1rem;padding:10px 12px;color:var(--st-ink);background:transparent}
.st-search button{border:0;border-radius:10px;background:var(--st-accent);color:#fff;font-weight:700;padding:0 18px;cursor:pointer}
.st-suggest{list-style:none;margin:8px 0 0;padding:6px;background:#fff;border-radius:12px;color:var(--st-ink);box-shadow:0 10px 30px rgba(0,0,0,.15)}
.st-suggest button{display:block;width:100%;text-align:left;border:0;background:none;padding:8px 10px;border-radius:8px;cursor:pointer;font:inherit;color:inherit}.st-suggest button:hover,.st-suggest button:focus{background:#eef3ff}
.st-tabs{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin:0 0 14px}
.st-tab{display:flex;gap:8px;align-items:center;border:1px solid var(--st-line);background:#fff;border-radius:12px;padding:10px;font:inherit;font-size:.92rem;font-weight:600;color:var(--st-ink);cursor:pointer;text-align:left}
.st-tab-n{font-size:.72rem;color:var(--st-gold);font-weight:800}.st-tab[aria-selected="true"]{background:var(--st-ink);color:#fff;border-color:var(--st-ink)}
.st-panel{background:#fff;border:1px solid var(--st-line);border-radius:16px;padding:18px;min-height:240px}
.st-row{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin:0 0 12px}
.st-field{display:flex;flex-direction:column;gap:4px;font-size:.82rem;color:var(--st-sub)}
.st-field{min-width:0;max-width:100%}.st-field select,.st-field input{max-width:100%;box-sizing:border-box}
.st-panel{overflow-wrap:anywhere;min-width:0}
.st-field select,.st-field input,.st-field textarea{font:inherit;font-size:.95rem;color:var(--st-ink);border:1px solid var(--st-line);border-radius:10px;padding:8px 10px;background:#fff}
.st-field textarea{min-height:120px;width:100%;box-sizing:border-box}
.st-chips{display:flex;flex-wrap:wrap;gap:6px}.st-chip{border:1px solid var(--st-line);background:var(--st-bg);border-radius:999px;padding:4px 10px;font:inherit;font-size:.85rem;cursor:pointer}.st-chip[aria-pressed="true"]{background:var(--st-accent);border-color:var(--st-accent);color:#fff}
.st-btn{border:0;border-radius:10px;background:var(--st-ink);color:#fff;font:inherit;font-weight:700;padding:9px 14px;cursor:pointer}.st-btn.alt{background:#eef2f8;color:var(--st-ink)}
.st-views{display:inline-flex;border:1px solid var(--st-line);border-radius:10px;overflow:hidden}.st-views button{border:0;background:#fff;padding:7px 12px;font:inherit;cursor:pointer}.st-views button[aria-pressed="true"]{background:var(--st-ink);color:#fff}
.st-chart{width:100%;height:auto;display:block;margin:6px 0}.st-chart text{font-size:11px;fill:#5a6577}
.st-legend{display:flex;flex-wrap:wrap;gap:12px;font-size:.85rem;margin:4px 0}.st-legend i{display:inline-block;width:12px;height:3px;border-radius:2px;margin-right:5px;vertical-align:middle}
.st-table{overflow-x:auto}.st-table table{border-collapse:collapse;width:100%;font-size:.9rem;font-variant-numeric:tabular-nums}.st-table th,.st-table td{border-bottom:1px solid var(--st-line);padding:7px 8px;text-align:right;white-space:nowrap}.st-table th:first-child,.st-table td:first-child{text-align:left}.st-table thead th{background:var(--st-bg)}
.st-source{margin-top:12px;padding:12px;border-left:3px solid var(--st-gold);background:#fbf8f0;border-radius:8px;font-size:.84rem;color:var(--st-sub)}.st-source a{color:var(--st-accent);word-break:break-all}
.st-subtabs{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}.st-subtab{border:1px solid var(--st-line);background:#fff;border-radius:999px;padding:7px 14px;font:inherit;font-size:.88rem;font-weight:700;color:var(--st-ink);cursor:pointer;min-height:36px}.st-subtab[aria-selected="true"]{background:var(--st-ink);color:#fff;border-color:var(--st-ink)}.st-subpanel[hidden]{display:none}.st-bad{background:#fee2e2;color:#991b1b}
.st-badge{display:inline-block;padding:1px 8px;border-radius:999px;font-size:.75rem;font-weight:700}.st-live{background:#dcfce7;color:#166534}.st-key{background:#fef3c7;color:#92400e}.st-cat{background:#eef2f8;color:#475569}
.st-list{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:8px}.st-list li{border:1px solid var(--st-line);border-radius:10px;padding:10px}
.st-path{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin:0 0 12px}.st-path span{padding:6px 10px;border-radius:10px;background:var(--st-bg);font-size:.88rem}.st-path b{color:var(--st-gold)}
.st-kosis{margin:0 0 18px}.st-topic{padding:14px 16px;border:1px solid #cfe3d8;border-radius:16px;background:#f3faf6}.st-topic__sub{font-size:.9rem;margin:14px 0 6px}.st-topic__tables{margin:0;padding-left:18px;display:grid;gap:4px;font-size:.88rem}.st-topic__tables small{color:var(--st-sub)}.st-brief{margin:18px 0}.st-brief__title{font-size:1.05rem;margin:0 0 10px}.st-brief__grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}.st-brief__card{border:1px solid var(--st-line,#d6dbe4);border-radius:14px;padding:12px 14px;background:#fff;display:flex;flex-direction:column;gap:4px}.st-brief__label{font-size:.82rem;color:var(--st-sub,#5b6472)}.st-brief__value{font-size:1.35rem;font-variant-numeric:tabular-nums}.st-brief__value small{font-size:.8rem;margin-left:2px;font-weight:600}.st-brief__basis{font-size:.72rem;color:var(--st-sub,#5b6472)}.st-hl th,.st-hl td{background:#fff7d6;font-weight:700}.st-total th,.st-total td{border-top:2px solid var(--st-line,#d6dbe4);font-weight:700}.st-tablewrap{overflow-x:auto}.st-num{text-align:right;font-variant-numeric:tabular-nums}.st-spark{color:#1d4ed8;vertical-align:middle}.st-src{font-size:.8rem;color:var(--st-sub);word-break:break-all}.st-retry{margin-top:8px;padding:8px 14px;border:1px solid var(--st-line,#d6dbe4);border-radius:10px;background:#fff;font:inherit;cursor:pointer}.st-alert{padding:10px 12px;border-radius:10px;background:#fff4f2;color:#9a2b16;font-size:.9rem}.st-muted{color:var(--st-sub);font-size:.88rem}
.st-foot{color:var(--st-sub);font-size:.8rem;margin:14px 2px}
@media (max-width:860px){.st-tabs{grid-template-columns:repeat(4,1fr)}}
@media (max-width:560px){.st-field select,.st-field input{width:100%}.st-hero{padding:20px 16px;border-radius:16px}.st-tabs{grid-template-columns:repeat(3,1fr)}.st-tab{padding:8px;font-size:.82rem}.st-panel{padding:14px}.st-row{flex-direction:column;align-items:stretch}}
@media print{.st-hero,.st-tabs,.st-row,.st-btn,.st-views{display:none!important}.st-panel{border:0}}`;

const LINK_TTL_MS=6*3600*1000;let linkCache=null;
export function resetStatsLinkCache(){linkCache=null}
export async function checkSourceLinks({fetchImpl=fetch,now=Date.now()}={}){
  if(linkCache&&now-linkCache.at<LINK_TTL_MS)return {...linkCache.body,cache:'hit'};
  // 2026-12-27 소유자 화면(소상공인365 520·지방재정365 시간초과=「연결 실패」): 국내 기관 사이트는 해외 클라우드의
  // 자동 접속을 막는 경우가 많다. 실패하면 일반 브라우저 머리글로 한 번 더 확인하고, 그래도 자동 접속을 막는 응답
  // (401·403·405·429, 520~530 원서버 거절, 시간초과)은 '연결 실패'가 아니라 restricted(자동확인 제한·확인필요)로 둔다.
  // 404·410·DNS 실패처럼 주소 자체가 깨진 경우만 연결 실패다.
  const UA=[{'user-agent':'EKODI-Stats-LinkCheck/1.0 (+https://ekodi.kr/stats)'},{'user-agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36','accept-language':'ko-KR,ko;q=0.9'}];
  const once=async(url,h)=>{try{const r=await fetchImpl(url,{method:'GET',redirect:'follow',headers:{accept:'text/html',...h},signal:AbortSignal.timeout(8000)});try{await r.body?.cancel?.()}catch{}return {status:r.status}}
    catch(error){return {status:0,error:error?.name==='TimeoutError'?'timeout':'unreachable'}}};
  const okStatus=st=>st>=200&&st<400;
  const restrictedOf=x=>[401,403,405,429].includes(x.status)||(x.status>=520&&x.status<=530)||x.error==='timeout';
  const links=await Promise.all(sources.map(async s=>{
    let x=await once(s.url,UA[0]);
    if(!okStatus(x.status)){const y=await once(s.url,UA[1]);if(okStatus(y.status)||!x.status&&y.status)x=y}
    const out={id:s.id,status:x.status,ok:okStatus(x.status)};
    if(x.error)out.error=x.error;
    if(!out.ok&&restrictedOf(x))out.restricted=true;
    return out;
  }));
  const body={checkedAt:new Date(now).toISOString(),links};linkCache={at:now,body};return {...body,cache:'miss'};
}
export const STATS_JS=`(()=>{'use strict';
const $=id=>document.getElementById(id);let C=null,lang='ko',menu='korea',view='chart',last=null;
const sel={indicator:'population',countries:['KOR'],start:0,end:0};
const T={ko:{ind:'지표',ctry:'국가·지역 (최대 8)',from:'시작',to:'끝',run:'조회',chart:'그래프',table:'표',csv:'CSV 다운로드',fav:'관심 통계 저장',src:'출처',loading:'원출처에서 불러오는 중…',retrying:'원출처 응답이 늦어 자동으로 다시 시도하는 중…',retry:'다시 시도',noData:'해당 기간 자료가 없습니다(원출처 결측).',err:'원출처 응답을 받지 못했습니다. 잠시 후 다시 시도하세요.',stale:'원출처 장애로 직전 확인본을 표시합니다',year:'연도',missing:'결측',cmpNo:'단위·정의가 달라 비교할 수 없습니다'},
 en:{ind:'Indicator',ctry:'Countries (max 8)',from:'From',to:'To',run:'Show',chart:'Chart',table:'Table',csv:'Download CSV',fav:'Save favorite',src:'Source',loading:'Loading from the official source…',retrying:'The source is slow — retrying automatically…',retry:'Retry',noData:'No data for this period (missing at source).',err:'The official source did not respond. Please retry.',stale:'Source unavailable; showing last verified copy',year:'Year',missing:'missing',cmpNo:'Units or definitions differ; not comparable'}};
const t=k=>T[lang][k];const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const store={get(k,d){try{return JSON.parse(localStorage.getItem(k))||d}catch{return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}};
const indName=i=>lang==='en'?i.labelEn:i.label,ctryName=c=>lang==='en'?c.en:c.ko;
const fmtNum=v=>v==null?t('missing'):Math.abs(v)>=1e9?(v/1e9).toLocaleString(undefined,{maximumFractionDigits:2})+(lang==='en'?' bn':'십억'):Number(v).toLocaleString(undefined,{maximumFractionDigits:2});
const COLORS=['#1f5eff','#c9a24a','#0f9d8a','#d1495b','#7a4fd6','#2f3e57','#e07a1f','#5b8c2a'];
function applyLang(){document.documentElement.lang=lang;document.querySelectorAll('[data-ko]').forEach(n=>{n.textContent=n.dataset[lang]});$('stLang').textContent=lang==='ko'?'EN':'한';$('stQuery').placeholder=lang==='ko'?'예: 한국 65세 이상 인구 비율, 일본 기대수명, GDP 성장률':'e.g. Korea population 65+, Japan life expectancy'}
function tabs(){document.querySelectorAll('.st-tab').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.menu===menu)))}
function go(m){menu=m;tabs();try{history.replaceState(null,'','#'+m)}catch{}render()}
function indicatorsFor(cat){return C.indicators.filter(i=>!cat||i.category===cat)}
function explorer({cat,multi=true,lock=null}){
  const inds=indicatorsFor(cat);if(!inds.some(i=>i.id===sel.indicator))sel.indicator=inds[0].id;
  if(lock)sel.countries=[lock];
  const y=new Date().getFullYear();if(!sel.end){sel.end=y-1;sel.start=y-15}
  const chips=C.countries.map(c=>'<button type="button" class="st-chip" data-c="'+c.code+'" aria-pressed="'+sel.countries.includes(c.code)+'">'+esc(ctryName(c))+'</button>').join('');
  return '<div class="st-row"><label class="st-field">'+t('ind')+'<select id="stInd">'+inds.map(i=>'<option value="'+i.id+'"'+(i.id===sel.indicator?' selected':'')+'>'+esc(indName(i))+'</option>').join('')+'</select></label>'+
   '<label class="st-field">'+t('from')+'<input id="stStart" type="number" min="1960" max="'+(y-1)+'" value="'+sel.start+'"></label><label class="st-field">'+t('to')+'<input id="stEnd" type="number" min="1961" max="'+y+'" value="'+sel.end+'"></label>'+
   '<button class="st-btn" id="stRun" type="button">'+t('run')+'</button><span class="st-views"><button type="button" data-v="chart" aria-pressed="'+(view==='chart')+'">'+t('chart')+'</button><button type="button" data-v="table" aria-pressed="'+(view==='table')+'">'+t('table')+'</button></span></div>'+
   (lock?'':'<div class="st-field" style="margin-bottom:10px">'+t('ctry')+'<div class="st-chips" id="stChips" data-multi="'+multi+'">'+chips+'</div></div>')+'<div id="stOut"></div>';
}
function bindExplorer(){
  $('stInd').onchange=e=>{sel.indicator=e.target.value;load()};$('stRun').onclick=()=>{sel.start=+$('stStart').value;sel.end=+$('stEnd').value;load()};
  document.querySelectorAll('.st-views button').forEach(b=>b.onclick=()=>{view=b.dataset.v;document.querySelectorAll('.st-views button').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));draw()});
  const chips=$('stChips');if(chips)chips.onclick=e=>{const b=e.target.closest('.st-chip');if(!b)return;const c=b.dataset.c;if(sel.countries.includes(c)){if(sel.countries.length>1)sel.countries=sel.countries.filter(x=>x!==c)}else if(sel.countries.length<8)sel.countries=[...sel.countries,c];chips.querySelectorAll('.st-chip').forEach(x=>x.setAttribute('aria-pressed',String(sel.countries.includes(x.dataset.c))));load()};
  load();
}
async function load(){
  const out=$('stOut');if(!out)return;out.innerHTML='<p class="st-muted">'+t('loading')+'</p>';
  const q=new URLSearchParams({indicator:sel.indicator,countries:sel.countries.join(','),start:sel.start,end:sel.end});
  for(let attempt=0;attempt<3;attempt++){
    try{const r=await fetch('/stats/api/series?'+q,{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok)throw Object.assign(new Error(j.error),{status:r.status});last=j.series;draw();return}
    catch(e){const transient=!e.status||e.status>=500||e.status===429;if(transient&&attempt<2){out.innerHTML='<p class="st-muted">'+t('retrying')+'</p>';await new Promise(f=>setTimeout(f,attempt?12000:4000));continue}
      last=null;out.innerHTML='<p class="st-alert">'+t('err')+' ('+esc(e.message)+')</p> <button type="button" class="st-retry" id="stRetry">'+t('retry')+'</button>';const b=$('stRetry');if(b)b.onclick=load;return}
  }
}
function seriesByGeo(){const m=new Map();for(const o of last.observations){if(!m.has(o.geography))m.set(o.geography,{label:o.geographyLabel,points:[]});m.get(o.geography).points.push(o)}return [...m.entries()]}
function chartSvg(){
  const groups=seriesByGeo(),vals=last.observations.filter(o=>o.value!=null);if(!vals.length)return '<p class="st-muted">'+t('noData')+'</p>';
  const W=760,H=320,L=64,R=14,Tp=14,B=34,x0=Math.min(...last.observations.map(o=>o.year)),x1=Math.max(...last.observations.map(o=>o.year));
  let lo=Math.min(...vals.map(o=>o.value)),hi=Math.max(...vals.map(o=>o.value));if(lo===hi){lo-=1;hi+=1}const pad=(hi-lo)*.08;lo=lo>=0&&lo-pad<0?0:lo-pad;hi+=pad;
  const X=y=>L+(x1===x0?0.5:(y-x0)/(x1-x0))*(W-L-R),Y=v=>Tp+(1-(v-lo)/(hi-lo))*(H-Tp-B);
  let g='';for(let i=0;i<=4;i++){const v=lo+(hi-lo)*i/4,yy=Y(v);g+='<line x1="'+L+'" x2="'+(W-R)+'" y1="'+yy+'" y2="'+yy+'" stroke="#e3e8ef"/><text x="'+(L-6)+'" y="'+(yy+4)+'" text-anchor="end">'+esc(fmtNum(v))+'</text>'}
  const step=Math.max(1,Math.ceil((x1-x0)/8));for(let y=x0;y<=x1;y+=step)g+='<text x="'+X(y)+'" y="'+(H-12)+'" text-anchor="middle">'+y+'</text>';
  groups.forEach(([code,s],i)=>{const c=COLORS[i%8];let d='',pen=false;for(const p of s.points){if(p.value==null){pen=false;continue}d+=(pen?'L':'M')+X(p.year).toFixed(1)+' '+Y(p.value).toFixed(1);pen=true}
    g+='<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="2.4" stroke-linejoin="round"/>'+s.points.filter(p=>p.value!=null).map(p=>'<circle cx="'+X(p.year)+'" cy="'+Y(p.value)+'" r="2.6" fill="'+c+'"><title>'+esc(s.label)+' '+p.year+': '+esc(fmtNum(p.value))+'</title></circle>').join('')});
  const legend='<div class="st-legend">'+groups.map(([code,s],i)=>'<span><i style="background:'+COLORS[i%8]+'"></i>'+esc(s.label)+'</span>').join('')+'</div>';
  return legend+'<svg class="st-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+esc(last.label)+'">'+g+'</svg>';
}
function tableHtml(){
  const groups=seriesByGeo(),years=[...new Set(last.observations.map(o=>o.year))].sort((a,b)=>b-a);
  return '<div class="st-table"><table><thead><tr><th>'+t('year')+'</th>'+groups.map(([,s])=>'<th>'+esc(s.label)+'</th>').join('')+'</tr></thead><tbody>'+years.map(y=>'<tr><td>'+y+'</td>'+groups.map(([,s])=>{const p=s.points.find(o=>o.year===y);return '<td>'+esc(p?fmtNum(p.value):'—')+'</td>'}).join('')+'</tr>').join('')+'</tbody></table></div>';
}
function sourceHtml(){const s=last;return '<div class="st-source"><b>'+t('src')+'</b> · '+esc(s.sourceName)+' — '+esc(lang==='en'?s.labelEn:s.label)+' ('+esc(s.indicator)+') · '+esc(lang==='en'?s.unitEn:s.unit)+'<br>'+
 (lang==='en'?'Retrieved ':'조회 시각 ')+esc(s.retrievedAt)+' · '+(lang==='en'?'Provider updated ':'원출처 갱신일 ')+esc(s.providerUpdatedAt||'확인필요')+' · '+esc(s.license)+'<br><a href="'+esc(s.sourceUrl)+'" rel="noopener" target="_blank">'+esc(s.sourceUrl)+'</a>'+(s.stale?'<br><span class="st-badge st-key">'+t('stale')+'</span>':'')+'</div>'}
function draw(){const out=$('stOut');if(!out||!last)return;out.innerHTML=(view==='chart'?chartSvg():tableHtml())+'<div class="st-row" style="margin-top:10px"><button class="st-btn alt" id="stCsv" type="button">'+t('csv')+'</button><button class="st-btn alt" id="stFav" type="button">'+t('fav')+'</button><button class="st-btn alt" id="stFc" type="button">'+(lang==='en'?'Trend forecast (first series)':'추세 예측(첫 계열)')+'</button></div><div id="stFcOut"></div>'+sourceHtml();$('stCsv').onclick=csv;$('stFav').onclick=fav;$('stFc').onclick=forecast}
async function forecast(){const g=seriesByGeo()[0];if(!g)return;const pts=g[1].points.filter(p=>p.value!=null);const csvText='year,value\\n'+pts.map(p=>p.year+','+p.value).join('\\n');const box=$('stFcOut');box.innerHTML='<p class="st-muted">…</p>';try{const r=await fetch('/stats/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({csv:csvText,method:'forecast',columns:['year','value'],options:{horizon:5}})});const j=await r.json();if(!j.ok)throw new Error(j.error);box.innerHTML='<h3>'+esc(g[1].label)+'</h3>'+resultHtml(j)}catch(e){box.innerHTML='<p class="st-alert">'+esc(e.message)+'</p>'}}
function csv(){const rows=[['geography','geography_label','year','value','unit','indicator','source','source_url','retrieved_at','provider_updated_at']];for(const o of last.observations)rows.push([o.geography,o.geographyLabel,o.year,o.value==null?'':o.value,last.unit,last.indicator,last.sourceName,last.sourceUrl,last.retrievedAt,last.providerUpdatedAt||'']);
 const text='\\ufeff'+rows.map(r=>r.map(v=>{v=String(v);return /[",\\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(',')).join('\\r\\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/csv;charset=utf-8'}));a.download='ekodi-stats-'+last.indicator+'.csv';document.body.appendChild(a);a.click();a.remove()}
function fav(){const f=store.get('ekodiStatsFav',[]);const item={indicator:sel.indicator,countries:sel.countries,start:sel.start,end:sel.end};if(!f.some(x=>JSON.stringify(x)===JSON.stringify(item)))f.unshift(item);store.set('ekodiStatsFav',f.slice(0,20));$('stFav').textContent='✓'}
function sourcesList(scope){return '<ul class="st-list">'+C.sources.filter(s=>!scope||s.scope===scope).map(s=>'<li><b>'+esc(s.name)+'</b> '+(s.mode==='live_adapter'?'<span class="st-badge st-live">'+(lang==='en'?'live':'실시간 연동')+'</span>':s.mode==='credential_required'?'<span class="st-badge st-key">'+(lang==='en'?'key required · not connected':'인증키 필요 · 미연동')+'</span>':'<span class="st-badge st-cat">'+(lang==='en'?'catalog only':'출처 안내 · 미연동')+'</span>')+' <span class="st-badge st-cat st-link" data-link-id="'+esc(s.id)+'">'+(lang==='en'?'checking link':'링크 확인 중')+'</span><br><a href="'+esc(s.url)+'" target="_blank" rel="noopener">'+esc(s.url)+'</a></li>').join('')+'</ul>'}
async function deviceCheck(url){try{const c=new AbortController(),t=setTimeout(()=>c.abort(),7000);await fetch(url,{mode:'no-cors',credentials:'omit',cache:'no-store',redirect:'follow',signal:c.signal});clearTimeout(t);return true}catch{return false}}
async function loadLinks(){const marks=document.querySelectorAll('[data-link-id]');if(!marks.length)return;
 try{const r=await fetch('/stats/api/links',{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok)throw new Error('links');const by=new Map(j.links.map(x=>[x.id,x]));
  const when=new Date(j.checkedAt).toLocaleString(lang==='en'?'en-US':'ko-KR');
  marks.forEach(m=>{const x=by.get(m.dataset.linkId);if(!x)return;const blocked=x.restricted||[401,403,405,429].includes(x.status);
   m.className='st-badge st-link '+(x.ok?'st-live':blocked?'st-key':'st-bad');
   m.textContent=x.ok?(lang==='en'?'link OK':'링크 정상'):blocked?(lang==='en'?'bot-restricted · check needed':'자동확인 제한 · 확인필요'):(lang==='en'?'link failed':'연결 실패');
   m.title=(x.status?'HTTP '+x.status:(x.error||''))+' · '+when;
   if(!x.ok&&blocked){const src=C.sources.find(s=>s.id===m.dataset.linkId);if(src)deviceCheck(src.url).then(ok=>{if(!ok)return;m.className='st-badge st-link st-live';m.textContent=lang==='en'?'link OK · checked on this device':'링크 정상 · 내 기기 확인';m.title=(lang==='en'?'The server abroad is blocked; your device reached it':'해외 서버 점검은 막혔지만 이 기기에서는 연결됨')+' · '+new Date().toLocaleString(lang==='en'?'en-US':'ko-KR')})}})}
 catch{marks.forEach(m=>{m.textContent=lang==='en'?'link check unavailable':'링크 확인 불가'})}}
function L(ko,en){return lang==='en'?en:ko}
function subTabs(key,all){const items=all.filter(x=>x[2]);if(items.length<2)return items.map(x=>x[2]).join('');const saved=store.get('ekodiStatsSub',{})[key];const cur=items.some(x=>x[0]===saved)?saved:items[0][0];
 return '<div class="st-subtabs" role="tablist" data-sub="'+key+'">'+items.map(x=>'<button type="button" role="tab" class="st-subtab" data-subtab="'+x[0]+'" aria-selected="'+(x[0]===cur)+'">'+esc(x[1])+'</button>').join('')+'</div>'
  +items.map(x=>'<div class="st-subpanel" data-subpanel="'+x[0]+'"'+(x[0]===cur?'':' hidden')+'>'+x[2]+'</div>').join('')}
function bindSubTabs(){const P=$('stPanel');P.querySelectorAll('.st-subtabs').forEach(bar=>{bar.onclick=e=>{const b=e.target.closest('.st-subtab');if(!b)return;const id=b.dataset.subtab;
 bar.querySelectorAll('.st-subtab').forEach(x=>x.setAttribute('aria-selected',String(x===b)));P.querySelectorAll('[data-subpanel]').forEach(p=>{p.hidden=p.dataset.subpanel!==id});
 const st=store.get('ekodiStatsSub',{});st[bar.dataset.sub]=id;store.set('ekodiStatsSub',st)}})}
const STATUS={live:['실시간 조회','live'],needs_kosis_key:['KOSIS 인증키 연결 후 제공','needs KOSIS key'],needs_sgis_key:['SGIS 인증키 연결 후 제공','needs SGIS key'],needs_local_survey:['자체 설문·현장 데이터로 구축 예정(공식 통계와 구분)','planned local survey']};
const ENGINE_METHODS=[['describe','기술통계','Descriptives',1],['frequency','빈도분석','Frequencies',1],['correlation','상관분석(Pearson)','Correlation',2],['ttest','독립표본 t검정(Welch)','Independent t-test',2],['paired','대응표본 t검정','Paired t-test',2],['chisquare','교차분석·카이제곱','Chi-square',2],['anova','일원분산분석','One-way ANOVA',2],['regression','회귀분석(OLS)','OLS regression',2],['alpha','신뢰도(Cronbach α)','Cronbach alpha',2],['mediation','매개효과(X,M,Y · 부트스트랩)','Mediation (X,M,Y)',3],['moderation','조절효과(Y,X,W)','Moderation (Y,X,W)',3],['factor','요인분석(PCA·Varimax)','Factor analysis',3],['validity','CR·AVE·HTMT (A:a1,a2|B:b1,b2)','CR·AVE·HTMT',2],['bootstrap','부트스트랩 평균 신뢰구간','Bootstrap mean CI',1],['forecast','추세 예측(연도,값)','Trend forecast (year,value)',2]];
function analysisPanel(academic){
  return '<p class="st-muted">'+(lang==='en'?'Paste CSV or choose a file. Data is analysed in memory and never stored.':'CSV를 붙여넣거나 파일(CSV·TSV)을 고르세요. 데이터는 메모리에서만 계산되고 저장되지 않습니다. 엑셀은 CSV로 저장해 올려 주세요.')+'</p>'+
  '<div class="st-row"><label class="st-field">'+(lang==='en'?'File':'파일')+'<input id="stFile" type="file" accept=".csv,.tsv,.txt,text/csv"></label></div><label class="st-field">CSV<textarea id="stCsvText" spellcheck="false" placeholder="group,score\\nA,72\\nB,81"></textarea></label>'+
  '<div class="st-row" style="margin-top:10px"><label class="st-field">'+(lang==='en'?'Method':'분석 방법')+'<select id="stMethod">'+ENGINE_METHODS.filter(m=>academic||['describe','frequency','correlation','ttest','chisquare'].includes(m[0])).map(m=>'<option value="'+m[0]+'">'+(lang==='en'?m[2]:m[1])+'</option>').join('')+'</select></label><label class="st-field">'+(lang==='en'?'Columns (comma, order matters)':'열 이름(쉼표, 순서: 집단/종속 → 독립)')+'<input id="stCols" placeholder="group,score"></label><button class="st-btn" id="stAnalyze" type="button">'+(lang==='en'?'Analyse':'분석')+'</button></div><div id="stResult"></div>';
}
function bindAnalysis(){
  $('stFile').onchange=async e=>{const f=e.target.files[0];if(!f)return;if(f.size>2e6){$('stResult').innerHTML='<p class="st-alert">2MB 이하만 가능합니다</p>';return}$('stCsvText').value=await f.text()};
  $('stAnalyze').onclick=async()=>{const method=$('stMethod').value,raw=$('stCols').value;const body={csv:$('stCsvText').value,method,columns:[],options:{}};
    if(method==='validity'){const cs={};raw.split('|').forEach(part=>{const [k,v]=part.split(':');if(k&&v)cs[k.trim()]=v.split(',').map(x=>x.trim()).filter(Boolean)});body.options.constructs=cs}else body.columns=raw.split(',').map(x=>x.trim()).filter(Boolean);
    $('stResult').innerHTML='<p class="st-muted">…</p>';
    try{const r=await fetch('/stats/api/analyze',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!j.ok)throw new Error(j.error);$('stResult').innerHTML=resultHtml(j)}catch(e){$('stResult').innerHTML='<p class="st-alert">'+esc(e.message)+'</p>'}};
}
const n4=v=>typeof v==='number'?(Math.abs(v)<1e-4&&v!==0?v.toExponential(3):Number(v.toFixed(4)).toString()):esc(v);
function kv(o){return '<div class="st-table"><table><tbody>'+Object.entries(o).filter(([k,v])=>v!==null&&typeof v!=='object').map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+n4(v)+'</td></tr>').join('')+'</tbody></table></div>'}
function resultHtml(j){const r=j.result;let h='';
  if(r.columns)h=r.columns.map(c=>'<h3>'+esc(c.column)+'</h3>'+kv(c)).join('');
  else if(r.rows&&r.rows[0]&&'percent' in r.rows[0])h='<div class="st-table"><table><thead><tr><th>값</th><th>빈도</th><th>%</th></tr></thead><tbody>'+r.rows.map(x=>'<tr><td>'+esc(x.value)+'</td><td>'+x.count+'</td><td>'+n4(x.percent)+'</td></tr>').join('')+'</tbody></table></div>'+kv({valid:r.valid,missing:r.missing});
  else if(r.test==='mediation')h=kv({n:r.n,'a (X→M)':r.a,'a p':r.aP,'b (M→Y)':r.b,'b p':r.bP,"직접효과 c'":r.direct,'직접 p':r.directP,'총효과 c':r.total,'간접효과 a×b':r.indirect,'Sobel z':r.sobelZ,'Sobel p':r.sobelP,'부트스트랩 하한':r.bootstrap.lower,'부트스트랩 상한':r.bootstrap.upper,'반복':r.bootstrap.iterations,'seed':r.bootstrap.seed})+'<p class="st-muted">'+(r.indirectSignificant?'95% 부트스트랩 구간이 0을 포함하지 않습니다(간접효과 유의).':'95% 부트스트랩 구간이 0을 포함합니다(간접효과 유의하지 않음).')+'</p>';
  else if(r.test==='factor_analysis')h=kv({n:r.n,KMO:r.kmo,'추출 요인 수':r.factors,'회전':r.rotation})+'<div class="st-table"><table><thead><tr><th>문항</th>'+Array.from({length:r.factors},(_,i)=>'<th>F'+(i+1)+'</th>').join('')+'<th>공통성</th></tr></thead><tbody>'+r.loadings.map(l=>'<tr><td>'+esc(l.item)+'</td>'+l.loadings.map(v=>'<td>'+n4(v)+'</td>').join('')+'<td>'+n4(l.communality)+'</td></tr>').join('')+'</tbody></table></div><p class="st-muted">고유값: '+r.eigenvalues.map(n4).join(', ')+'</p>';
  else if(r.test==='construct_validity')h='<div class="st-table"><table><thead><tr><th>구성개념</th><th>문항</th><th>α</th><th>CR</th><th>AVE</th></tr></thead><tbody>'+r.constructs.map(c=>'<tr><td>'+esc(c.construct)+'</td><td>'+c.items+'</td><td>'+n4(c.alpha)+'</td><td>'+n4(c.cr)+'</td><td>'+n4(c.ave)+'</td></tr>').join('')+'</tbody></table></div>'+(r.htmt.length?'<div class="st-table"><table><thead><tr><th>HTMT</th><th>값</th></tr></thead><tbody>'+r.htmt.map(x=>'<tr><td>'+esc(x.pair.join(' – '))+'</td><td>'+n4(x.htmt)+'</td></tr>').join('')+'</tbody></table></div>':'')+'<p class="st-muted">기준: CR '+esc(r.criteria.cr)+', AVE '+esc(r.criteria.ave)+', HTMT '+esc(r.criteria.htmt)+'. 적재치는 구성개념별 제1주성분 기준 참고값입니다(PLS 외부적재치와 다를 수 있음).</p>';
  else if(r.test==='linear_trend_forecast')h=kv({n:r.n,'기울기(연간)':r.slope,'기울기 p':r.slopeP,R2:r.r2})+'<div class="st-table"><table><thead><tr><th>연도</th><th>예측</th><th>하한</th><th>상한</th></tr></thead><tbody>'+r.forecast.map(x=>'<tr><td>'+x.year+'</td><td>'+n4(x.value)+'</td><td>'+n4(x.lower)+'</td><td>'+n4(x.upper)+'</td></tr>').join('')+'</tbody></table></div><p class="st-alert">'+esc(r.caution)+'</p>';
  else if(r.coefficients)h='<div class="st-table"><table><thead><tr><th>term</th><th>B</th><th>SE</th><th>t</th><th>p</th></tr></thead><tbody>'+r.coefficients.map(c=>'<tr><td>'+esc(c.name)+'</td><td>'+n4(c.estimate)+'</td><td>'+n4(c.se)+'</td><td>'+n4(c.t)+'</td><td>'+n4(c.p)+'</td></tr>').join('')+'</tbody></table></div>'+kv({n:r.n,R2:r.r2,adjR2:r.adjR2,F:r.F,df1:r.df1,df2:r.df2,p:r.p});
  else h=kv(r)+(r.warning?'<p class="st-alert">기대빈도 5 미만 셀 '+r.lowExpectedCells+'개 — 해석 주의</p>':'');
  return h+'<p class="st-muted">'+esc(j.engine)+' · '+esc(j.note)+'</p>'}
function storesBox(){return C.datagokr&&C.datagokr.connected?'<section class="st-kosis" id="stStores"><h3>'+(lang==='en'?'Shops by town & industry (SEMAS)':'청계면 업종별 점포 수 (소상공인시장진흥공단)')+'</h3><p class="st-muted">'+t('loading')+'</p></section>':''}
function weatherBox(){return C.datagokr&&C.datagokr.connected?'<section class="st-kosis" id="stWeather"><h3>'+(lang==='en'?'Mokpo weather, last 30 days (KMA ASOS)':'목포 최근 30일 날씨 (기상청 ASOS)')+'</h3><p class="st-muted">'+t('loading')+'</p></section>':''}
async function loadPanel(id,url,title,render){const box=$(id);if(!box)return;const h='<h3>'+title+'</h3>';
 for(let attempt=0;attempt<3;attempt++){try{const r=await fetch(url,{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok)throw Object.assign(new Error(j.error),{status:r.status});box.innerHTML=h+render(j)
   +'<p class="st-src">'+(lang==='en'?'Source':'출처')+' · '+esc(j.publisher)+' · '+(lang==='en'?'retrieved':'조회 시각')+' '+esc(j.retrievedAt)+(j.stale?' · '+(lang==='en'?'last verified copy':'원출처 일시 장애로 마지막 검증값 표시'):'')+'<br><a href="'+esc(j.sourceUrl)+'" rel="noopener" target="_blank">'+esc(j.sourceUrl)+'</a></p>';return}
  catch(e){if((!e.status||e.status>=500||e.status===429)&&attempt<2){await new Promise(f=>setTimeout(f,attempt?12000:4000));continue}
   box.innerHTML=h+'<p class="st-alert">'+t('err')+' ('+esc(e.message)+')</p> <button type="button" class="st-retry" data-retry="'+esc(id)+'">'+t('retry')+'</button>';const b=box.querySelector('[data-retry]');if(b)b.onclick=()=>loadPanel(id,url,title,render);return}}}
const nf=v=>v==null?'-':Number(v).toLocaleString('ko-KR');
function loadStores(){return loadPanel('stStores','/stats/api/stores/local',lang==='en'?'Shops by town & industry (SEMAS)':'청계면 업종별 점포 수 (소상공인시장진흥공단)',j=>{
  const ind=j.highlightIndustries.map(x=>'<tr><th scope="row">'+esc(x.name)+'</th><td class="st-num">'+nf(x.count)+'</td></tr>').join('');
  const dong=j.byDong.map(x=>'<tr'+(x.name===j.highlight?' class="st-hl"':'')+'><th scope="row">'+esc(x.name)+'</th><td class="st-num">'+nf(x.count)+'</td></tr>').join('');
  return '<p class="st-muted">'+esc(j.highlight)+' '+(lang==='en'?'stores by industry':'업종 대분류별 점포')+'</p><div class="st-tablewrap"><table class="st-table"><thead><tr><th>'+(lang==='en'?'Industry':'업종')+'</th><th>'+(lang==='en'?'Stores':'점포 수')+'</th></tr></thead><tbody>'+ind+'</tbody></table></div>'
   +'<p class="st-muted">'+esc(j.sigungu)+' '+(lang==='en'?'stores by town':'읍면별 점포')+' · '+(lang==='en'?'total ':'전체 ')+nf(j.total)+(j.complete?'':' ('+(lang==='en'?'partial':'일부')+')')+'</p><div class="st-tablewrap"><table class="st-table"><thead><tr><th>'+(lang==='en'?'Town':'읍면')+'</th><th>'+(lang==='en'?'Stores':'점포 수')+'</th></tr></thead><tbody>'+dong+'</tbody></table></div>'})}
function loadWeatherPanel(){return loadPanel('stWeather','/stats/api/weather/daily',lang==='en'?'Mokpo weather, last 30 days (KMA ASOS)':'목포 최근 30일 날씨 (기상청 ASOS)',j=>{const s=j.summary,d=x=>x.slice(0,4)+'.'+x.slice(4,6)+'.'+x.slice(6);
  return '<p class="st-muted">'+esc(d(j.start))+' ~ '+esc(d(j.end))+' · '+esc(lang==='en'?j.stationEn:j.station)+' ('+esc(j.stationId)+')</p><div class="st-tablewrap"><table class="st-table"><tbody>'
   +'<tr><th scope="row">'+(lang==='en'?'Mean temperature':'평균기온')+'</th><td class="st-num">'+(s.avgTa==null?'-':esc(String(s.avgTa))+'℃')+'</td><td>'+spark(j.days.map(x=>({value:x.avgTa})))+'</td></tr>'
   +'<tr><th scope="row">'+(lang==='en'?'Lowest / highest':'최저 / 최고')+'</th><td class="st-num">'+(s.minTa==null?'-':esc(String(s.minTa)))+' / '+(s.maxTa==null?'-':esc(String(s.maxTa)))+'℃</td><td></td></tr>'
   +'<tr><th scope="row">'+(lang==='en'?'Precipitation':'강수량 합계')+'</th><td class="st-num">'+esc(String(s.sumRn))+'mm</td><td>'+esc(String(s.rainDays))+(lang==='en'?' rain days':'일 강수')+'</td></tr></tbody></table></div>'})}
async function loadTopicRow(){const host=$('stTopic');if(!host)return;const site=new URLSearchParams(location.search).get('site')||'';if(!/^[a-z0-9][a-z0-9-]{0,39}$/.test(site)){host.remove();return}
 try{const r=await fetch('/stats/api/topic?site='+encodeURIComponent(site),{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok||(!j.items.length&&!j.tables.length)){host.remove();return}
  const en=lang==='en',tables=j.tables.filter(x=>String(x.url||'').startsWith('https://kosis.kr/'));
  host.innerHTML='<h2 class="st-brief__title">'+esc((en?'Related statistics · ':'관련 통계 · ')+(en?j.topic.en:j.topic.ko))+'</h2><p class="st-muted">'+esc(en?j.topic.leadEn:j.topic.lead)+'</p>'
   +(j.items.length?'<div class="st-brief__grid">'+j.items.map(x=>'<div class="st-brief__card"><span class="st-brief__label">'+esc(en?x.en:x.ko)+'</span><strong class="st-brief__value">'+esc(Number(x.value).toLocaleString('ko-KR',{maximumFractionDigits:2}))+'<small>'+esc(x.unit)+'</small></strong><span class="st-brief__basis">'+esc(x.source)+' · '+esc(x.basis)+'</span></div>').join('')+'</div>':'')
   +(tables.length?'<h3 class="st-topic__sub">'+(en?'Related national tables (KOSIS)':'관련 국가통계표 (KOSIS)')+'</h3><ul class="st-topic__tables">'+tables.map(x=>'<li><a href="'+esc(x.url)+'" target="_blank" rel="noopener">'+esc(x.title)+'</a> <small>'+esc([x.org,x.from&&x.to?x.from+'~'+x.to:''].filter(Boolean).join(' · '))+'</small></li>').join('')+'</ul>':'');
  host.hidden=false;
 }catch{host.remove()}}
async function loadBriefRow(){const host=$('stBrief');if(!host)return;
 try{const r=await fetch('/stats/api/brief',{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok||!j.items.length){host.remove();return}
  host.innerHTML='<h2 class="st-brief__title">'+(lang==='en'?'Today\u2019s indicators':'오늘의 지표')+'</h2><div class="st-brief__grid">'+j.items.map(x=>'<div class="st-brief__card"><span class="st-brief__label">'+esc(lang==='en'?x.en:x.ko)+'</span><strong class="st-brief__value">'+esc(Number(x.value).toLocaleString('ko-KR',{maximumFractionDigits:2}))+'<small>'+esc(x.unit)+'</small></strong><span class="st-brief__basis">'+esc(x.source)+' · '+esc(x.basis)+'</span></div>').join('')+'</div>';
 }catch{host.remove()}}
function sgisBox(){return C.sgis&&C.sgis.connected?'<section class="st-kosis" id="stSgis"><h3>'+(lang==='en'?'Muan-gun by town (SGIS)':'무안군 읍면별 인구·사업체 (SGIS)')+'</h3><p class="st-muted">'+t('loading')+'</p></section>':''}
async function loadSgis(){const box=$('stSgis');if(!box)return;const title='<h3>'+(lang==='en'?'Muan-gun by town (SGIS)':'무안군 읍면별 인구·사업체 (SGIS)')+'</h3>';const n=v=>v==null?'-':Number(v).toLocaleString('ko-KR');
 for(let attempt=0;attempt<3;attempt++){try{const r=await fetch('/stats/api/sgis/local',{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok)throw Object.assign(new Error(j.error),{status:r.status});
   const rows=j.rows.map(d=>'<tr'+(d.name==='청계면'?' class="st-hl"':'')+'><th scope="row">'+esc(d.name)+'</th><td class="st-num">'+n(d.population)+'</td><td class="st-num">'+(d.avgAge==null?'-':esc(String(d.avgAge)))+'</td><td class="st-num">'+n(d.households)+'</td><td class="st-num">'+n(d.companies)+'</td><td class="st-num">'+n(d.workers)+'</td></tr>').join('');
   box.innerHTML=title+'<div class="st-tablewrap"><table class="st-table"><thead><tr><th>'+(lang==='en'?'Town':'읍면')+'</th><th>'+(lang==='en'?'Population':'인구')+'</th><th>'+(lang==='en'?'Avg age':'평균연령')+'</th><th>'+(lang==='en'?'Households':'가구')+'</th><th>'+(lang==='en'?'Businesses':'사업체')+'</th><th>'+(lang==='en'?'Workers':'종사자')+'</th></tr></thead><tbody>'+rows
    +'<tr class="st-total"><th scope="row">'+esc(j.sigungu)+(lang==='en'?' total':' 전체')+'</th><td class="st-num">'+n(j.total.population)+'</td><td class="st-num">'+(j.total.avgAge==null?'-':esc(String(j.total.avgAge)))+'</td><td class="st-num">'+n(j.total.households)+'</td><td class="st-num">'+n(j.total.companies)+'</td><td class="st-num">'+n(j.total.workers)+'</td></tr></tbody></table></div>'
    +'<p class="st-src">'+(lang==='en'?'Source':'출처')+' · '+esc(j.publisher)+' · '+(lang==='en'?'population/households':'인구·가구')+' '+esc(String(j.populationYear))+(lang==='en'?', businesses ':', 사업체 ')+esc(String(j.businessYear??'-'))+(lang==='en'?' census':'년 총조사')+' · '+(lang==='en'?'retrieved':'조회 시각')+' '+esc(j.retrievedAt)+'<br><a href="'+esc(j.sourceUrl)+'" rel="noopener" target="_blank">'+esc(j.sourceUrl)+'</a></p>';return}
  catch(e){if((!e.status||e.status>=500||e.status===429)&&attempt<2){await new Promise(f=>setTimeout(f,attempt?12000:4000));continue}
   box.innerHTML=title+'<p class="st-alert">'+t('err')+' ('+esc(e.message)+')</p> <button type="button" class="st-retry" id="stSgisRetry">'+t('retry')+'</button>';const b=$('stSgisRetry');if(b)b.onclick=loadSgis;return}}}
function ecosBox(){return C.ecos&&C.ecos.connected?'<section class="st-kosis" id="stEcos"><h3>'+(lang==='en'?'Key economic indicators (Bank of Korea ECOS)':'주요 경제지표 (한국은행 ECOS)')+'</h3><p class="st-muted">'+t('loading')+'</p></section>':''}
async function loadEcos(){const box=$('stEcos');if(!box)return;const title='<h3>'+(lang==='en'?'Key economic indicators (Bank of Korea ECOS)':'주요 경제지표 (한국은행 ECOS)')+'</h3>';
 for(let attempt=0;attempt<3;attempt++){try{const r=await fetch('/stats/api/ecos/indicators?months=24',{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok)throw Object.assign(new Error(j.error),{status:r.status});
   const rows=j.series.map(s=>{const pts=s.points.filter(p=>p.value!=null),lastP=pts[pts.length-1],prev=pts.find(p=>lastP&&p.period===String(Number(lastP.period.slice(0,4))-1)+lastP.period.slice(4));
     const ch=lastP&&prev?(s.unit==='%'?(lastP.value-prev.value).toFixed(2)+'%p':((lastP.value-prev.value)/prev.value*100).toFixed(2)+'%'):'-';
     return '<tr><th scope="row">'+esc(lang==='en'?s.nameEn:s.name)+'</th><td>'+(lastP?esc(ym(lastP.period)):'-')+'</td><td class="st-num">'+(lastP?Number(lastP.value).toLocaleString('ko-KR',{maximumFractionDigits:2})+' '+esc(s.unit):'-')+'</td><td class="st-num">'+esc(ch.startsWith('-')||ch==='-'?ch:'+'+ch)+'</td><td>'+spark(pts)+'</td></tr>'}).join('');
   box.innerHTML=title+'<div class="st-tablewrap"><table class="st-table"><thead><tr><th>'+(lang==='en'?'Indicator':'지표')+'</th><th>'+(lang==='en'?'Month':'기준월')+'</th><th>'+(lang==='en'?'Value':'값')+'</th><th>'+(lang==='en'?'vs 1 year ago':'1년 전 대비')+'</th><th>'+(lang==='en'?'24 months':'최근 24개월')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
    +'<p class="st-src">'+(lang==='en'?'Source':'출처')+' · '+esc(j.publisher)+' · '+(lang==='en'?'retrieved':'조회 시각')+' '+esc(j.retrievedAt)+(j.stale?' · '+(lang==='en'?'last verified copy':'원출처 일시 장애로 마지막 검증값 표시'):'')+'<br><a href="'+esc(j.sourceUrl)+'" rel="noopener" target="_blank">'+esc(j.sourceUrl)+'</a></p>';return}
  catch(e){if((!e.status||e.status>=500||e.status===429)&&attempt<2){await new Promise(f=>setTimeout(f,attempt?12000:4000));continue}
   box.innerHTML=title+'<p class="st-alert">'+t('err')+' ('+esc(e.message)+')</p> <button type="button" class="st-retry" id="stEcosRetry">'+t('retry')+'</button>';const b=$('stEcosRetry');if(b)b.onclick=loadEcos;return}}}
function kosisBox(){return C.kosis&&C.kosis.connected?'<section class="st-kosis" id="stKosis"><h3>'+(lang==='en'?'Resident population by region (KOSIS)':'지역별 주민등록인구 (KOSIS)')+'</h3><p class="st-muted">'+t('loading')+'</p></section>':''}
function spark(points){const v=points.filter(p=>p.value!=null);if(v.length<2)return '';const W=120,H=28,mn=Math.min(...v.map(p=>p.value)),mx=Math.max(...v.map(p=>p.value)),r=mx-mn||1;
 return '<svg class="st-spark" viewBox="0 0 '+W+' '+H+'" width="'+W+'" height="'+H+'" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.6" points="'+v.map((p,i)=>(i*(W-4)/(v.length-1)+2).toFixed(1)+','+(H-2-(p.value-mn)/r*(H-4)).toFixed(1)).join(' ')+'"/></svg>'}
const ym=p=>p.slice(0,4)+'.'+p.slice(4);
async function loadKosis(){const box=$('stKosis');if(!box)return;
 for(let attempt=0;attempt<3;attempt++){try{const r=await fetch('/stats/api/kosis/population?months=24',{headers:{accept:'application/json'}});const j=await r.json();if(!j.ok)throw Object.assign(new Error(j.error),{status:r.status});
   const rows=j.series.map(s=>{const pts=s.points,lastP=pts[pts.length-1],prev=pts.length>12?pts[pts.length-13]:null;const ch=lastP&&prev&&lastP.value!=null&&prev.value?((lastP.value-prev.value)/prev.value*100):null;
     return '<tr><th scope="row">'+esc(s.name)+'</th><td>'+(lastP?esc(ym(lastP.period)):'-')+'</td><td class="st-num">'+(lastP&&lastP.value!=null?Number(lastP.value).toLocaleString('ko-KR'):'-')+'</td><td class="st-num">'+(ch==null?'-':(ch>0?'+':'')+ch.toFixed(2)+'%')+'</td><td>'+spark(pts)+(s.lineage?'<small class="st-muted"> '+esc(ym(s.lineage.changedAt))+(lang==='en'?' code change; earlier: ':' 코드 변경, 이전: ')+esc(s.lineage.predecessors.join('+'))+(s.lineage.method==='sum_of_official_values'?(lang==='en'?' (sum, computed)':' 합산(계산값)'):'')+'</small>':pts.length&&pts.length<24?'<small class="st-muted"> '+esc(ym(pts[0].period))+(lang==='en'?'~ (new region code)':'~ (행정구역 코드 변경 이후)')+'</small>':'')+'</td></tr>'}).join('');
   box.innerHTML='<h3>'+(lang==='en'?'Resident population by region (KOSIS)':'지역별 주민등록인구 (KOSIS)')+'</h3><div class="st-tablewrap"><table class="st-table"><thead><tr><th>'+(lang==='en'?'Region':'지역')+'</th><th>'+(lang==='en'?'Month':'기준월')+'</th><th>'+(lang==='en'?'Population':'총인구수(명)')+'</th><th>'+(lang==='en'?'12-mo change':'1년 전 대비')+'</th><th>'+(lang==='en'?'24 months':'최근 24개월')+'</th></tr></thead><tbody>'+rows+'</tbody></table></div>'
    +'<p class="st-src">'+(lang==='en'?'Source':'출처')+' · '+esc(j.table.publisher)+' — '+esc(j.table.label)+' ('+esc(j.table.tblId)+') · '+(lang==='en'?'retrieved':'조회 시각')+' '+esc(j.retrievedAt)+(j.stale?' · '+(lang==='en'?'last verified copy (source temporarily unavailable)':'원출처 일시 장애로 마지막 검증값 표시'):'')+'<br><a href="'+esc(j.sourceUrl)+'" rel="noopener" target="_blank">'+esc(j.sourceUrl)+'</a></p>';return}
  catch(e){if((!e.status||e.status>=500||e.status===429)&&attempt<2){await new Promise(f=>setTimeout(f,attempt?12000:4000));continue}
   box.innerHTML='<h3>'+(lang==='en'?'Resident population by region (KOSIS)':'지역별 주민등록인구 (KOSIS)')+'</h3><p class="st-alert">'+t('err')+' ('+esc(e.message)+')</p> <button type="button" class="st-retry" id="stKosisRetry">'+t('retry')+'</button>';const b=$('stKosisRetry');if(b)b.onclick=loadKosis;return}}}
function render(){
  const P=$('stPanel');const cat={economy:'economy',population:'population',health:'health',education:'education',environment:'environment'}[menu];
  if(menu==='korea'){P.innerHTML=subTabs('korea',[['kosis',L('KOSIS 인구','KOSIS'),kosisBox()],['ecos',L('한국은행 ECOS','BOK ECOS'),ecosBox()],['trend',L('지표 추세','Indicators'),explorer({lock:'KOR'})],['sources',L('통계 기관','Sources'),sourcesList('kr')]]);bindSubTabs();bindExplorer();loadKosis();loadEcos();loadLinks();return}
  if(menu==='world'){if(sel.countries.length<2)sel.countries=['KOR','JPN','USA','WLD'];P.innerHTML=subTabs('world',[['trend',L('국가 비교','Compare'),explorer({})],['sources',L('국제기구·세계 통계','Sources'),sourcesList('world')]]);bindSubTabs();bindExplorer();loadLinks();return}
  if(cat){const tabs=cat==='economy'?[['ecos',L('한국은행 ECOS','BOK ECOS'),ecosBox()],['stores',L('지역 상권','Local stores'),storesBox()]]:cat==='environment'?[['weather',L('날씨','Weather'),weatherBox()]]:[];tabs.push(['trend',L('지표 추세','Indicators'),explorer({cat})]);P.innerHTML=subTabs(cat,tabs);bindSubTabs();bindExplorer();if(cat==='economy'){loadEcos();loadStores()}if(cat==='environment')loadWeatherPanel();return}
  if(menu==='region'){P.innerHTML='<div class="st-path">'+C.regionPath.map((r,i)=>(i?'<b>›</b>':'')+'<span>'+esc(lang==='en'?r.en:r.ko)+' <small class="st-badge '+(r.status==='live'?'st-live':'st-key')+'">'+esc(STATUS[r.status][lang==='en'?1:0])+'</small></span>').join('')+'</div>'+subTabs('region',[['kosis',L('KOSIS 인구','KOSIS'),kosisBox()],['sgis',L('SGIS 지역','SGIS'),sgisBox()],['stores',L('지역 상권','Local stores'),storesBox()],['weather',L('날씨','Weather'),weatherBox()],['trend',L('지표 추세','Indicators'),explorer({lock:null,multi:true})]]);sel.countries=['WLD','KOR'];bindSubTabs();bindExplorer();loadKosis();loadSgis();loadStores();loadWeatherPanel();return}
  if(menu==='mydata'){P.innerHTML=analysisPanel(false);bindAnalysis();return}
  if(menu==='academic'){P.innerHTML='<p class="st-muted">'+(lang==='en'?'Deterministic engine verified against SciPy/NumPy reference values. Mediation, moderation, factor analysis, CR/AVE/HTMT, bootstrap and forecasting are available; SEM/PLS-SEM is next.':'SciPy·NumPy 기준값과 대조 검증한 자체 계산 엔진입니다. 매개·조절효과, 요인분석, CR·AVE·HTMT, 부트스트래핑, 추세 예측을 제공합니다. SEM·PLS-SEM 경로모형은 다음 단계입니다(현재 미제공).')+'</p>'+analysisPanel(true);bindAnalysis();return}
  if(menu==='ai'){P.innerHTML='<p>'+(lang==='en'?'Search understands plain language and maps it to official indicators. AI never produces statistics: numbers come only from sources or the engine.':'검색창에 문장으로 물으면 공식 지표로 연결합니다. AI는 수치를 만들지 않으며, 모든 숫자는 원출처 또는 계산 엔진에서만 나옵니다. AI 해석 문장 기능은 에코디 AI 연결 후 제공 예정입니다(현재 미제공).')+'</p>';return}
  if(menu==='report'){const f=store.get('ekodiStatsFav',[]);P.innerHTML='<p class="st-muted">'+(lang==='en'?'Saved favorites (this browser). Open one and use print to save a PDF report.':'이 브라우저에 저장한 관심 통계입니다. 열어서 인쇄(PDF 저장)하면 출처가 포함된 보고서가 됩니다.')+'</p>'+(f.length?'<ul class="st-list">'+f.map((x,i)=>{const ind=C.indicators.find(y=>y.id===x.indicator);return '<li><button class="st-btn alt" data-fav="'+i+'" type="button">'+esc(ind?indName(ind):x.indicator)+' · '+esc(x.countries.join(', '))+' · '+x.start+'–'+x.end+'</button></li>'}).join('')+'</ul>':'<p class="st-muted">'+(lang==='en'?'No favorites yet.':'아직 저장한 관심 통계가 없습니다.')+'</p>')+'<div class="st-row" style="margin-top:12px"><button class="st-btn" id="stPrint" type="button">'+(lang==='en'?'Print / PDF':'인쇄 · PDF')+'</button></div><div id="stOut"></div>';
    $('stPrint').onclick=()=>window.print();P.querySelectorAll('[data-fav]').forEach(b=>b.onclick=()=>{Object.assign(sel,f[+b.dataset.fav]);load()});return}
}
const KW=[[/65|고령|노인|aged|elderly/i,'aged65'],[/출산|fertility/i,'fertility'],[/기대수명|수명|life/i,'lifeExpectancy'],[/실업|unemploy/i,'unemployment'],[/1인당|per capita/i,'gdpPerCapita'],[/성장률|growth/i,'gdpGrowth'],[/물가|인플레|inflation|cpi/i,'inflation'],[/수출|export/i,'exports'],[/도시|urban/i,'urban'],[/의료비|health spend/i,'healthSpend'],[/의사|physician/i,'physicians'],[/대학|고등교육|tertiary/i,'tertiary'],[/교육비|education spend/i,'eduSpend'],[/재생|renewable/i,'renewable'],[/산림|숲|forest/i,'forest'],[/인터넷|internet/i,'internet'],[/gdp|국내총생산/i,'gdp'],[/인구|population/i,'population']];
function interpret(q){const ind=(KW.find(([re])=>re.test(q))||[])[1]||null;const cs=C.countries.filter(c=>q.includes(c.ko)||q.toLowerCase().includes(c.en.toLowerCase())||(c.code==='KOR'&&/한국|korea/i.test(q))).map(c=>c.code);return {ind,cs:[...new Set(cs)].slice(0,8)}}
function suggest(q){const box=$('stSuggest');if(!q.trim()){box.hidden=true;return}const ql=q.toLowerCase();const hits=C.indicators.filter(i=>(i.label+' '+i.labelEn+' '+i.code).toLowerCase().includes(ql)).slice(0,6);if(!hits.length){box.hidden=true;return}
 box.innerHTML=hits.map(i=>'<li><button type="button" data-i="'+i.id+'">'+esc(indName(i))+' <small class="st-muted">'+esc(i.code)+'</small></button></li>').join('');box.hidden=false;box.querySelectorAll('button').forEach(b=>b.onclick=()=>{box.hidden=true;sel.indicator=b.dataset.i;go(sel.countries.length>1?'world':'korea')})}
async function init(){
  try{C=await (await fetch('/stats/api/catalog')).json()}catch{$('stPanel').innerHTML='<p class="st-alert">카탈로그를 불러오지 못했습니다.</p>';return}
  document.querySelector('.st-tabs').onclick=e=>{const b=e.target.closest('.st-tab');if(b)go(b.dataset.menu)};
  $('stLang').onclick=()=>{lang=lang==='ko'?'en':'ko';applyLang();render()};
  $('stQuery').oninput=e=>suggest(e.target.value);
  $('stSearch').onsubmit=e=>{e.preventDefault();$('stSuggest').hidden=true;const {ind,cs}=interpret($('stQuery').value);if(ind)sel.indicator=ind;if(cs.length)sel.countries=cs;go(cs.length>1||(cs.length===1&&cs[0]!=='KOR')?'world':'korea')};
  const h=(location.hash||'').slice(1);if(C.menus.some(m=>m.id===h))menu=h;tabs();render();void loadTopicRow();void loadBriefRow();
}
init();})();`;
