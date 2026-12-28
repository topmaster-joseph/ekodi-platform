import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MOKPO_2027 as U, REGIONAL_NATIONALS, REGIONAL_REGIONS, ADMISSION_NEWS, matchTracks, scheduleState } from '../admission-catalog.js';
import { isAdmissionPath, routeAdmission, ADMISSION_JS, ADMISSION_TABS } from '../admission-route.js';
import { PLATFORM_ROUTE_REGISTRY } from '../platform-route-registry.js';
import { trafficSiteIdForVisit } from '../traffic-intelligence.js';
import { linkPreviewSiteForPath } from '../link-preview-sites.js';

const req=(p,init)=>new Request('https://ekodi.kr'+p,init);
const base={person:'kr',susi:'no',age:'u25',work:'none',csat:'yes',voc:'no',local:'no',need:'no'};
const ids=x=>matchTracks({...base,...x}).ids;

test('route: own path only, read-only, strict CSP, registered everywhere',async()=>{
  assert.equal(isAdmissionPath('/admission'),true);assert.equal(isAdmissionPath('/admissions'),false);
  for(const p of ['/admission','/admission/']){const r=await routeAdmission(req(p));assert.equal(r.status,200);assert.match(r.headers.get('content-security-policy'),/script-src 'self'/)}
  assert.equal((await routeAdmission(req('/admission/x'))).status,404);assert.equal((await routeAdmission(req('/admission/',{method:'POST'}))).status,405);assert.equal(await routeAdmission(req('/x')),null);
  assert.equal(await (await routeAdmission(req('/admission/',{method:'HEAD'}))).text(),'');
  assert.equal((await (await routeAdmission(req('/admission/health'))).json()).personalDataStored,false);
  assert.ok(PLATFORM_ROUTE_REGISTRY.platformServices.includes('admission'));assert.equal(trafficSiteIdForVisit('ekodi.kr','admission'),'admission');assert.equal(linkPreviewSiteForPath('/admission/').key,'admission');
  assert.match(readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8'),/isAdmissionPath\(url\.pathname\)\)\{const admission=await routeAdmission\(request\)/);
});
test('page: all tabs, no inline script, no data entry beyond choices, independence and check date shown',async()=>{
  const html=await (await routeAdmission(req('/admission/'))).text();
  for(const [id,ko] of ADMISSION_TABS){assert.ok(html.includes(ko));assert.ok(html.includes(`id="${id}"`))}
  assert.doesNotMatch(html,/onclick=|<script>|style="|type="(?:text|tel|email|number)"|<textarea|<form/);
  assert.match(html,/대학과 관계없는 독립 무료 안내/);assert.match(html,/기준일 2026-12-28/);assert.match(html,/최종 모집인원은 아직 확인되지 않았습니다/);
  assert.doesNotThrow(()=>new Function(ADMISSION_JS));assert.doesNotMatch(ADMISSION_JS,/fetch\(|sendBeacon|XMLHttpRequest/);
});
test('catalog agrees with the official guide totals (71 seats)',()=>{
  const sum=g=>U.units.filter(u=>u[0]===g).reduce((a,u)=>a+u[2],0);
  assert.equal(sum('가'),34);assert.equal(sum('다'),29);
  assert.equal(U.tracks.filter(x=>typeof x.seats==='number').reduce((a,x)=>a+x.seats,0),71);
  for(const id of ['adult','mature','worker','need','rural'])assert.equal(U.tracks.find(x=>x.id===id).seats,'carry',id);
  for(const x of U.schedule)assert.ok(Date.parse(x.start)<Date.parse(x.end),x.id);
  for(const u of Object.values(U.sources))assert.match(u,/^https?:\/\//);
});
test('finder: early-round admits are blocked whatever else they answer',()=>{
  for(const person of ['kr','foreign','overseas'])assert.deepEqual(matchTracks({...base,person,susi:'yes'}),{blocked:true,ids:[]});
});
test('finder: eligibility rules',()=>{
  assert.deepEqual(ids({}),['csat','college']);
  assert.deepEqual(ids({csat:'no'}),['college','csat']);
  assert.ok(ids({age:'30',csat:'no'}).includes('mature')&&ids({age:'30'}).includes('adult'));
  assert.ok(ids({age:'25'}).includes('adult')&&!ids({age:'25'}).includes('mature'));
  assert.ok(ids({work:'job'}).includes('adult'));assert.ok(!ids({voc:'yes',work:'job'}).includes('worker'));assert.ok(ids({voc:'yes',work:'job3'}).includes('worker'));
  assert.ok(ids({local:'yes',need:'yes'}).includes('localNeed'));assert.ok(!ids({need:'yes'}).includes('localNeed'));assert.ok(!ids({local:'yes',csat:'no'}).includes('local'));
  assert.deepEqual(ids({person:'foreign'}),['intl','overseas']);assert.deepEqual(ids({person:'overseas'}),['overseas']);
  for(const a of ['u25','25','30'])for(const w of ['none','job','job3'])for(const id of ids({age:a,work:w,voc:'yes',local:'yes',need:'yes'}))assert.ok(U.tracks.some(x=>x.id===id));
});
test('schedule state follows Korean calendar days',()=>{
  const x=U.schedule.find(s=>s.id==='apply'),at=s=>scheduleState(x,Date.parse(s));
  assert.deepEqual(at('2026-12-28T23:50:00+09:00'),{state:'soon',days:7});assert.deepEqual(at('2027-01-04T08:59:00+09:00'),{state:'soon',days:0});
  assert.deepEqual(at('2027-01-04T09:00:00+09:00'),{state:'open',days:3});assert.deepEqual(at('2027-01-07T17:59:00+09:00'),{state:'open',days:0});assert.equal(at('2027-01-07T18:00:01+09:00').state,'done');
});
test('browser copy survives the bundler: helpers defined, embedded functions carry no inner function',()=>{
  // 2026-12-28 운영 확인: 묶음 도구가 넣은 __name 때문에 D-day 와 첫 결과가 멈췄다.
  assert.match(ADMISSION_JS,/const __name=f=>f;/);
  for(const fn of [matchTracks,scheduleState])assert.equal((fn.toString().match(/function\b|=>/g)||[]).length,1);
});
test('30 regional national universities: official list, honest unknowns, no close outside the national window',()=>{
  assert.equal(REGIONAL_NATIONALS.length,30);assert.equal(new Set(REGIONAL_NATIONALS.map(x=>x.name)).size,30);
  const regions=new Set(REGIONAL_REGIONS.map(r=>r[0]));
  for(const x of REGIONAL_NATIONALS){
    assert.ok(regions.has(x.region),x.name);assert.equal(x.level==='check',x.close===null,x.name);
    if(x.url)assert.match(x.url,/^https?:\/\/[a-z0-9.-]+\.ac\.kr\//,x.name);
    if(x.close){const c=Date.parse(x.close);assert.ok(c>=Date.parse('2027-01-06T00:00:00+09:00')&&c<=Date.parse('2027-01-07T23:59:59+09:00'),x.name)}
  }
  assert.equal(REGIONAL_NATIONALS.find(x=>x.name==='경북대학교').close,'2027-01-06T18:00:00+09:00');
});
test('page lists every regional university and says which tabs are Mokpo only',async()=>{
  const html=await (await routeAdmission(req('/admission/'))).text();
  assert.equal((html.match(/class="ad-uni"/g)||[]).length,30);for(const x of REGIONAL_NATIONALS)assert.ok(html.includes(x.name));
  assert.match(html,/1\.6\(수\) 18:00/);for(const h of ['국립목포대 일정','국립목포대 전형별','국립목포대 제출 서류'])assert.ok(html.includes(h));
});
test('closing hours: the ones that are easy to get wrong stay as checked against the guides',()=>{
  const at=n=>{const x=REGIONAL_NATIONALS.find(u=>u.name.startsWith(n));return [x.open,x.close].map(v=>v&&v.slice(8,13))};
  // 부산대와 부산교대(연제캠퍼스)는 접수 시각이 다르다. 2026-12-28 요강 대조에서 뒤바뀐 값을 바로잡았다.
  assert.deepEqual(at('부산대학교'),['05T10','07T18']);assert.deepEqual(at('부산교육대학교'),['04T10','07T17']);
  assert.deepEqual(at('공주교육대학교'),['05T10','07T16']);assert.deepEqual(at('한국교원대학교'),['05T10','07T18']);
  for(const n of ['춘천교육','청주교육','전주교육'])assert.equal(at(n)[1],'07T17',n);
  for(const x of REGIONAL_NATIONALS)if(x.open&&x.close)assert.ok(Date.parse(x.open)<Date.parse(x.close),x.name);
});
test('news tab: newest first, unique https/http links, every item in the list',async()=>{
  const html=await (await routeAdmission(req('/admission/'))).text();
  assert.ok(ADMISSION_NEWS.length>=10);assert.equal(new Set(ADMISSION_NEWS.map(x=>x.url)).size,ADMISSION_NEWS.length);
  assert.deepEqual(ADMISSION_NEWS.map(x=>x.date),ADMISSION_NEWS.map(x=>x.date).sort().reverse());
  for(const x of ADMISSION_NEWS){assert.match(x.date,/^2026-\d\d-\d\d$/);assert.match(x.url,/^https?:\/\//);assert.ok(html.includes(x.url.replace(/&/g,'&amp;')),x.press);for(const v of [...x.title,...x.note])assert.ok(v)}
  assert.equal((html.match(/<time datetime="/g)||[]).length,ADMISSION_NEWS.length);
});
