// CINEMA-GATHERING-001: 에코디영화 첫 모임 사전 신청은 같은 토요모임 원장 한 곳에 쌓인다.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {handleSiteBoardRequest} from '../site-board-control.js';
import {missionSaturdayGuestJoin} from '../mission-saturday-event.js';
import {routeCulturePreview} from '../culture-preview-route.js';

const DATE='2027-01-30',CODE='ABCDE23456',text=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
function world(t,at){
  t.mock.timers.enable({apis:['Date'],now:new Date(at)});
  const raw=new DatabaseSync(':memory:');
  const prepare=sql=>{let args=[];const st={bind(...v){args=v.map(x=>x===undefined?null:x);return st},
    async run(){const r=raw.prepare(sql).run(...args);return {success:true,meta:{changes:Number(r.changes)}}},
    async first(){return raw.prepare(sql).get(...args)??null},async all(){return {results:raw.prepare(sql).all(...args)}}};return st};
  const DB={prepare,async batch(list){const out=[];for(const s of list)out.push(await s.run());return out}};
  raw.exec('CREATE TABLE admins(email TEXT,role TEXT);CREATE TABLE admin_google_accounts(email TEXT,role TEXT,status TEXT)');
  const env={DB,CONTROL_API:{fetch:async()=>new Response('{}',{status:401})}};
  const call=async(method='GET',{date=DATE,code='',body}={})=>{
    const r=await handleSiteBoardRequest(new Request('https://ekodi.kr/mission/board/api/saturday/event?date='+date,{method,
      headers:{...(method==='GET'?{}:{origin:'https://ekodi.kr'}),...(code?{'x-ekodi-rsvp-code':code}:{}),...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined}),env);
    return {status:r.status,data:await r.json()};
  };
  return {raw,call};
}
const body={name:'홍길동',phone:'01012345678',attendance:'join',companions:2,mealNote:'',privacyConsent:true,sameNameConfirmed:true,listNotice:true};

test('그 주가 되기 전에도 1월 30일 신청을 받고 고치고 취소할 수 있다',async t=>{
  const {raw,call}=world(t,'2027-01-01T14:00:00Z');
  const first=await call();
  assert.deepEqual([first.status,first.data.event.date,first.data.event.time,first.data.event.registrationOpen],[200,DATE,'11:00',true]);
  assert.equal((await call('POST',{code:CODE,body})).status,201);
  assert.equal((await call('POST',{code:CODE,body:{...body,companions:1}})).data.created,false);
  assert.equal((await call('GET',{code:CODE})).data.own.companions,1);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,1);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_events WHERE meeting_date=?').get(DATE).n,1);
  assert.equal((await call('POST',{code:CODE,body:{...body,privacyConsent:false}})).status,400);
  assert.equal((await call('DELETE',{code:CODE})).status,200);
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM ekodi_mission_saturday_event_rsvps').get().n,0);
});
test('정하지 않은 먼 토요일은 계속 닫혀 있다',async t=>{
  const {call}=world(t,'2027-01-01T14:00:00Z');
  assert.equal((await call('GET',{date:'2027-02-06'})).status,404);
});
test('그 주에는 같은 명단으로 이어지고, 시작하면 마감되고, 지나면 닫힌다',async t=>{
  const {call}=world(t,'2027-01-29T03:00:00Z');
  assert.equal((await call('POST',{code:CODE,body})).status,201);
  t.mock.timers.setTime(Date.parse('2027-01-30T02:30:00Z'));
  assert.equal((await call('POST',{code:CODE,body})).data.error,'registration_closed');
  t.mock.timers.setTime(Date.parse('2027-02-02T03:00:00Z'));
  assert.equal((await call()).status,404);
});
test('당일 모임이 시작된 뒤에도 영화 화면에서는 자정까지 신청할 수 있다',async t=>{
  const {call}=world(t,'2027-01-30T04:30:00Z');
  const now=(await call()).data.event;
  assert.deepEqual([now.registrationOpen,now.screeningOpen],[false,true]);
  assert.equal((await call('POST',{code:CODE,body})).data.error,'registration_closed');
  assert.equal((await call('POST',{code:CODE,body:{...body,screening:true}})).status,201);
  assert.equal((await call('GET',{code:CODE})).data.own.attendance,'join');
  assert.equal((await call('POST',{code:'ABCDE23457',body:{...body,screening:true}})).data.error,'duplicate_application');
  t.mock.timers.setTime(Date.parse('2027-01-30T15:00:01Z'));
  assert.notEqual((await call('POST',{code:'ABCDE23458',body:{...body,name:'김하나',screening:true}})).status,201);
});
test('집에서 보는 신청은 온라인 관람으로 남고 참석 인원에 들지 않는다',async t=>{
  const {raw,call}=world(t,'2027-01-02T04:30:00Z');
  const made=await call('POST',{code:CODE,body:{...body,online:true,screening:true}});
  assert.deepEqual([made.status,made.data.own.online,made.data.own.attendance,made.data.own.companions],[201,true,'maybe',0]);
  const row=raw.prepare('SELECT board_id,meal_note FROM ekodi_mission_saturday_event_rsvps').get();
  assert.equal(row.meal_note,'온라인 관람');
  const env={DB:{prepare:sql=>({bind:(...a)=>({first:async()=>raw.prepare(sql).get(...a)??null})})}};
  assert.equal(await missionSaturdayGuestJoin(env,row.board_id,DATE),0);
  const back=await call('POST',{code:CODE,body:{...body,screening:true}});
  assert.deepEqual([back.data.own.online,back.data.own.attendance,back.data.own.mealNote],[false,'join','']);
  assert.equal(await missionSaturdayGuestJoin(env,row.board_id,DATE),1);
});
test('화면: 영화모임이 첫 탭이고, 통신은 같은 주소로만, /film 은 에코디영화로 간다',async()=>{
  const html=text('culture-studio/cinema/index.html');
  assert.match(html,/role="tablist"[^>]*><button[^>]*data-tab="meeting"/);
  for(const id of ['meeting','talk','films'])assert.ok(html.includes('data-static-panel="'+id+'"'));
  assert.match(text('culture-studio/cinema/meeting.js'),/listNotice:true/);
  assert.doesNotMatch(text('culture-studio/cinema/meeting.js'),/innerHTML|https?:\/\//);
  const env={DB:{prepare:()=>({all:async()=>({results:[]})})},ASSETS:{fetch:async()=>new Response('x')}};
  const r=await routeCulturePreview(new Request('https://ekodi.kr/film?x=1'),env);
  assert.deepEqual([r.status,r.headers.get('location')],[302,'/cinema/?x=1']);
  assert.equal(await routeCulturePreview(new Request('https://ekodi.kr/films'),env),null);
});
