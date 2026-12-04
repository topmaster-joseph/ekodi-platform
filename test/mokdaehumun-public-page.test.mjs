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
