import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
import spaceWorker from '../space-worker.js';
const env={DATA_ENABLED:'true',SUPABASE_URL:'https://fixture.invalid',SUPABASE_PUBLISHABLE_KEY:'synthetic'};
const endpoint='https://ekodi.kr/mission/api/christmas/2026/applications';
test('authenticated registration UI is disabled until server identity read',()=>{
 const html=renderMissionChristmas2026({activities:[{activity_key:'261225-christmas-open-table',title:'test',starts_at:'2099-12-25T15:00:00+09:00',registration_open:true}]});
 assert.match(html,/data-christmas-form/);assert.match(html,/type="submit" class="apply-submit" disabled/);assert.doesNotMatch(html,/name="phone"|name="email"|납부하기|결제하기/);
});
test('member gateway rejects unauthenticated and cross-origin calls before upstream',async()=>{
 assert.equal((await spaceWorker.fetch(new Request(endpoint),env)).status,401);
 assert.equal((await spaceWorker.fetch(new Request(endpoint,{method:'POST',headers:{origin:'https://foreign.invalid'}}),env)).status,403);
});
test('member gateway forwards verified token and explicit canonical session keys, projects no PII',async()=>{
 const orig=globalThis.fetch;
 try{globalThis.fetch=async (url,init)=>{assert.match(String(url),/mission_christmas_2026_apply$/);assert.equal(init.headers.authorization,'Bearer fixture-token');const b=JSON.parse(init.body);assert.deepEqual(b.p_keys,['261218-christmas-outreach-am','261218-christmas-outreach-pm']);assert.equal(b.p_consent,true);return Response.json({ok:true,applications:[{activity_key:b.p_keys[0],status:'applied',party_size:1,person_id:'private'}]})};
 const r=await spaceWorker.fetch(new Request(endpoint,{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer fixture-token','content-type':'application/json'},body:JSON.stringify({keys:['261218-christmas-outreach-am','261218-christmas-outreach-pm'],partySize:1,role:'card',consent:true})}),env);
 assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,applications:[{activity_key:'261218-christmas-outreach-am',status:'applied',party_size:1}]});
 }finally{globalThis.fetch=orig}
});
// XMAS-LOGIN-CONTACT-001 (2026-12-20): 로그인한 회원의 연락처가 비어 있으면 확인된 로그인 이메일을 연락처로 등록하고 한 번만 다시 신청한다.
test('member gateway registers the confirmed login email as contact once, then retries the application',async()=>{
 const orig=globalThis.fetch;const calls=[];
 try{globalThis.fetch=async (url)=>{const name=String(url).split('/').pop();calls.push(name);
  if(name==='person_ensure_login_email_contact')return Response.json(true);
  if(calls.filter(c=>c==='mission_christmas_2026_apply').length===1)return Response.json({message:'CONTACT_REQUIRED'},{status:400});
  return Response.json({ok:true,applications:[{activity_key:'261218-christmas-outreach-am',status:'applied',party_size:1}]});};
 const r=await spaceWorker.fetch(new Request(endpoint,{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer fixture-token','content-type':'application/json'},body:JSON.stringify({keys:['261218-christmas-outreach-am'],partySize:1,role:'card',consent:true})}),env);
 assert.equal(r.status,200);assert.deepEqual(calls,['mission_christmas_2026_apply','person_ensure_login_email_contact','mission_christmas_2026_apply']);
 }finally{globalThis.fetch=orig}
});
test('member gateway still reports CONTACT_REQUIRED when no confirmed login email can be used',async()=>{
 const orig=globalThis.fetch;const calls=[];
 try{globalThis.fetch=async (url)=>{const name=String(url).split('/').pop();calls.push(name);
  if(name==='person_ensure_login_email_contact')return Response.json(false);
  return Response.json({message:'CONTACT_REQUIRED'},{status:400});};
 const r=await spaceWorker.fetch(new Request(endpoint,{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer fixture-token','content-type':'application/json'},body:JSON.stringify({keys:['261218-christmas-outreach-am'],partySize:1,role:'card',consent:true})}),env);
 assert.equal(r.status,409);assert.equal((await r.json()).error,'CONTACT_REQUIRED');assert.deepEqual(calls,['mission_christmas_2026_apply','person_ensure_login_email_contact']);
 }finally{globalThis.fetch=orig}
});
// CHRISTMAS-MEMBER-CONTACT-001 (2026-12-20): 로그인 이메일을 못 쓰면 회원 양식에 입력한 연락처 한 칸을 본인 연락처로 저장하고 다시 신청한다.
test('member gateway saves the contact typed in the member form, then retries',async()=>{
 const orig=globalThis.fetch;const calls=[];let setBody=null;
 try{globalThis.fetch=async (url,init)=>{const name=String(url).split('/').pop();calls.push(name);
  if(name==='person_ensure_login_email_contact')return Response.json(false);
  if(name==='person_set_own_contact'){setBody=JSON.parse(init.body);return Response.json(true);}
  if(calls.filter(c=>c==='mission_christmas_2026_apply').length===1)return Response.json({message:'CONTACT_REQUIRED'},{status:400});
  return Response.json({ok:true,applications:[{activity_key:'261218-christmas-outreach-am',status:'applied',party_size:1}]});};
 const r=await spaceWorker.fetch(new Request(endpoint,{method:'POST',headers:{origin:'https://ekodi.kr',authorization:'Bearer fixture-token','content-type':'application/json'},body:JSON.stringify({keys:['261218-christmas-outreach-am'],partySize:1,role:'card',consent:true,contact:' 010-1234-5678 '})}),env);
 assert.equal(r.status,200);assert.deepEqual(calls,['mission_christmas_2026_apply','person_ensure_login_email_contact','person_set_own_contact','mission_christmas_2026_apply']);
 assert.deepEqual(setBody,{p_contact:'010-1234-5678'});
 }finally{globalThis.fetch=orig}
});
test('member form keeps members in the member tab and asks only for a missing contact; default tab follows login',async()=>{
 const js=await readFile(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
 const page=await readFile(new URL('../mission-christmas-2026-page.js',import.meta.url),'utf8');
 assert.match(page,/data-member-contact hidden><label>연락처 \(휴대폰 또는 이메일\)<input name="contact"/);
 assert.match(js,/if\(d\.error==='CONTACT_REQUIRED'\)\{const box=form\.querySelector\('\[data-member-contact\]'\);if\(box\)\{box\.hidden=false;/);
 assert.match(js,/if\(contactValue\)payload\.contact=contactValue;/);
 assert.match(js,/const auto=\(\)=>\{if\(!chosen\)open\(signed\(\)\?'member':'guest'\);\};/);
});
