// SINGLES-COMMUNITY-MEETINGS-001 (2026-12-10): 동행 컨셉 확대(만 19세 이상·결혼 비전제 만남 공동체),
// 교회·선교회 정기모임 읽기 전용 연동, 유료+만 19세 이상 행사만 본인인증.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {routeSinglesSurface} from '../singles-surface.js';

const env={SINGLES_PUBLIC_PREVIEW_ENABLED:'true',SINGLES_M1_ENABLED:'false',ASSETS:{fetch:async()=>new Response('x')}};
const get=path=>routeSinglesSurface(new Request('https://ekodi.kr'+path),env);
const app=await readFile(new URL('../sites/ekodi-singles/public/app.js',import.meta.url),'utf8');
const social=await readFile(new URL('../supabase/functions/singles-api/social.ts',import.meta.url),'utf8');

function picker(){
  const src=app.slice(app.indexOf('//<community-meetings-picker>'),app.indexOf('//</community-meetings-picker>'));
  const order=app.match(/const COMMUNITY_MEETING_ORDER=(\{[^}]+\});/)[1];
  return new Function('const COMMUNITY_MEETING_ORDER='+order+';'+src+';return pickCommunityMeetings;')();
}

test('concept copy: adults 19+, not premised on marriage, marriage-brokerage disclaimers kept',async()=>{
  const home=await (await get('/singles')).text();
  assert.match(home,/만 19세 이상 성인이 서로를 존중하며 만남을 이어 가는 EKODI 동행 만남 공동체/);
  assert.doesNotMatch(home,/크리스천 싱글 공동체/);
  const terms=await (await get('/singles/terms')).text();
  assert.match(terms,/만 19세 이상 성인이 결혼을 전제로 하지 않고/);
  assert.doesNotMatch(terms,/결혼 전 성인/);
  assert.match(terms,/결혼 상대를 소개·알선·중개하는 서비스가 아닙니다/);
  assert.match(terms,/참가비가 있고 대상이 만 19세 이상인 행사·모임은 신청 전에 성인 본인인증/);
  assert.doesNotMatch(app,/결혼 전 성인/);
});

test('regular-meeting slot is rendered on home (compact) and groups (full) only',async()=>{
  assert.match(await (await get('/singles')).text(),/data-community-meetings="compact"/);
  assert.match(await (await get('/singles/groups')).text(),/data-community-meetings="full"/);
  for(const p of ['/singles/events','/singles/my','/singles/discover'])assert.doesNotMatch(await (await get(p)).text(),/data-community-meetings/,p);
});

test('meetings come read-only from the church/mission federation and never link away',()=>{
  assert.match(app,/COMMUNITY_MEETINGS_SOURCE='\/ekodichurch\/board\/api\/shared-schedules'/);
  const block=app.slice(app.indexOf('async function loadCommunityMeetings'),app.indexOf('async function main'));
  assert.doesNotMatch(block,/\.url|ekodichurch\/#|\/ekodimission\?|\/live\/church/);
  assert.match(block,/credentials:'omit'/);
  const pick=picker();
  const data={ok:true,mode:'published-read-only',items:[
    {source:'ekodichurch',date:'2026-12-10',time:'23:30',venue:'에코디교회 · 온라인',title:'에코디 심야기도회',url:'/live/church/',kind:'recurring-prayer'},
    {source:'ekodimission',date:'2026-12-12',time:'11:00',venue:'에코디교회',title:'토요 성경토론과 함께하는 식사',url:'/ekodimission?x',kind:'recurring-meeting'},
    {source:'ekodichurch',date:'2026-12-13',time:'11:00',venue:'에코디교회',title:'주일예배',kind:'recurring-worship'},
    {source:'ekodichurch',date:'2026-12-13',time:'23:30',venue:'에코디교회',title:'에코디 심야기도회',kind:'recurring-prayer'},
    {source:'ekodichurch',date:'2026-12-01',time:'11:00',venue:'과거',title:'지난 예배',kind:'recurring-worship'},
    {source:'elsewhere',date:'2026-12-12',time:'10:00',title:'외부',kind:'recurring-meeting'},
    {source:'ekodichurch',date:'2026-12-14',time:'10:00',title:'게시판 일정',kind:'board'}]};
  const out=pick(data,'2026-12-10');
  assert.deepEqual(out.map(m=>[m.kind,m.date]),[['recurring-meeting','2026-12-12'],['recurring-worship','2026-12-13'],['recurring-prayer','2026-12-10']]);
  assert.equal(out[0].title,'토요모임 · 토요 성경토론과 함께하는 식사');
  assert.equal(out[0].sourceLabel,'에코디선교회');
  assert.ok(out.every(m=>!('url' in m)));
  assert.deepEqual(pick({ok:true,mode:'draft',items:data.items},'2026-12-10'),[]);
  assert.deepEqual(pick(null,'2026-12-10'),[]);
});

test('adult verification is required only for paid events targeted at 19+',()=>{
  const fn=social.match(/export function rsvpRequiresAdultVerification\([^)]*\)\{([\s\S]*?)\n\}/);
  assert.ok(fn,'helper exists');
  const js=fn[1]; // body carries no type annotations
  const requires=new Function('ev',js);
  assert.equal(requires({fee_krw:10000,min_age:19}),true);
  assert.equal(requires({fee_krw:10000,min_age:null}),true,'missing age defaults to 19+');
  assert.equal(requires({fee_krw:0,min_age:19}),false);
  assert.equal(requires({fee_krw:10000,min_age:0}),false);
  const rsvp=social.slice(social.indexOf("if(rsvpId&&method==='POST')"),social.indexOf("if(rsvpId&&method==='DELETE')"));
  assert.match(rsvp,/if\(!active\(m\)\)return reply\(req,\{error:'membership_consent_required'\},403\)/);
  assert.match(rsvp,/if\(rsvpRequiresAdultVerification\(target\)&&!verified\(m\)\)return reply\(req,\{error:'adult_verification_required'\},403\)/);
  assert.ok(rsvp.indexOf('rsvpRequiresAdultVerification')<rsvp.indexOf("admin.rpc('singles_event_rsvp'"));
  assert.match(social,/export const EVENT_MIN_AGES=\[0,19\]/);
  assert.match(social,/select\('fee_krw,min_age'\)\.eq\('id',rsvpId\)/);
  assert.match(social,/if\(!EVENT_MIN_AGES\.includes\(v\.min_age\)\)return reply\(req,\{error:'invalid_min_age'\},400\)/);
  assert.match(app,/field\('대상 나이/);
  assert.match(app,/min_age:Number\(minAge\.value\)/);
});


test('min_age migration is additive with a safe default and listed in the deploy contract',async()=>{
  const sql=await readFile(new URL('../supabase/migrations/20261210010000_singles_event_min_age.sql',import.meta.url),'utf8');
  assert.match(sql,/add column if not exists min_age smallint not null default 19/);
  assert.match(sql,/check \(min_age in \(0,19\)\)/);
  assert.doesNotMatch(sql,/drop table|drop column|delete from/i);
  const contract=JSON.parse(await readFile(new URL('../config/singles-api-db-contract.json',import.meta.url),'utf8'));
  assert.ok(contract.required_columns.includes('public.singles_events.min_age'));
});
