import test from 'node:test';
import assert from 'node:assert/strict';
import { routeStats, resetUpstreamStateForTest, resetSgisTokenForTest, statsCatalog, STATS_JS } from '../stats-route.js';
import { sgisStatsUrl, sgisCacheId, parseSgisStats } from '../stats-foundry/sgis.mjs';

const req=p=>new Request('https://ekodi.kr'+p);
const env={SGIS_CONSUMER_KEY:'svcid_abc123',SGIS_CONSUMER_SECRET:'secret_xyz789'};
const NOW=Date.UTC(2026,11,11);
const ok=b=>({ok:true,status:200,json:async()=>b});
// 2025 census: merged province; 2024 business census: old province name.
function fake(calls,{expireOnce=false}={}){let expired=expireOnce;return async(url)=>{calls.push(url);const u=new URL(url);
  assert.equal(u.origin,'https://sgisapi.mods.go.kr');
  if(u.pathname.endsWith('/auth/authentication.json'))return ok({errCd:0,result:{accessToken:'tok_'+calls.length+'_abcdef',accessTimeout:String(NOW+3600e3)}});
  if(expired){expired=false;return ok({errCd:-401,errMsg:'token expired'})}
  const y=+u.searchParams.get('year'),cd=u.searchParams.get('adm_cd');
  if(y>2025)return ok({errCd:-100});
  const prov=y>=2025?{adm_cd:'52',adm_nm:'전남광주통합특별시'}:{adm_cd:'36',adm_nm:'전라남도'};
  const base={tot_ppltn:'1',avg_age:'40.1',tot_family:'1',corp_cnt:y<=2024?'10':'N/A',employee_cnt:y<=2024?'20':'N/A'};
  if(!cd)return ok({errCd:0,result:[{...base,...prov},{...base,adm_cd:'11',adm_nm:'서울특별시'}]});
  if(cd.length===2)return ok({errCd:0,result:[{...base,adm_cd:cd+'840',adm_nm:prov.adm_nm+' 무안군'},{...base,adm_cd:cd+'110',adm_nm:prov.adm_nm+' 목포시'}]});
  return ok({errCd:0,result:[{...base,adm_cd:cd+'310',adm_nm:'무안군 청계면',tot_ppltn:y===2025?'9876':'1'},{...base,adm_cd:cd+'250',adm_nm:'무안군 삼향읍'}]});
}}

test('sgis urls: fixed host, token and secret stripped from cache ids, codes validated',()=>{
  const u=sgisStatsUrl('tok_abcdefgh',{year:2025,admCd:'52840',lowSearch:1});
  assert.match(u,/^https:\/\/sgisapi\.mods\.go\.kr\/OpenAPI3\/stats\/population\.json\?/);
  assert.ok(!sgisCacheId(u).includes('tok_abcdefgh'));
  assert.throws(()=>sgisStatsUrl('tok_abcdefgh',{year:2025,admCd:'52&x'}),/invalid_region_code/);
  assert.deepEqual(parseSgisStats({errCd:-100}),[]);
  assert.throws(()=>parseSgisStats({errCd:-401}),/sgis_error_-401/);
});

test('not connected: catalog says so and the API refuses',async()=>{
  assert.equal(statsCatalog({}).sgis.connected,false);
  const r=await routeStats(req('/stats/api/sgis/local'),{},null,{fetchImpl:async()=>{throw Error('no')}});
  assert.equal(r.status,503);
});

test('connected: 무안군 읍면 resolved by name (merged province 2025, old name 2024), 청계면 present, secrets never echoed',async()=>{
  resetUpstreamStateForTest();resetSgisTokenForTest();const calls=[];
  const r=await routeStats(req('/stats/api/sgis/local'),env,null,{fetchImpl:fake(calls)});
  const text=await r.text();assert.equal(r.status,200,text);
  for(const s of [env.SGIS_CONSUMER_KEY,env.SGIS_CONSUMER_SECRET,'tok_'])assert.ok(!text.includes(s));
  const j=JSON.parse(text);
  assert.equal(j.populationYear,2025);assert.equal(j.businessYear,2024);assert.equal(j.province,'전남광주통합특별시');assert.equal(j.sigungu,'무안군');
  const cg=j.rows.find(x=>x.name==='청계면');assert.equal(cg.population,9876);assert.equal(cg.companies,10);
  assert.equal(statsCatalog(env).sources.find(s=>s.id==='sgis').mode,'live_adapter');
  assert.equal(calls.filter(u=>u.includes('/auth/')).length,1,'token is reused');
});

test('expired token is refreshed once',async()=>{
  resetUpstreamStateForTest();resetSgisTokenForTest();const calls=[];
  const r=await routeStats(req('/stats/api/sgis/local'),env,null,{fetchImpl:fake(calls,{expireOnce:true})});
  assert.equal(r.status,200);assert.equal(calls.filter(u=>u.includes('/auth/')).length,2);
  assert.equal((await routeStats(req('/stats/api/sgis/local?sigungu=%3Cx%3E'),env)).status,400);
});

test('client shows the SGIS town table on 지역 통계 with 청계면 highlighted',()=>{
  assert.match(STATS_JS,/function sgisBox\(\)\{return C\.sgis&&C\.sgis\.connected/);
  assert.match(STATS_JS,/d\.name==='청계면'\?' class="st-hl"'/);assert.doesNotThrow(()=>new Function(STATS_JS));
});
