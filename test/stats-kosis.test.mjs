import test from 'node:test';
import assert from 'node:assert/strict';
import { routeStats, resetKosisStateForTest, statsCatalog, STATS_JS } from '../stats-route.js';
import { kosisUrl, kosisCacheId, regionIndex, resolveRegions, parseKosisRows, KOSIS_POPULATION } from '../stats-foundry/kosis.mjs';

const req=p=>new Request('https://ekodi.kr'+p);
const KEY='TESTKEY_abc123';
const env={KOSIS_API_KEY:KEY};
const R=(c1,nm,itm,prd,dt)=>({ORG_ID:'101',TBL_ID:'DT_1B040A3',C1:c1,C1_NM:nm,ITM_ID:itm==='총인구수'?'T20':'T21',ITM_NM:itm,UNIT_NM:'명',PRD_SE:'M',PRD_DE:prd,DT:dt});
const SNAP=[R('00','전국','총인구수','202611','51,200,000'),R('00','전국','남자인구수','202611','25,500,000'),R('4600000000','전남광주통합특별시','총인구수','202611','1,780,000'),
  R('4611000000','목포시','총인구수','202611','214000'),R('4684000000','무안군','총인구수','202611','91000'),R('2614000000','동구','총인구수','202611','1'),R('2717000000','동구','총인구수','202611','2')];
function months(n){const out=[];let y=2024,m=12;for(let i=0;i<n;i++){m++;if(m>12){m=1;y++}out.push(String(y)+String(m).padStart(2,'0'))}return out}
function fake(calls,{fail=false,err=null}={}){return async(url,init)=>{calls.push(url);assert.equal(init.redirect,'manual');
  if(fail)return {ok:false,status:503,json:async()=>({})};if(err)return {ok:true,status:200,json:async()=>err};
  const u=new URL(url);assert.equal(u.origin,'https://kosis.kr');assert.equal(u.searchParams.get('apiKey'),KEY);assert.equal(u.searchParams.get('tblId'),'DT_1B040A3');
  if(u.searchParams.get('objL1')==='ALL')return {ok:true,status:200,json:async()=>SNAP};
  const codes=u.searchParams.get('objL1').split('+');const ps=months(Number(u.searchParams.get('newEstPrdCnt')));
  const name={'00':'전국','4684000000':'무안군','4611000000':'목포시','4600000000':'전남광주통합특별시'};
  return {ok:true,status:200,json:async()=>codes.flatMap(c=>ps.flatMap((p,i)=>[R(c,name[c],'총인구수',p,String(100000-i)),R(c,name[c],'남자인구수',p,'5')]))}}}

test('kosis url: fixed host, key only in query, cache id strips the key, validation',()=>{
  const u=kosisUrl(KEY,{objL1:'00+4684000000',newEstPrdCnt:24});
  assert.match(u,/^https:\/\/kosis\.kr\/openapi\/Param\/statisticsParameterData\.do\?method=getList&apiKey=/);
  assert.ok(!kosisCacheId(u).includes(KEY));
  assert.throws(()=>kosisUrl('',{}),/kosis_key_missing/);
  assert.throws(()=>kosisUrl(KEY,{objL1:'00&x=1'}),/invalid_region_code/);
  assert.throws(()=>kosisUrl(KEY,{newEstPrdCnt:61}),/invalid_period/);
  assert.throws(()=>parseKosisRows({err:'20',errMsg:'인증키 오류'}),/kosis_error_20/);
});

test('regions resolve by name from the snapshot; duplicate names are refused, not guessed',()=>{
  const idx=regionIndex(SNAP,KOSIS_POPULATION);
  const r=resolveRegions(['무안군','동구','없는군'],idx);
  assert.deepEqual(r.found,[{name:'무안군',code:'4684000000'}]);assert.deepEqual(r.ambiguous,['동구']);assert.deepEqual(r.missing,['없는군']);
});

test('not connected: catalog says so and the API answers kosis_not_connected (no fake numbers)',async()=>{
  resetKosisStateForTest();
  assert.equal(statsCatalog({}).kosis.connected,false);
  assert.equal(statsCatalog({}).sources.find(s=>s.id==='kosis').mode,'credential_required');
  const res=await routeStats(req('/stats/api/kosis/population'),{},null,{fetchImpl:async()=>{throw new Error('must not call')}});
  assert.equal(res.status,503);assert.equal((await res.json()).error,'kosis_not_connected');
});

test('connected: live series for 전국·전남광주통합특별시·목포시·무안군, total item only, key never echoed',async()=>{
  resetKosisStateForTest();const calls=[];
  const cat=statsCatalog(env);assert.equal(cat.kosis.connected,true);assert.equal(cat.sources.find(s=>s.id==='kosis').mode,'live_adapter');
  assert.equal(cat.regionPath.find(r=>r.id==='jeonnam').status,'live');
  const res=await routeStats(req('/stats/api/kosis/population?months=24'),env,null,{fetchImpl:fake(calls)});
  const text=await res.text();assert.equal(res.status,200,text);assert.ok(!text.includes(KEY));
  const j=JSON.parse(text);assert.equal(j.ok,true);assert.deepEqual(j.series.map(s=>s.name),['전국','전남광주통합특별시','목포시','무안군']);
  assert.equal(j.series[3].points.length,24);assert.equal(j.series[3].points[0].period,'202501');assert.equal(j.table.tblId,'DT_1B040A3');
  assert.equal(calls.length,2);
  assert.equal((await routeStats(req('/stats/api/kosis/population?regions=%3Cscript%3E'),env)).status,400);
});

test('KOSIS error payload (e.g. wrong key) is reported, does not trip the breaker; outages do',async()=>{
  resetKosisStateForTest();
  for(let i=0;i<4;i++){const r=await routeStats(req('/stats/api/kosis/population'),env,null,{fetchImpl:fake([],{err:{err:'20',errMsg:'x'}})});assert.equal(r.status,502);assert.equal((await r.json()).error,'kosis_error_20')}
  const h1=await (await routeStats(req('/stats/api/health'),env)).json();assert.equal(h1.kosis.breakerOpen,false);assert.equal(h1.kosis.connected,true);
  for(let i=0;i<3;i++)await routeStats(req('/stats/api/kosis/population'),env,null,{fetchImpl:fake([],{fail:true})});
  const h2=await (await routeStats(req('/stats/api/health'),env)).json();assert.equal(h2.kosis.breakerOpen,true);
  resetKosisStateForTest();
});

test('client renders the KOSIS panel only when connected, with retry',()=>{
  assert.match(STATS_JS,/function kosisBox\(\)\{return C\.kosis&&C\.kosis\.connected/);assert.match(STATS_JS,/stKosisRetry/);assert.doesNotThrow(()=>new Function(STATS_JS));
});

test('regions endpoint lists names from the live snapshot; defaults tolerate renamed provinces',async()=>{
  resetKosisStateForTest();
  const r=await routeStats(req('/stats/api/kosis/regions'),env,null,{fetchImpl:fake([])});
  const j=await r.json();assert.equal(j.ok,true);assert.ok(j.regions.some(x=>x.name==='무안군'));assert.equal(j.regions.find(x=>x.name==='동구').ambiguous,true);
  const p=await (await routeStats(req('/stats/api/kosis/population'),env,null,{fetchImpl:fake([])})).json();
  assert.equal(p.ok,true);assert.ok(Array.isArray(p.missing));assert.ok(p.series.some(s=>s.name==='무안군'));
  assert.equal((await routeStats(req('/stats/api/kosis/regions'),{})).status,503);
});

test('region-code change: earlier months come from previous codes; merged province is a labelled sum, gaps are not filled',async()=>{
  resetKosisStateForTest();
  const NEW={'00':'전국','5200000000':'전남광주통합특별시','5211000000':'목포시','5284000000':'무안군'};
  const OLD={'4600000000':'전라남도','2900000000':'광주광역시','4611000000':'목포시','4684000000':'무안군'};
  const snapNew=Object.entries(NEW).map(([c,n])=>R(c,n,'총인구수','202611','1'));
  const snapOld=[...Object.entries(OLD).map(([c,n])=>R(c,n,'총인구수','202606','1')),R('00','전국','총인구수','202606','1')];
  const all=(a,b)=>{const out=[];let p=a;while(p<=b){out.push(p);let y=+p.slice(0,4),m=+p.slice(4)+1;if(m>12){m=1;y++}p=String(y)+String(m).padStart(2,'0')}return out};
  const calls=[];
  const f=async(url)=>{calls.push(url);const u=new URL(url),q=k=>u.searchParams.get(k);
    if(q('objL1')==='ALL')return {ok:true,status:200,json:async()=>q('startPrdDe')?snapOld:snapNew};
    const codes=q('objL1').split('+');
    if(q('startPrdDe')){const ps=all(q('startPrdDe'),q('endPrdDe'));return {ok:true,status:200,json:async()=>codes.flatMap(c=>ps.filter(p=>!(c==='2900000000'&&p==='202601')).map(p=>R(c,OLD[c],'총인구수',p,c==='2900000000'?'1000':'2000')))}}
    const n=Number(q('newEstPrdCnt'));const ps=all('202412','202611').slice(-n);
    return {ok:true,status:200,json:async()=>codes.flatMap(c=>ps.filter(p=>c==='00'||p>='202607').map(p=>R(c,NEW[c],'총인구수',p,'3000')))}};
  const j=await (await routeStats(req('/stats/api/kosis/population?months=24'),env,null,{fetchImpl:f})).json();
  assert.equal(j.ok,true,JSON.stringify(j));assert.equal(j.lineageError,null);
  const prov=j.series.find(s=>s.name==='전남광주통합특별시'),muan=j.series.find(s=>s.name==='무안군'),nat=j.series.find(s=>s.name==='전국');
  assert.equal(nat.lineage,undefined);assert.equal(nat.points.length,24);
  assert.equal(muan.lineage.method,'same_name_previous_code');assert.equal(muan.points.length,24);assert.equal(muan.points[0].kind,'predecessor');assert.equal(muan.points[0].value,2000);
  assert.equal(prov.lineage.method,'sum_of_official_values');assert.deepEqual(prov.lineage.predecessors,['전라남도','광주광역시']);
  assert.equal(prov.points.length,23,'202601 has no 광주광역시 value, so no sum is invented');assert.equal(prov.points[0].value,3000);assert.equal(prov.points[0].kind,'predecessor_sum');
  assert.ok(calls.every(u=>new URL(u).origin==='https://kosis.kr'));
  resetKosisStateForTest();
});

test('health lists KOSIS as live (not credential-required) once its key is connected',async()=>{
  const on=await (await routeStats(req('/stats/api/health'),env)).json();
  assert.ok(on.sources.live.includes('kosis'));assert.ok(!on.sources.credentialRequired.includes('kosis'));
  const off=await (await routeStats(req('/stats/api/health'),{})).json();
  assert.ok(off.sources.credentialRequired.includes('kosis'));assert.ok(!off.sources.live.includes('kosis'));
});
