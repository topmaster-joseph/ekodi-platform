import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeSinglesSurface} from '../singles-surface.js';
const settings={SINGLES_SOCIAL_ENABLED:'true',SINGLES_REQUEST_BILLING_ENABLED:'true'};
globalThis.Deno={env:{get:k=>settings[k]}};
const {handleSinglesSocial,rsvpRequiresSubscription}=await import('../supabase/functions/singles-api/social.ts');
const uid='11111111-1111-4111-8111-111111111111',id='33333333-3333-4333-8333-333333333333';
const reply=(_r,b,s=200)=>new Response(JSON.stringify(b),{status:s});
function admin({fee,member=true}){
 const calls=[];
 const rows={singles_events:{fee_krw:fee,min_age:19},singles_memberships:member?{status:'active',base_consent:true,age_19_confirmed:true,adult_verified_at:fee>0?'2026-12-01T00:00:00Z':null}:null};
 return {calls,from:n=>{const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:rows[n]??null,error:null})};return q},
  rpc:async n=>{calls.push(n);return {data:n==='singles_is_paid_member'?false:{status:'requested',taken:1},error:null}}};
}
const rsvp=a=>handleSinglesSocial(new Request('https://ekodi.kr/events/'+id+'/rsvp',{method:'POST',body:'{}'}),'/events/'+id+'/rsvp',a,uid,reply);
test('무료 행사는 구독 없이 참여 동의만으로 신청된다',async()=>{
 const a=admin({fee:0}),r=await rsvp(a);
 assert.equal(r.status,200);assert.ok(a.calls.includes('singles_event_rsvp'));
});
test('참여 동의가 없으면 무료 행사도, 구독이 없으면 참가비 행사도 막힌다',async()=>{
 let a=admin({fee:0,member:false}),r=await rsvp(a);
 assert.equal(r.status,403);assert.ok(!a.calls.includes('singles_event_rsvp'));
 a=admin({fee:10000});r=await rsvp(a);
 assert.equal(r.status,402);assert.ok(!a.calls.includes('singles_event_rsvp'));
 assert.equal(rsvpRequiresSubscription({}),true,'금액을 모르면 무료로 보지 않는다');
});
const env={SINGLES_M1_ENABLED:'true',SINGLES_SOCIAL_ENABLED:'true',SINGLES_API_URL:'https://renzehysxirjilvdxacv.supabase.co/functions/v1/singles-api',SUPABASE_URL:'https://renzehysxirjilvdxacv.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_x'};
const get=()=>routeSinglesSurface(new Request('https://ekodi.kr/singles/api/public/events'),env);
test('로그인 전 목록은 정해진 항목만 내보내고 실패를 빈 목록으로 숨기지 않는다',async()=>{
 const real=globalThis.fetch;
 try{
  globalThis.fetch=async()=>Response.json([{kind:'event',title:'모임',region:'전남광주',starts_at:'2027-01-09T08:00:00Z',schedule_note:'',fee_krw:0,min_age:19,host_user_id:uid,description:'비공개'}]);
  const r=await get();assert.equal(r.status,200);
  assert.deepEqual(Object.keys((await r.json()).events[0]).sort(),['fee_krw','kind','min_age','region','schedule_note','starts_at','title']);
  globalThis.fetch=async()=>new Response('x',{status:500});
  assert.equal((await get()).status,503);
 }finally{globalThis.fetch=real}
});
test('공개 함수는 지난 행사와 신청·운영자 정보를 내보내지 않는다',()=>{
 const sql=readFileSync(new URL('../supabase/migrations/20270101040000_singles_public_events.sql',import.meta.url),'utf8').replace(/^--.*$/gm,'');
 assert.match(sql,/state='published' and \(e\.kind='group' or e\.starts_at>now\(\)\)/);
 assert.match(sql,/set search_path=''/);
 assert.doesNotMatch(sql,/host_user_id|description|rsvps|grant select/);
});
test('행사 날짜·시각은 기기 시간대와 관계없이 한국 시간으로 보인다',()=>{
 const app=readFileSync(new URL('../sites/ekodi-singles/public/app.js',import.meta.url),'utf8');
 const src=app.slice(app.indexOf('function dateBadge('),app.indexOf('async function showEvents('));
 const text=(t,b='')=>({t:String(b),kids:[],setAttribute(){},append(...k){this.kids.push(...k)}});
 const {dateBadge,whenText}=new Function('text',src+';return {dateBadge,whenText}')(text);
 assert.deepEqual(dateBadge('2027-01-08T20:00:00Z').kids.map(k=>k.t),['1월','9','토요일']);
 assert.match(whenText({kind:'event',starts_at:'2027-01-09T08:00:00Z'}),/1월 9일.*오후 5:00/);
});
