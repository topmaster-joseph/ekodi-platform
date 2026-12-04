import {test} from 'node:test';
import assert from 'node:assert/strict';
import {worldBankRequest,normalizeWorldBank,fetchWorldBank,sources} from '../stats-foundry/public-statistics.mjs';
const query={indicator:'population',countries:['KOR','JPN'],start:2020,end:2021};
const request=worldBankRequest(query);
const row=(code,year,value)=>({countryiso3code:code,country:{value:code},date:String(year),indicator:{id:'SP.POP.TOTL'},value});
const payload=[{pages:1,total:3,lastupdated:'2024-01-01'},[row('KOR',2021,0),row('JPN',2020,null),row('KOR',2020,5)]];
const now='2026-12-04T00:00:00Z';
test('synthetic sample 1: fixed official host, valid indicators and bounded request',()=>{
  assert.match(request.url,/^https:\/\/api\.worldbank\.org\/v2\/country\/KOR;JPN\/indicator\/SP\.POP\.TOTL\?/);
  assert.throws(()=>worldBankRequest({...query,indicator:'__proto__'}));
  assert.throws(()=>worldBankRequest({...query,countries:['https://other.example']}));
  assert.throws(()=>worldBankRequest({...query,countries:['KOR','KOR']}));
  assert.throws(()=>worldBankRequest({...query,start:1960}));
});
test('synthetic sample 2: source metadata, zero, null and absent observations remain distinct',()=>{
  const result=normalizeWorldBank(payload,request,now);
  assert.equal(result.observations[0].value,null);
  assert.equal(result.observations[2].value,0);
  assert.equal(result.observations[0].kind,'missing');
  assert.deepEqual(result.coverage,{requested:4,returned:3,nonMissing:2});
  assert.equal(result.providerUpdatedAt,'2024-01-01');
  assert.equal(result.sourceUrl,'https://data.worldbank.org/indicator/SP.POP.TOTL');
});
test('synthetic sample 3: failed, partial, duplicate and mismatched source response fail closed',async()=>{
  assert.throws(()=>normalizeWorldBank([{pages:2,total:3},payload[1]],request,now));
  assert.throws(()=>normalizeWorldBank([{pages:1,total:2},[row('KOR',2020,1),row('KOR',2020,2)]],request,now));
  assert.throws(()=>normalizeWorldBank([{pages:1,total:1},[row('USA',2020,1)]],request,now));
  await assert.rejects(fetchWorldBank(query,{fetchImpl:async()=>({ok:false,status:429})}),/429/);
  const result=await fetchWorldBank(query,{fetchImpl:async(url,options)=>{assert.equal(url,request.url);assert.equal(options.redirect,'error');return {ok:true,json:async()=>payload}},now:()=>now});
  assert.equal(result.coverage.returned,3);
  assert.equal(sources.find(s=>s.id==='kosis').mode,'credential_required');
});
