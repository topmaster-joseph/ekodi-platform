import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {bulletinScheduleItems,mergeBulletinSchedule,readBulletinWeeks,announceFromBulletinPage} from '../church-bulletin-schedule.js';
import {churchSundayWorshipEvents} from '../site-board-control.js';

const jan3=['새로 나오신 분과 오랜만에 나오신 분을 주님의 이름으로 환영합니다.',
  '매주 화요일 오전 10시, 평공목(평생공부하는목회자) 모임이 있습니다.',
  '매주 토요일 오전 11시, 에코디 토요모임을 위해 기도와 협력을 위해 기도해주세요.',
  '매주 일요일, 함께찬양하는사람들(함찬사) 모임을 위해 기도해 주세요.',
  '오늘 1월 3일은 성탄 후 둘째 주일, 새해 첫 주일입니다. 약속을 이루시는 하나님 앞에서 새해를 시작합니다.',
  '1월 6일(수)은 주현절입니다. 1월 공통본문 열왕기상 1–8장을 매일묵상으로 함께 읽어요.',
  '1월 10일(주일) 예배는 엘림전원교회와 연합으로 드립니다(시간·장소 추후 안내).',
  '1월 매일묵상은 열왕기상 1–8장입니다.'];
const dec27=['12월 31일(목) 송구영신모임이 있습니다(시간 추후 안내). 감사로 한 해를 마무리합시다.',
  '오늘 주일모임 후 2026년 제3회 공동의회가 있습니다. 세례교인은 참석해 주세요.',
  '1월 6일(수)은 주현절입니다.','1월 8일(금) 홍길동 성도 수술이 있습니다.'];

test('dated bulletin announcements become schedule items without guessing time or place',()=>{
  const items=bulletinScheduleItems('2027-01-03',jan3);
  assert.deepEqual(items.map(i=>[i.date,i.time,i.title,i.venue]),[
    ['2027-01-05','10:00','평공목(평생공부하는목회자) 모임',''],
    ['2027-01-06','','주현절',''],
    ['2027-01-10','','엘림전원교회 연합예배','장소 추후 안내']]);
  assert.equal(items[2].url,'/ekodichurch/worship/2027-01-03/?view=bulletin');
});
test('year rollover, today lines and private lines',()=>{
  assert.deepEqual(bulletinScheduleItems('2026-12-27',dec27).map(i=>[i.date,i.title]),[
    ['2026-12-31','송구영신모임'],['2026-12-27','주일모임 후 2026년 제3회 공동의회'],['2027-01-06','주현절']]);
  const [e]=bulletinScheduleItems('2027-01-03',['1월 17일(주일) 오후 2시 30분 신년 세미나가 있습니다(장소: 목포 평화광장).']);
  assert.deepEqual([e.time,e.title,e.venue],['14:30','신년 세미나','목포 평화광장']);
  assert.deepEqual(bulletinScheduleItems('2027-01-03',['1월 9일까지 수련회 신청을 받습니다.','2월 30일 행사가 있습니다.']),[]);
});
test('2027-01-10 union worship carries the confirmed time and place',()=>{
  const [e]=bulletinScheduleItems('2027-01-03',['1월 10일(주일) 오전 11시, 엘림전원교회와 연합예배를 드립니다(장소: 엘림전원교회).']);
  assert.deepEqual([e.date,e.time,e.title,e.venue],['2027-01-10','11:00','엘림전원교회 연합예배','엘림전원교회']);
});
test('newest bulletin wins, existing items are not repeated, union Sunday replaces regular worship',()=>{
  const base=[...churchSundayWorshipEvents('2026-12-29'),{source:'ekodichurch',date:'2026-12-31',time:'23:00',title:'송구영신모임 안내',kind:'official-post'}];
  const out=mergeBulletinSchedule(base,[{service_date:'2026-12-27',announce:dec27},{service_date:'2027-01-03',announce:jan3}],'2026-12-29');
  assert.deepEqual(out.filter(i=>i.date==='2027-01-10').map(i=>i.title),['엘림전원교회 연합예배']);
  assert.equal(out.filter(i=>i.title==='주현절').length,1);
  assert.equal(out.filter(i=>/송구영신/.test(i.title)).length,1);
  assert.ok(out.some(i=>i.date==='2027-01-17'&&i.title==='주일예배'));
});
test('stored list is the source; unsaved weeks fall back to the prepared page; failure keeps the calendar',async()=>{
  const seen=[];
  const fetcher=async u=>{seen.push(String(u));return String(u).includes('/rest/v1/')
    ?new Response(JSON.stringify([{service_date:'2027-01-03',announce:null},{service_date:'2026-12-27',announce:dec27}]))
    :new Response('<div data-b="announce"><ul><li><strong>1월 6일(수)은 주현절입니다.</strong></li></ul></div>');};
  const weeks=await readBulletinWeeks({CHURCH_BULLETIN_SOURCE:'https://b.test/'},{url:'https://db.test',apikey:'k',today:'2026-12-29',fetcher,now:1e9});
  assert.match(seen[0],/is_published=eq\.true/);
  assert.deepEqual(weeks[0],{service_date:'2027-01-03',announce:['1월 6일(수)은 주현절입니다.']});
  const down=await readBulletinWeeks({},{url:'https://db.test',apikey:'k',today:'2026-12-30',fetcher:async()=>{throw new Error('x')},now:2e9});
  assert.ok(Array.isArray(down));
  assert.equal(announceFromBulletinPage('<p></p>'),null);
  assert.match(readFileSync(new URL('../site-board-control.js',import.meta.url),'utf8'),/mergeBulletinSchedule\(items,bulletinWeeks,today\)/);
});
