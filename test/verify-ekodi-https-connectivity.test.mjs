import test from 'node:test';
import assert from 'node:assert/strict';
import {probeEkodiConnectivity} from '../scripts/verify-ekodi-https-connectivity.mjs';
const fail=code=>Object.assign(Error(code),{code});
const deps={lookup:async()=>[{address:'192.0.2.1',family:4}],resolve4:async()=>['192.0.2.1'],resolve6:async()=>[],sleep:async()=>{},http:async()=>({status:200,tlsAuthorized:true,type:'application/json',document:{canonicalOrigin:'https://ekodi.kr'}})};
test('canonical discovery requires verified TLS and matching JSON identity',async()=>{
 const good=await probeEkodiConnectivity(deps);
 assert.equal(good.ok,true);assert.equal(good.productionTaskSubmitted,false);
 for(const patch of [{tlsAuthorized:false},{type:'text/html'},{document:{canonicalOrigin:'https://example.invalid'}},{status:302}]){
  const r=await probeEkodiConnectivity({...deps,http:async()=>({...await deps.http(),...patch})});assert.equal(r.ok,false);assert.equal(r.attempts.length,1);
 }
});
test('transient DNS lookup recovers with bounded retries, no direct IP substitution',async()=>{
 let lookups=0,requests=0;
 const r=await probeEkodiConnectivity({...deps,lookup:async()=>{if(++lookups<3)throw fail('EAI_AGAIN');return deps.lookup()},http:async()=>{requests++;return deps.http()}});
 assert.equal(r.ok,true);assert.equal(lookups,3);assert.equal(requests,1);
 const denied=await probeEkodiConnectivity({...deps,lookup:async()=>{throw fail('EAI_AGAIN')},http:async()=>{throw Error('HTTPS must not run')}});
 assert.equal(denied.ok,false);assert.equal(denied.code,'OS_DNS_UNAVAILABLE');assert.equal(denied.attempts.length,3);
});
test('429, invalid TLS and redirect never trigger repeated requests',async()=>{
 for(const response of [async()=>({status:429,tlsAuthorized:true}),async()=>{throw fail('CERT_HAS_EXPIRED')},async()=>({status:301,tlsAuthorized:true})]){
  const r=await probeEkodiConnectivity({...deps,http:response});assert.equal(r.ok,false);assert.equal(r.attempts.length,1);
 }
});
