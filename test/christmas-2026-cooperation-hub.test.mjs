import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import vm from 'node:vm';
import {cooperationRoute,renderCooperationPage,buildCooperationNote,COOP_PAGES,COOP_TARGETS,COOP_PLACES} from '../christmas-2026-cooperation-hub.js';
import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
const catalog={ok:true,guest_registration_ready:true,activities:[
 {activity_key:'261225-christmas-worship',title:'성탄기념예배',starts_at:'2026-12-25T02:00:00Z',ends_at:'2026-12-25T03:00:00Z',registration_open:true,remaining:null},
 {activity_key:'261225-christmas-open-table',title:'식탁나눔',starts_at:'2026-12-25T06:00:00Z',ends_at:'2026-12-25T08:00:00Z',registration_open:true,capacity:50,remaining:12},
 {activity_key:'261220-christmas-outreach-am',title:'거리',starts_at:'2026-12-20T01:00:00Z',ends_at:'2026-12-20T03:00:00Z',registration_open:true,remaining:0},
 {activity_key:'261225-christmas-cooperation',title:'협력',starts_at:'2026-12-25T02:00:00Z',registration_open:true}]};
const LEDGER_RE=/^기관·단체: [^\n]+\n협력 내용: .+/;

test('route recognizes every hub page on both sites and nothing else',()=>{
 for(const site of ['mission','church'])for(const page of COOP_PAGES){const p='/'+site+'/christmas/2026/cooperation'+(page?'/'+page:'');assert.deepEqual(cooperationRoute(p),{site,page});assert.deepEqual(cooperationRoute(p+'/'),{site,page});}
 assert.deepEqual(cooperationRoute('/ekodimission/christmas/2026/cooperation/join'),{site:'mission',page:'join'});
 for(const bad of ['/mission/christmas/2026','/mission/christmas/2026/cooperation/admin','/church/christmas/2025/cooperation','/mission/christmas/2026/cooperationx'])assert.equal(cooperationRoute(bad),null);
});
test('every page renders in Korean and English with shared header, language switch and canonical identity',()=>{
 for(const site of ['mission','church'])for(const lang of ['ko','en'])for(const page of COOP_PAGES){
  const html=renderCooperationPage(catalog,{site,page,lang});
  assert.match(html,/^<!doctype html>/);assert.ok(html.includes('data-mission-nav'));assert.ok(html.includes('lang="'+(lang==='en'?'en':'ko')+'"'));
  assert.ok(html.includes('<link rel="canonical" href="https://ekodi.kr/'+site+'/christmas/2026/cooperation'+(page?'/'+page:'')+'">'));
  assert.ok(html.includes(site==='church'?'EKODI CHURCH':'EKODI MISSION'));
  assert.ok(html.includes('aria-current="page"'));assert.ok(html.includes('<link rel="stylesheet" href="/mission/assets/shell.css">'),'shared mission header style');assert.ok(html.includes('/mission/assets/christmas-2026-cooperation.js'));
  assert.doesNotMatch(html,/<script>(?!<\/script>)/,'no inline scripts (strict CSP)');assert.doesNotMatch(html,/ style="/,'no inline styles');
 }
 assert.equal(renderCooperationPage(catalog,{page:'admin'}),null);
});
test('hub shows identity, buttons, ten menu cards, programmes A–H, goals labelled as goals and the slogan',()=>{
 const html=renderCooperationPage(catalog,{site:'mission'});
 for(const s of ['우리 동네, 함께 만드는 성탄','Christmas Together in Our Community','함께 참여하기','지역교회 및 단체 협력','성탄활동 제안하기','공동 일정 보기','한 교회 한 활동, 한 단체 한 활동, 한 사람 한 나눔.','실제 사진 · 12월 12일 성탄 준비모임','제안 목표입니다 · 실제 실적이 아닙니다'])assert.ok(html.includes(s),s);
 assert.equal((html.match(/class="coop-card"/g)||[]).length,10);
 assert.equal((html.match(/class="coop-program"/g)||[]).length,8);
 assert.equal(COOP_TARGETS.length,6);assert.ok(html.includes('1,000'));
 assert.ok(html.indexOf('성탄 거리축하')<html.indexOf('열린 성탄식탁'),'street celebration stays first');
});
test('no unconfirmed partner, preparatory meeting or invented result is published',()=>{
 for(const page of COOP_PAGES){const html=renderCooperationPage(catalog,{site:'mission',page});
  for(const name of ['청계제일교회','청계중앙교회','엘림전원교회','글로벌교회','빈들에세운교회','도림교회','신성교회','상인회','학생회'])assert.ok(!html.includes(name),page+' leaks '+name);
  assert.ok(!html.includes('12월 16일'),'preparatory meeting is still under discussion');}
 const map=renderCooperationPage(catalog,{site:'mission',page:'map'});
 assert.ok(map.includes('백련동1길 17-4'));assert.ok(map.includes('장소 확정 후 주소를 공개합니다'));
 assert.ok(COOP_PLACES.every(p=>p.verified?p.addressKo:!p.addressKo));
});
test('calendar lists only published catalog rows, excludes the cooperation ledger row and supports filters',()=>{
 const html=renderCooperationPage(catalog,{site:'church',page:'calendar'});
 assert.equal((html.match(/data-coop-kind=/g)||[]).length,3);
 assert.ok(html.includes('data-coop-kind="street"'));assert.ok(html.includes('대기 신청'));
 assert.ok(html.includes('data-coop-filter="worship"'));
 assert.ok(renderCooperationPage({activities:[]},{page:'calendar'}).includes('일정 정보를 불러오지 못했습니다.'));
});
test('forms carry consent, honeypot, visibility and no public contact output',()=>{
 for(const page of ['join','proposals','sharing']){const html=renderCooperationPage(catalog,{page});
  assert.ok(html.includes('name="consent" required'));assert.ok(html.includes('name="website" tabindex="-1"'));assert.ok(html.includes('name="visibility" value="private" checked'));}
 const join=renderCooperationPage(catalog,{page:'join'});
 for(const v of ['church','person','family','group','shop','company','other'])assert.ok(join.includes('name="ptype" value="'+v+'"'));
 assert.equal((join.match(/name="coopType"/g)||[]).length,15);
});
test('ledger note always satisfies the existing cooperation contract and stays within 500 chars',()=>{
 const long='가'.repeat(400);
 const cases=[['join',{ptype:'church',organization:'',types:['street','music'],area:'청계면',details:long,offer:long,visibility:'name'}],['proposal',{title:'성탄 음악회',organization:'',details:'취지'}],['sharing',{direction:'need',offer:'쌀',organization:'우리 모임\n줄바꿈'}],['join',{}]];
 for(const [k,f] of cases){const n=buildCooperationNote(k,f);assert.match(n,LEDGER_RE);assert.ok(n.length<=500);assert.equal(n.split('\n').length,2);}
 assert.match(buildCooperationNote('join',{ptype:'church',types:['street']}),/^기관·단체: 교회\n협력 내용: \[협력 신청\] 유형: 교회 \/ 협력: 거리 성탄축하 \/ 공개: 비공개$/);
});
test('client note builder mirrors the server builder',()=>{
 const src=readFileSync(new URL('../space/christmas-2026-cooperation.js',import.meta.url),'utf8');
 const fn=src.slice(src.indexOf('const TYPES='),src.indexOf('// Preselect'));
 const ctx={};vm.createContext(ctx);vm.runInContext(fn+';this.note=note;',ctx);
 for(const [k,f] of [['join',{ptype:'shop',organization:'꽃집',types:['space','goods'],when:'12/20',visibility:'name'}],['proposal',{title:'음악회',people:3,details:'함께'}],['sharing',{direction:'give',offer:'담요 5장'}]])assert.equal(ctx.note(k,f),buildCooperationNote(k,f));
 assert.ok(src.includes("'/mission/api/christmas/2026/guest'"));assert.ok(src.includes("keys:['261225-christmas-cooperation']"));
});
test('workers route both sites to the hub and serve its assets; main page links to it',()=>{
 const worker=readFileSync(new URL('../space-worker.js',import.meta.url),'utf8');
 assert.ok(worker.includes("['/ekodimission/assets/christmas-2026-cooperation.js','/christmas-2026-cooperation.js']"));assert.ok(worker.includes('EKODIMISSION_ASSETS.set(k,v)'));
 assert.ok(worker.includes("['/ekodimission/assets/christmas-2026-cooperation.css','/christmas-2026-cooperation.css']"));
 assert.ok(worker.includes("cooperationRoute(url.pathname)?.site==='church'"));
 const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
 const start=router.indexOf('/^\\/church\\/christmas\\/2026(?:\\/cooperation');assert.ok(start>0,'church hub route in entry worker');
 const re=new RegExp(router.slice(start+1,router.indexOf('$/.test(url.pathname)',start)+1));
 for(const p of ['/church/christmas/2026','/church/christmas/2026/cooperation/','/church/christmas/2026/cooperation','/church/christmas/2026/cooperation/map'])assert.ok(re.test(p),p);
 for(const p of ['/church/christmas/2026/','/church/christmas/2026/other','/church/christmas/2026/cooperation/admin'])assert.ok(!re.test(p),p);
 for(const site of ['mission','church']){const html=renderMissionChristmas2026(catalog,{site});assert.ok(html.includes('href="/'+site+'/christmas/2026/cooperation"'));}
 readFileSync(new URL('../space/christmas-2026-cooperation.css',import.meta.url));readFileSync(new URL('../space/christmas-2026-prep-09.jpg',import.meta.url));
});

test('sub-navigation stays one scrollable row on mobile',()=>{const css=readFileSync(new URL('../space/christmas-2026-cooperation.css',import.meta.url),'utf8');assert.match(css,/\.coop-subnav\{[^}]*flex-wrap:nowrap[^}]*overflow-x:auto/);});
