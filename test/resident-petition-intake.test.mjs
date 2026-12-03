import test from 'node:test';
import assert from 'node:assert/strict';
import { handleResidentPetition, normalizeResidentPetition } from '../resident-petition-intake.js';
const policy={enabled:true,publicationApproved:true,privacyApproved:true,workspaceId:'synthetic-workspace',
 petitionId:'synthetic-petition',version:'v1',privacyVersion:'p1',controller:'Synthetic controller',
 purpose:'Test only',recipient:'Synthetic recipient',withdrawalContact:'Test only',retentionDays:30,requireBirthDate:true};
const id='12345678-1234-4234-8234-123456789abc';
const sample={name:'합성 테스트',address:'합성 주소',birthDate:'1990-01-01',signature:[[[0,0],[50,50]]],
 submissionId:id,petitionVersion:'v1',privacyVersion:'p1',petitionConsent:true,privacyConsent:true};
const origin='https://example.test';
const request=(body=sample,headers={})=>new Request(origin+'/petition',{method:'POST',headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)});
function setup(overrides={}){
 const calls=[];
 const options={policy,store:{submit:async r=>{calls.push(r);return {id}},listPrivate:async s=>{calls.push(s);return [{name:'synthetic'}]}},
 rateLimit:async()=>true,authorize:async()=>false,now:()=>new Date('2026-12-02T00:00:00Z'),...overrides};
 return {calls,options};
}
test('disabled or not approved never reads/stores',async()=>{
 for(const key of ['enabled','publicationApproved','privacyApproved']){
  const {calls,options}=setup({policy:{...policy,[key]:false}});
  const req=request();assert.equal((await handleResidentPetition(req,options)).status,503);
  assert.equal(req.bodyUsed,false);assert.equal(calls.length,0);
 }
});
test('requires all policy and adapters',async()=>{
 for(const key of ['store','rateLimit','authorize']){
  const {options}=setup({[key]:undefined});assert.equal((await handleResidentPetition(request(),options)).status,503);
 }
});
test('rejects origin and limiter failure before body read',async()=>{
 const {calls,options}=setup();
 const req=request(sample,{origin:'https://other.test'});
 assert.equal((await handleResidentPetition(req,options)).status,403);assert.equal(req.bodyUsed,false);
 const limited=request();assert.equal((await handleResidentPetition(limited,{...options,rateLimit:async()=>false})).status,429);
 assert.equal(limited.bodyUsed,false);assert.equal(calls.length,0);
});
test('requires valid date, signature, version, affirmative consents',()=>{
 for(const patch of [{birthDate:'2026-02-30'},{birthDate:'2027-01-01'},{signature:[]},{signature:[[[0,0],[0,0]]]},{signature:[[[0,0],[1001,1]]]},{privacyConsent:false},{petitionConsent:false},{privacyVersion:'old'},{name:' '}]){
  assert.equal(normalizeResidentPetition({...sample,...patch},policy,'2026-12-02'),null);
 }
});
test('valid submission scoped and minimized; receipt excludes resident data',async()=>{
 const {calls,options}=setup();const response=await handleResidentPetition(request({...sample,workspaceId:'injected',extra:'ignore'}),options);
 assert.equal(response.status,201);assert.deepEqual(await response.json(),{ok:true,receiptId:id,status:'received_pending_review'});
 assert.equal(calls[0].workspaceId,policy.workspaceId);assert.equal(calls[0].extra,undefined);
 assert.equal(calls[0].expiresAt,'2027-01-01T00:00:00.000Z');assert.match(response.headers.get('cache-control'),/no-store/);
});
test('unauthenticated listing denied; authorized listing scope supplied only by policy',async()=>{
 const {calls,options}=setup();const req=new Request(origin+'/petition?workspaceId=other');
 assert.equal((await handleResidentPetition(req,options)).status,403);assert.equal(calls.length,0);
 const response=await handleResidentPetition(req,{...options,authorize:async(_r,s)=>s.workspaceId===policy.workspaceId&&s.capability==='petition:read'});
 assert.equal(response.status,200);assert.deepEqual(calls[0],{workspaceId:policy.workspaceId,petitionId:policy.petitionId});
});
test('oversized body and store failure do not succeed',async()=>{
 const {calls,options}=setup();assert.equal((await handleResidentPetition(request({...sample,extra:'x'.repeat(40000)}),options)).status,400);
 assert.equal(calls.length,0);
 const response=await handleResidentPetition(request(),{...options,store:{submit:async()=>{throw Error('private error')}}});
 assert.equal(response.status,503);assert.deepEqual(await response.json(),{ok:false,error:'intake_unavailable'});
});
