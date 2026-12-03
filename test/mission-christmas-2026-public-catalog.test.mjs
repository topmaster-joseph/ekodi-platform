import test from 'node:test';
import assert from 'node:assert/strict';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
import spaceWorker from '../space-worker.js';
const row={activity_key:'261225-christmas-open-table',title:'성탄 식탁나눔',summary:'<script>bad()</script>',venue:'비비큐 무안청계점(예정, 변동 가능)',starts_at:'2026-12-25T15:00:00+09:00',ends_at:'2026-12-25T17:00:00+09:00',capacity:50,remaining:48};
test('catalog renderer never publishes an empty/private event and ignores unrelated keys',()=>{
  assert.equal(renderMissionChristmas2026({activities:[]}),null);
  assert.equal(renderMissionChristmas2026({activities:[{...row,activity_key:'260926-chuseok-open-table'}]}),null);
});
test('published catalog escapes text, shows real seats, does not collect PII or prompt payment',()=>{
  const html=renderMissionChristmas2026({activities:[row]});
  assert.match(html,/성탄 식탁나눔/);assert.match(html,/정원 50명 · 잔여 48명/);
  assert.match(html,/변동 가능/);assert.match(html,/&lt;script&gt;bad\(\)&lt;\/script&gt;/);
  // The separately consented public greeting form is independent of closed registration.
  assert.doesNotMatch(html,/<script>bad|결제하기|납부하기|data-christmas-form|data-christmas-guest|data-christmas-partner(?:\s|>)/);
  assert.match(html,/<form data-message-form/);
  assert.match(html,/name="publicConsent" type="checkbox" required/);
  assert.doesNotMatch(html,/<input[^>]+(?:type="(?:email|tel)"|name="(?:email|phone|guestName)")/);
  assert.match(html,/온라인 신청 기능은 운영 검증 후 공개/);
});
test('mission native page uses canonical RPC and never redirects or exposes draft records',async()=>{
  const original=globalThis.fetch;
  const env={DATA_ENABLED:'true',SUPABASE_URL:'https://fixture.invalid',SUPABASE_PUBLISHABLE_KEY:'synthetic'};
  try{
    let observed=0;
    globalThis.fetch=async input=>{assert.match(String(input),/\/rest\/v1\/rpc\/mission_christmas_2026_public_catalog$/);observed++;return Response.json({ok:true,activities:[]})};
    let r=await spaceWorker.fetch(new Request('https://ekodi.kr/mission/christmas/2026'),env);
    assert.equal(r.status,404);assert.equal(r.headers.get('location'),null);assert.equal(observed,1);
    globalThis.fetch=async()=>Response.json({ok:true,activities:[row]});
    r=await spaceWorker.fetch(new Request('https://ekodi.kr/mission/christmas/2026'),env);
    assert.equal(r.status,200);assert.equal(r.headers.get('location'),null);assert.match(await r.text(),/정원 50명 · 잔여 48명/);
    r=await spaceWorker.fetch(new Request('https://ekodi.kr/mission/christmas/2026',{method:'HEAD'}),env);
    assert.equal(r.status,200);assert.equal(await r.text(),'');
    globalThis.fetch=async()=>Response.json({error:'unavailable'},{status:503});
    r=await spaceWorker.fetch(new Request('https://ekodi.kr/mission/christmas/2026'),env);
    assert.equal(r.status,503);
  }finally{globalThis.fetch=original}
});
