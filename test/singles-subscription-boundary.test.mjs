import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {routeSinglesSurface} from '../singles-surface.js';
const load=p=>readFile(new URL(p,import.meta.url),'utf8');
const [social,schema,worker,ui]=await Promise.all([
 load('../supabase/functions/singles-api/social.ts'),
 load('../supabase/migrations/20261009121000_singles_social_subscription_skeleton.sql'),
 load('../singles-surface.js'),load('../sites/ekodi-singles/public/app.js')
]);
const env={SINGLES_PUBLIC_PREVIEW_ENABLED:'true',ASSETS:{fetch:async()=>new Response('asset')}};
const request=(p,method='GET')=>new Request('https://ekodi.kr'+p,{method});
test('guest cannot list events or see profiles; only descriptions are public',async()=>{
 const x=await routeSinglesSurface(request('/singles/api/public'),env);
 assert.equal(x.status,200);const d=await x.json();assert.deepEqual(d.events,[]);
 const landing=await routeSinglesSurface(request('/singles'),env);
 const publicHtml=await landing.text();
 assert.doesNotMatch(publicHtml,/cdn\\.jsdelivr\\.net\/npm\/@supabase/);
 assert.match(publicHtml,/\/singles\/app\.js/);
 for(const p of ['/singles/api/events','/singles/api/discover','/singles/api/subscription','/singles/api/profile']){
  const x=await routeSinglesSurface(request(p),env);
  assert.equal(x.status,503,p);
 }
 assert.match(ui,/if\(!state\.session\)\{if\(resuming\)showGuest\(\);return\}/);
 assert.match(ui,/if\(!h\.querySelector\('\[data-donghaeng-login\]'\)\)/);
});
test('event registration and message POST both require bank-confirmed subscription',()=>{
 assert.match(worker,/SINGLES_PAID_ACTIONS_ENABLED/);
 assert.match(worker,/paid_actions_not_launched/);
 assert.match(social,/hasBankPlan\(admin,userId,'community'\)/);
 assert.match(worker,/SINGLES_BANK_TRANSFER_ENABLED/);
 assert.doesNotMatch(social,/source==='verified_central_billing'/);
 assert.match(social,/if\(!await subscribed\(admin,userId\)\)/);
 assert.match(social,/community_subscription_required/);
 const messageSection=social.slice(social.indexOf('const interestId=match(p'));
 assert.match(messageSection,/if\(!await subscribed\(admin,userId\)\)/);
 assert.match(worker,/sub\.match\(\/\^\\\/api\\\/messages/);
 assert.match(worker,/paidWrite=.*req.method==='POST'/);
 assert.doesNotMatch(social.replace(/\/\/[^\n]*/g,''),/user_metadata|raw_user_meta_data/);
});
test('interests, mutual acceptance and refusal remain separate from payment',()=>{
 assert.match(social,/if\(p==='\/requests'/);
 assert.match(social,/if\(!\['accepted','declined'\]\.includes\(decision\)\)/);
 assert.match(social,/interest\.status!=='accepted'/);
 assert.match(social,/mutual_consent_required/);
 assert.match(social,/async function blocked\(/);
 assert.match(social,/reportTarget&&method==='POST'/);
});
test('DEV schema is default-private and includes no client-accessible entitlements',()=>{
 for(const n of ['singles_profiles','singles_events','singles_event_rsvps','singles_entitlements','singles_interests','singles_messages','singles_blocks']){
  assert.match(schema,new RegExp('create table if not exists public\\.'+n));
  assert.match(schema,new RegExp('alter table public\\.'+n+' enable row level security'));
 }
 assert.match(schema,/revoke all on table[\s\S]*from public,anon,authenticated/);
 assert.match(schema,/check\(source='verified_central_billing'\)/);
 assert.match(schema,/adult_verified_at is not null/);
 assert.doesNotMatch(schema,/grant .* to authenticated/i);
});
test('UI paywall applies to event registration and message send/reply while reading is free',()=>{
 assert.match(ui,/paywall\(card,'행사 참가 신청'\)/);
 assert.match(ui,/paywall\(card,'메시지 발송·답장'\)/);
 assert.match(ui,/메시지 열람은 무료/);
 assert.match(ui,/if\(!state\.subscription\.active\)/);
 assert.match(ui,/호감 수락/);
 assert.match(ui,/정중히 거절/);
 assert.match(ui,/참가비가 없는 행사·모임은 구독 없이 참여 동의만으로 신청할 수 있습니다/);
 assert.match(ui,/e\.fee_krw!==0&&state\.paidModel&&!state\.paid/);
});
