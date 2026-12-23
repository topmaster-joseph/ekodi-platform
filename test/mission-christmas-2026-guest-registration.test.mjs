import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
import spaceWorker from '../space-worker.js';
const env={DATA_ENABLED:'true',SUPABASE_URL:'https://fixture.invalid',SUPABASE_PUBLISHABLE_KEY:'synthetic'};
const base='https://ekodi.kr/mission/api/christmas/2026/';
const activity={activity_key:'261225-christmas-open-table',title:'식탁나눔',starts_at:'2099-12-25T15:00:00+09:00',registration_open:true};
const payload={keys:[activity.activity_key],name:'Synthetic',email:'fixture@example.invalid',phone:'',partySize:2,role:'participant',note:'',consent:true};
const req=(path,body,extra={})=>new Request(base+path,{method:'POST',headers:{origin:'https://ekodi.kr','content-type':'application/json',...extra},body:JSON.stringify(body)});
test('guest form is capability-gated, existing authenticated flow retained',()=>{
 const old=renderMissionChristmas2026({activities:[activity]});
 assert.doesNotMatch(old,/data-christmas-guest|name="email"/);assert.match(old,/data-christmas-form/);
 const html=renderMissionChristmas2026({guest_registration_ready:true,activities:[activity]});
 assert.match(html,/data-christmas-guest="event"/);assert.match(html,/data-christmas-claim/);
 assert.doesNotMatch(html,/주최 에코디선교회 · 협력 에코디교회/);
});
test('anonymous intake accepts consented new applications only and does not project identity data',async()=>{
 // 2026-12-24: 본행사 접수 마감(CHRISTMAS_MAIN_REGISTRATION_DEADLINE) 이후에도 이 접수 흐름 검사가 돌도록 시각을 마감 전으로 고정한다.
 const original=globalThis.fetch,realNow=Date.now;Date.now=()=>Date.parse('2026-12-20T12:00:00+09:00');try{
 globalThis.fetch=async(url,init)=>{assert.match(String(url),/mission_christmas_2026_guest_apply$/);assert.equal(init.headers.authorization,undefined);assert.equal(JSON.parse(init.body).p_email,payload.email);return Response.json({ok:true,receipt:'a'.repeat(48),applications:[{activity_key:activity.activity_key,status:'applied',party_size:2,person_id:'private'}]})};
 const response=await spaceWorker.fetch(req('guest',payload),env);assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);assert.deepEqual(await response.json(),{ok:true,receipt:'a'.repeat(48),applications:[{activity_key:activity.activity_key,status:'applied',party_size:2}]});
 }finally{globalThis.fetch=original;Date.now=realNow}
});
test('guest endpoint rejects cancel, missing consent, cross-origin; claim requires authenticated token',async()=>{
 assert.equal((await spaceWorker.fetch(req('guest',{...payload,cancel:true}),env)).status,400);
 assert.equal((await spaceWorker.fetch(req('guest',{...payload,consent:false}),env)).status,400);
 assert.equal((await spaceWorker.fetch(req('guest',payload,{origin:'https://foreign.invalid'}),env)).status,403);
 assert.equal((await spaceWorker.fetch(req('claim',{receipt:'a'.repeat(48)}),env)).status,401);
});
test('claim forwards only receipt plus authenticated token and returns scoped projection',async()=>{
 const original=globalThis.fetch;try{
 globalThis.fetch=async(url,init)=>{assert.match(String(url),/mission_christmas_2026_claim$/);assert.equal(init.headers.authorization,'Bearer fixture-token');assert.deepEqual(JSON.parse(init.body),{p_receipt:'b'.repeat(48)});return Response.json({ok:true,applications:[{activity_key:activity.activity_key,status:'applied',party_size:2,person_id:'private'}]})};
 const r=await spaceWorker.fetch(req('claim',{receipt:'b'.repeat(48),person_id:'injected'},{authorization:'Bearer fixture-token'}),env);assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,applications:[{activity_key:activity.activity_key,status:'applied',party_size:2}]});
 }finally{globalThis.fetch=original}
});
