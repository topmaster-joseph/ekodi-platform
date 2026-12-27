import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import spaceWorker from '../space-worker.js';
const root=new URL('../space/',import.meta.url);
const read=name=>readFile(new URL(name,root),'utf8');
const env={ASSETS:{fetch:async request=>{try{return new Response(await readFile(new URL('.'+new URL(request.url).pathname,root)),{status:200,headers:{'content-type':'text/html; charset=utf-8'}})}catch{return new Response('Not Found',{status:404})}}}};

test('mission history is a first-class public route and slash variants agree',async()=>{
 const path='/mission/history';
 const a=await spaceWorker.fetch(new Request('https://ekodi.kr'+path),env);
 const b=await spaceWorker.fetch(new Request('https://ekodi.kr'+path+'/'),env);
 assert.equal(a.status,200);assert.equal(b.status,200);
 assert.equal(a.headers.get('x-ekodi-independent-site'),'true');
 assert.equal(a.headers.get('x-ekodi-publication-status'),'published');
 assert.equal(a.headers.get('x-robots-tag'),'index, follow');
 const html=await a.text();
 assert.equal(html,await b.text());
 assert.match(html,/href="https:\/\/ekodi.kr\/mission\/history"/);
 assert.doesNotMatch(html,/href="https:\/\/ekodi.kr\/ekodimission\/history"/);
  assert.match(html,/data-mission-nav/);
 assert.match(html,/id="history-2018"/);
 assert.match(html,/id="history-2026"/);
 assert.match(html,/<time class="history-day" datetime="2026-08-21">08\.21–23<\/time><span>제주 여름캠프<\/span>/);
 assert.doesNotMatch(html,/선교회 연혁|MISSION HISTORY/);
 assert.doesNotMatch(html,/student\.phone|account_password|생년월일|주민등록번호/);
});

test('history timeline is ordered most recent to oldest with unique anchors and no fabricated foundation date',async()=>{
 const page=await read('ekodimission-history.page');
 const years=[...page.matchAll(/<li class="mission-history-entry history-year" id="history-(\d{4})">/g)].map(m=>Number(m[1]));
 assert.deepEqual(years,[2026,2025,2024,2023,2022,2021,2018]);
 assert.equal(new Set(years).size,years.length);
 assert.match(page,/<time datetime="2018">2018<\/time>/);
 assert.doesNotMatch(page,/datetime="2018-(?:03|08)-13"/);
 assert.ok(page.includes('제주 여름캠프'));
 assert.doesNotMatch(page,/← 에코디선교회/);
 assert.match(page,/id="history-2024">.*?<ul class="history-items"><li[^>]* class="history-recurring"><time class="history-day" datetime="2024-01">1월 ~ 현재<\/time><span>토요모임/);
 for(const block of page.matchAll(/<ul class="history-items">(.*?)<\/ul>/g)){
   const dates=[...block[1].matchAll(/class="history-day" datetime="([^"]+)"/g)].map(m=>m[1]);
   assert.deepEqual(dates,[...dates].sort().reverse(),'월·일 내림차순');
 }
 assert.ok(page.includes('서울 공동체 여행'));
});

test('shared header and homepage now present history as distinct from activities and news',async()=>{
 const [shell,home,activities,stories,worker]=await Promise.all([
   read('ekodimission-shell.js'),read('ekodimission.page'),
   read('ekodimission-activities.page'),read('ekodimission-stories.page'),
   readFile(new URL('../space-worker.js',import.meta.url),'utf8')
 ]);
 const expectedHeader=[
   "href:'/ekodimission/history',label:'연혁'",
   "href:'/ekodimission#notices',label:'공지'",
   "href:'/ekodimission/devotion',label:'묵상'",
   "href:'/ekodimission#schedule',label:'일정'",
   "href:'/ekodimission/live',label:'방송'",
   "href:'/ekodimission/activities',label:'활동'"
 ];
 let previous=-1;
 for(const item of expectedHeader){const index=shell.indexOf(item);assert.ok(index>previous,item);previous=index;}
 assert.match(shell,/location.replace\('\/ekodimission\/history'\+location.hash\)/);
 assert.ok(home.includes('href="/ekodimission/history"'),'Landing directs to the independent history page');
 assert.ok(home.includes('이번 주 토요모임'));
 assert.ok(!home.includes('href="/ekodimission/history#history-2018"'),'No history timeline on home');
 assert.ok(!activities.includes('href="/ekodimission/history'),'연혁은 머리글 메뉴 하나로만 연결한다(2026-12-27 중복 제거)');
 assert.ok(!stories.includes('href="/ekodimission/history"'),'연혁은 머리글 메뉴 하나로만 연결한다(2026-12-27 중복 제거)');
 assert.doesNotMatch(stories,/id="history-2018"|id="history-2025"|MISSION HISTORY · 2018–2026/);
 assert.ok(worker.includes("['/ekodimission/history','/ekodimission-history.page']"));
});
