import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {dropRepeatedBulletinEvents,mergePublishedMeetings,nameRegularMeetings,readPublishedMeetings,schedulePastStart} from '../church-shared-meetings.js';

const base=[
  {source:'ekodimission',date:'2027-01-02',time:'11:00',title:'토요 성경토론과 함께하는 식사',kind:'recurring-meeting'},
  {source:'ekodimission',date:'2027-01-09',time:'11:00',title:'특별 초청 모임',kind:'recurring-meeting'},
  {source:'ekodichurch',date:'2027-01-03',time:'11:00',title:'주일예배',kind:'recurring-worship'},
  {source:'ekodichurch',date:'2027-01-03',time:'23:30',title:'에코디 심야기도회',kind:'recurring-prayer'},
  {source:'ekodichurch',date:'2027-01-10',time:'11:00',title:'엘림전원교회 연합예배',kind:'church-bulletin-event'}];
const rows=[
  {service_type:'saturday',service_date:'2027-01-02',service_time:'11:00:00',title:'토요 말씀'},
  {service_type:'sunday',service_date:'2027-01-03',service_time:'11:00:00',title:'주일 말씀'},
  {service_type:'sunday',service_date:'2027-01-10',service_time:'11:00:00',title:'연합 말씀'},
  {service_type:'sunday',service_date:'2026-12-27',service_time:'11:00:00',title:'지난 말씀'},
  {service_type:'sunday',service_date:'2026-01-04',service_time:'11:00:00',title:'오래된 말씀'},
  {service_type:'other',service_date:'2027-01-04',title:'x'}];
test('one meeting keeps one name and one row, with the published topic attached',()=>{
  const out=mergePublishedMeetings(nameRegularMeetings(base),rows,'2026-09-29');
  const on=d=>out.filter(x=>x.date===d&&x.time==='11:00').map(x=>[x.label||x.title,x.description]);
  assert.deepEqual(on('2027-01-02'),[['토요모임','토요 말씀']]);
  assert.deepEqual(on('2027-01-03'),[['주일모임','주일 말씀']]);
  assert.deepEqual(on('2027-01-09'),[['특별 초청 모임',undefined]]);
  assert.deepEqual(on('2027-01-10'),[['엘림전원교회 연합예배','연합 말씀']]);
  assert.ok(out.some(x=>x.kind==='recurring-prayer'));
  assert.equal(out[0].title,'토요 성경토론과 함께하는 식사','other sites keep the original title');
  const after=mergePublishedMeetings([{source:'ekodichurch',date:'2027-01-03',time:'12:30',title:'공동의회 (주일예배 후)',kind:'church-key-event'}],rows,'2027-01-03');
  assert.equal(after[0].description,undefined);assert.ok(after.some(x=>x.label==='주일모임'&&x.date==='2027-01-03'));
});
test('a held Sunday without another record is added; older or unknown rows are not',()=>{
  const out=mergePublishedMeetings([],rows,'2026-09-29');
  const held=out.find(x=>x.date==='2026-12-27');
  assert.equal(held.label,'주일모임');assert.equal(held.url,'/ekodichurch/worship/2026-12-27/?view=bulletin');
  assert.equal(out.length,4);
  assert.equal(schedulePastStart('2026-12-30'),'2026-09-29');
});
test('only published meetings are read, and a failed read keeps the calendar up',async()=>{
  let seen='';
  await readPublishedMeetings({url:'https://x',apikey:'k',from:'2026-09-29',fetcher:async u=>{seen=String(u);return {ok:true,json:async()=>[]};}});
  assert.match(seen,/is_published=eq\.true/);assert.doesNotMatch(seen,/sermon|notice|prayer/);
  assert.deepEqual(await readPublishedMeetings({url:'https://x',apikey:'k',from:'2026-09-29',fetcher:async()=>{throw new Error('down');}}),[]);
});
test('past schedules are a separate list and never mixed into upcoming items',()=>{
  const js=readFileSync(new URL('../site-board-control.js',import.meta.url),'utf8');
  assert.match(js,/items:visible,past\}/);
  assert.match(js,/upcomingOnly\(regular\)\.slice\(0,30\)/);
  assert.match(js,/pastOnly\(\[\.\.\.regular,\.\.\.christmasEvents\]\)\.filter\(allowed\)/);
});
test('bulletin news never repeats an officially listed event of the same day',()=>{
  const b=(date,title,time='')=>({date,title,time,kind:'church-bulletin-event'});
  const items=[{date:'2026-12-27',time:'12:30',title:'2026년 에코디교회 제3회 공동의회',kind:'official-post'},
    {date:'2026-12-27',time:'11:00',title:'주일예배',label:'주일모임',kind:'recurring-worship'},
    b('2026-12-27','주일모임 후 2026년 제3회 공동의회'),b('2026-12-27','주일모임 후 제3회 공동의회'),b('2026-12-25','성탄예배'),
    b('2026-12-31','송구영신모임','23:30'),b('2026-12-31','송구영신예배'),b('2027-01-06','주현절'),b('2027-01-10','엘림전원교회 연합예배','11:00')];
  const out=dropRepeatedBulletinEvents(items,[{date:'2026-12-25',time:'11:00',title:'2026 성탄축하예배 (언약교회 연합)'}]);
  assert.deepEqual(out.map(x=>x.title),['2026년 에코디교회 제3회 공동의회','주일예배','송구영신모임','주현절','엘림전원교회 연합예배']);
});
test('completed Saturday meetings stay in the past list with their recorded time and place',()=>{
  assert.match(readFileSync(new URL('../site-board-control.js',import.meta.url),'utf8'),/meeting_date<\? AND status IN \('scheduled','completed'\)/);
});
