import test from 'node:test';
import assert from 'node:assert/strict';
import { routeStats, resetUpstreamStateForTest, statsCatalog, STATS_JS } from '../stats-route.js';
import { storeListUrl, asosUrl, datagokrCacheId, parseStoreText, parseAsosText, listStores } from '../stats-foundry/datagokr.mjs';

const req=p=>new Request('https://ekodi.kr'+p);
const KEY='abcDEF123+/xyz==abcDEF123+/xyz==';
const env={DATA_GO_KR_SERVICE_KEY:KEY};
const res=body=>({ok:true,status:200,text:async()=>typeof body==='string'?body:JSON.stringify(body)});
const store=(i,dong,ind)=>({bizesId:'B'+i,bizesNm:'점포'+i,adongNm:dong,indsLclsNm:ind});
function fake(calls){return async(url)=>{calls.push(url);const u=new URL(url);assert.equal(u.searchParams.get('ServiceKey')||u.searchParams.get('serviceKey'),KEY);
  if(u.pathname.endsWith('/baroApi'))return res({header:{resultCode:'00'},body:{items:[{ctprvnNm:'전남광주통합특별시',signguCd:'46840',signguNm:'무안군'},{ctprvnNm:'서울특별시',signguCd:'11110',signguNm:'종로구'}]}});
  if(u.pathname.endsWith('/storeListInDong')){assert.equal(u.searchParams.get('divId'),'signguCd');assert.equal(u.searchParams.get('key'),'46840');
    const p=+u.searchParams.get('pageNo');const items=p===1?Array.from({length:1000},(_,i)=>store(i,i%3?'삼향읍':'청계면',i%2?'음식':'소매')):Array.from({length:5},(_,i)=>store(1000+i,'청계면','교육'));
    return res({header:{resultCode:'00'},body:{items,totalCount:1005}})}
  if(u.pathname.endsWith('/getWthrDataList'))return res({response:{header:{resultCode:'00'},body:{items:{item:[
    {tm:'2026-12-08',avgTa:'5.0',minTa:'1.0',maxTa:'9.0',sumRn:''},{tm:'2026-12-09',avgTa:'3.0',minTa:'-1.5',maxTa:'7.0',sumRn:'4.5'}]}}}});
  throw Error('unexpected '+url)}}

test('urls strip the service key from cache ids; gateway XML errors become datagokr_error_*',()=>{
  assert.ok(!datagokrCacheId(storeListUrl(KEY,{divId:'signguCd',code:'46840'})).includes('abcDEF'));
  assert.ok(!datagokrCacheId(asosUrl(KEY,{station:'165',start:'20261111',end:'20261210'})).includes('abcDEF'));
  assert.throws(()=>storeListUrl(KEY,{divId:'x',code:'1'}),/invalid_region_code/);
  assert.throws(()=>parseStoreText('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>'),/datagokr_error_SERVICE_KEY_IS_NOT_REGISTERED_ERROR/);
  assert.deepEqual(parseAsosText(JSON.stringify({response:{header:{resultCode:'03'}}})),[]);
});

test('not connected: catalog says so and the APIs refuse',async()=>{
  assert.equal(statsCatalog({}).datagokr.connected,false);
  for(const p of ['/stats/api/stores/local','/stats/api/weather/daily'])assert.equal((await routeStats(req(p),{},null,{fetchImpl:async()=>{throw Error('no')}})).status,503);
});

test('stores: 무안군 resolved by name, all pages read, 청계면 industries counted, key never echoed',async()=>{
  resetUpstreamStateForTest();const calls=[];
  const r=await routeStats(req('/stats/api/stores/local'),env,null,{fetchImpl:fake(calls)});
  const text=await r.text();assert.equal(r.status,200,text);assert.ok(!text.includes('abcDEF'));
  const j=JSON.parse(text);assert.equal(j.total,1005);assert.equal(j.complete,true);
  assert.equal(j.byDong.find(x=>x.name==='청계면').count,339);
  assert.deepEqual(j.highlightIndustries.map(x=>x.name).sort(),['교육','소매','음식']);
  assert.equal(calls.filter(u=>u.includes('storeListInDong')).length,2);
  const cat=statsCatalog(env);assert.equal(cat.sources.find(s=>s.id==='public-data').mode,'live_adapter');
});

test('weather: Mokpo station 165, yesterday as end date (KST), summary computed from official values only',async()=>{
  resetUpstreamStateForTest();const calls=[];
  const r=await routeStats(req('/stats/api/weather/daily'),env,null,{fetchImpl:fake(calls)});
  const j=await r.json();assert.equal(r.status,200,JSON.stringify(j));
  const u=new URL(calls[0]);assert.equal(u.searchParams.get('stnIds'),'165');assert.ok(u.searchParams.get('endDt')<new Date(Date.now()+9*3600e3).toISOString().slice(0,10).replace(/-/g,''));
  assert.deepEqual(j.summary,{avgTa:4,minTa:-1.5,maxTa:9,sumRn:4.5,rainDays:1});
});

test('client shows stores/weather panels only when connected',()=>{
  assert.match(STATS_JS,/function storesBox\(\)\{return C\.datagokr&&C\.datagokr\.connected/);
  assert.match(STATS_JS,/cat==='environment'\?\[\['weather',L\('날씨','Weather'\),weatherBox\(\)\]\]/);assert.doesNotThrow(()=>new Function(STATS_JS));
});

test('상가 목록은 한 행정동의 공개 항목만, 중복 없이',()=>{
  const row={bizesId:'1',bizesNm:'가게',brchNm:'',indsLclsNm:'음식',indsMclsNm:'한식',indsSclsNm:'백반/한정식',adongNm:'청계면',ldongNm:'청계면',rdnmAdr:'승달산길 1',lnoAdr:'도림리 1',lon:'126.4',lat:'34.9'};
  const out=listStores([row,{...row},{...row,bizesId:'2',adongNm:'무안읍'},{...row,bizesId:'3',bizesNm:' '}],{dong:'청계면'});
  assert.deepEqual(out,[{name:'가게',branch:'',group:'음식',industry:'백반/한정식',legalDong:'청계면',road:'승달산길 1',lot:'도림리 1',lat:34.9,lng:126.4}]);
});
