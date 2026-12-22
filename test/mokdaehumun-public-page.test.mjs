import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderMokdaeHumunPublicPage, MOKDAEHUMUN_MEETING } from '../mokdaehumun-public-page.js';
const url='https://ekodi.kr/mokdaehumun';
test('cooperative root includes source-grounded schedule and announcement, no private operator projection',async()=>{
  const response=renderMokdaeHumunPublicPage(new Request(url));
  assert.equal(response.status,200);
  assert.match(response.headers.get('x-robots-tag'),/noindex/);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const html=await response.text();
  for(const marker of ['청계목대후문자율상권활성화협의회 총회','2026년 12월 4일(금) 오후 3시','승달산길 17-4','양경근','2026년 11월 23일','상권관리 협의회의원','1차년도','2차년도','/mokdaehumun/live/','/_ekodi/space/organization.css','#notice','#schedule','#about'])assert.ok(html.includes(marker),marker);
  assert.equal(MOKDAEHUMUN_MEETING.endsAt,null);
  assert.ok(!html.includes('오후 4시'));
  assert.ok(!html.includes('내 운영공간'));
  assert.ok(!html.includes('<style'));
});
test('homepage is read-only and supports HEAD',async()=>{
  const head=renderMokdaeHumunPublicPage(new Request(url,{method:'HEAD'}));
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  const post=renderMokdaeHumunPublicPage(new Request(url,{method:'POST'}));
  assert.equal(post.status,405);assert.equal(post.headers.get('allow'),'GET, HEAD');
});
test('existing space tenant only routes root; deployment has explicit production proof',()=>{
  const src=readFileSync(new URL('../space-worker.js',import.meta.url),'utf8');
  assert.ok(src.includes("if(requested==='mokdaehumun'&&!workspaceRoute?.service)"));
  assert.ok(src.includes("renderMokdaeHumunPublicPage(request),'space-organization'"));
  const manifest=JSON.parse(readFileSync(new URL('../deploy/manifests/space.worker.json',import.meta.url),'utf8'));
  const probe=manifest.worker.requests.find(x=>x.url===url);
  assert.deepEqual(probe.statuses,[200]);assert.ok(probe.headerExpect.includes('x-robots-tag: noindex, nofollow, noarchive'));
});
test('events and budgets are registered from the 2026-12 cooperative documents',async()=>{
  const { MOKDAEHUMUN_EVENTS, MOKDAEHUMUN_BUDGETS }=await import('../mokdaehumun-public-page.js');
  const html=await renderMokdaeHumunPublicPage(new Request(url)).text();
  for(const marker of ['#budget','주민 전체 설명회','2026년 12월 23일','상인 설문조사','주민 설문조사','2차년도(2027) 사업예산','750,000','612,000','4,000,000원','확인필요','40.8%','id="budget-community"','id="budget-year2"'])assert.ok(html.includes(marker),marker);
  assert.ok(!html.includes('5,770,746'),'per-person salary must not be published');
  assert.ok(!html.includes('오후 4시'));
  assert.equal(MOKDAEHUMUN_BUDGETS.community.lines.reduce((s,[,v])=>s+v,0),MOKDAEHUMUN_BUDGETS.community.total);
  assert.equal(MOKDAEHUMUN_BUDGETS.fiveYear.rows.reduce((s,[,v])=>s+v,0),MOKDAEHUMUN_BUDGETS.fiveYear.total);
  const y2=MOKDAEHUMUN_BUDGETS.year2.groups.flatMap(([,items])=>items).reduce((s,[,v])=>s+v,0);
  assert.equal(y2,MOKDAEHUMUN_BUDGETS.year2.total);
  const dates=MOKDAEHUMUN_EVENTS.map(e=>e.date);assert.deepEqual([...dates].sort(),dates);
  for(const e of MOKDAEHUMUN_EVENTS)assert.ok(html.includes('href="#budget-'+e.budgetRef+'"'));
});

test('separate grant and proposed budget, keep unverified decisions pending',async()=>{
  const html=await renderMokdaeHumunPublicPage(new Request(url)).text();
  for(const id of ['projects','minutes']){
    assert.ok(html.includes('href="#'+id+'"'));
    assert.equal(html.split('id="'+id+'"').length,2);
  }
  for(const phrase of ['청계막걸리 되살림 프로젝트','지원금 500만원 · 자부담 50만원','의결 결과 미확인','2027년 3월','실행계획상 종료월은 1월','회의록 확인 대기','2027년 계획안'])assert.ok(html.includes(phrase));
  assert.doesNotMatch(html,/010-\d{4}|예금주|원안가결|집행액 0원/);
});
