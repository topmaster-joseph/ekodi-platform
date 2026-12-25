import test from 'node:test';
import assert from 'node:assert/strict';
import { routeStats, resetUpstreamStateForTest, statsCatalog, STATS_JS } from '../stats-route.js';
import { ecosUrl, ecosCacheId, parseEcos, ECOS_SERIES } from '../stats-foundry/ecos.mjs';

const req=p=>new Request('https://ekodi.kr'+p);
const KEY='ECOSTESTKEY12345';
const env={ECOS_API_KEY:KEY};
const NOW=Date.UTC(2026,11,11);
const months=(a,n)=>{const out=[];let y=+a.slice(0,4),m=+a.slice(4);for(let i=0;i<n;i++){out.push(String(y)+String(m).padStart(2,'0'));m++;if(m>12){m=1;y++}}return out};
function fake(calls,{badStat=null,err=null,fail=false}={}){return async(url,init)=>{calls.push(url);assert.equal(init.redirect,'manual');
  if(fail)return {ok:false,status:503,json:async()=>({})};
  if(err)return {ok:true,status:200,json:async()=>({RESULT:{CODE:err,MESSAGE:'x'}})};
  const parts=new URL(url).pathname.split('/');assert.equal(parts[3],KEY);
  const stat=parts[8],start=parts[10],end=parts[11];
  if(stat===badStat)return {ok:true,status:200,json:async()=>({RESULT:{CODE:'INFO-200',MESSAGE:'해당하는 데이터가 없습니다.'}})};
  const ps=months(start,25).filter(p=>p<=end);
  return {ok:true,status:200,json:async()=>({StatisticSearch:{list_total_count:ps.length,row:ps.map((p,i)=>({STAT_CODE:stat,TIME:p,DATA_VALUE:String(stat==='722Y001'?3.5-i*0.01:100+i),UNIT_NAME:stat==='722Y001'?'연%':'2020=100'}))}})}}}

test('ecos url keeps the key in the path only, cache id removes it; validation',()=>{
  const u=ecosUrl(KEY,ECOS_SERIES[0],'202412','202612');
  assert.equal(u,'https://ecos.bok.or.kr/api/StatisticSearch/'+KEY+'/json/kr/1/100/722Y001/M/202412/202612/0101000');
  assert.ok(!ecosCacheId(u).includes(KEY));
  assert.throws(()=>ecosUrl('bad key/../',ECOS_SERIES[0],'202412','202612'),/ecos_key_invalid/);
  assert.throws(()=>ecosUrl(KEY,ECOS_SERIES[0],'202612','202412'),/invalid_period/);
  assert.deepEqual(parseEcos({RESULT:{CODE:'INFO-200'}}),[]);
  assert.throws(()=>parseEcos({RESULT:{CODE:'INFO-100',MESSAGE:'인증키가 유효하지 않습니다.'}}),/ecos_error_INFO-100/);
});

test('not connected: catalog says so and the API refuses without calling ECOS',async()=>{
  resetUpstreamStateForTest();
  assert.equal(statsCatalog({}).ecos.connected,false);
  const r=await routeStats(req('/stats/api/ecos/indicators'),{},null,{fetchImpl:async()=>{throw Error('no')}});
  assert.equal(r.status,503);assert.equal((await r.json()).error,'ecos_not_connected');
});

test('connected: live indicators, key never echoed, a wrong series code is reported missing (not faked)',async()=>{
  resetUpstreamStateForTest();const calls=[];
  const cat=statsCatalog(env);assert.equal(cat.ecos.connected,true);assert.equal(cat.sources.find(s=>s.id==='ecos').mode,'live_adapter');
  const r=await routeStats(req('/stats/api/ecos/indicators?months=24'),env,null,{fetchImpl:fake(calls,{badStat:'731Y004'}),now:()=>NOW});
  const text=await r.text();assert.equal(r.status,200,text);assert.ok(!text.includes(KEY));
  const j=JSON.parse(text);assert.deepEqual(j.series.map(s=>s.id),['base_rate','cpi']);assert.deepEqual(j.missing,[{id:'usdkrw',reason:'no_data'}]);
  assert.equal(j.series[0].unit,'연%');assert.ok(j.series[0].points.length>=24);
  const h=await (await routeStats(req('/stats/api/health'),env)).json();assert.ok(h.sources.live.includes('ecos'));assert.equal(h.ecos.connected,true);
});

test('ECOS key error does not open the breaker; outages do and fall back to errors without data',async()=>{
  resetUpstreamStateForTest();
  for(let i=0;i<4;i++){const r=await routeStats(req('/stats/api/ecos/indicators'),env,null,{fetchImpl:fake([],{err:'INFO-100'})});assert.equal(r.status,502);assert.equal((await r.json()).error,'ecos_error_INFO-100')}
  let h=await (await routeStats(req('/stats/api/health'),env)).json();assert.equal(h.ecos.breakerOpen,false);
  await routeStats(req('/stats/api/ecos/indicators'),env,null,{fetchImpl:fake([],{fail:true})});
  h=await (await routeStats(req('/stats/api/health'),env)).json();assert.equal(h.ecos.breakerOpen,true);
  resetUpstreamStateForTest();
});

test('client shows the ECOS panel on 대한민국 통계 and 경제·산업 only when connected',()=>{
  assert.match(STATS_JS,/function ecosBox\(\)\{return C\.ecos&&C\.ecos\.connected/);
  assert.match(STATS_JS,/cat==='economy'\?\[\['ecos',L\('한국은행 ECOS','BOK ECOS'\),ecosBox\(\)\]/);assert.match(STATS_JS,/stEcosRetry/);
  assert.doesNotThrow(()=>new Function(STATS_JS));
});

test('exchange-rate series pins ITEM2=0000100 (monthly average) so months are not duplicated',()=>{
  const fx=ECOS_SERIES.find(s=>s.id==='usdkrw');
  assert.match(ecosUrl(KEY,fx,'202412','202612'),/\/731Y004\/M\/202412\/202612\/0000001\/0000100$/);
  assert.doesNotMatch(ecosUrl(KEY,ECOS_SERIES[0],'202412','202612'),/0101000\//);
});
