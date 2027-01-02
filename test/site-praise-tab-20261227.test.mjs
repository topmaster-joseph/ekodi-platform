// SITE-PRAISE-TAB-001 (2026-12-27 소유자 지시): 교회·선교회 사이트관리의 독립된 「찬양설정」.
import test from 'node:test';
import assert from 'node:assert/strict';
import {praiseService,withPraiseMenu,siteAdminHubMenu} from '../site-member-menu.js';
import {layoutSiteAdminHub} from '../site-admin-hub-layout.js';
import {isSitePraisePath,sitePraisePage} from '../site-praise-page.js';
import {readFileSync} from 'node:fs';
test('사이트마다 자기 모임만 본다',()=>{
  assert.equal(praiseService('ekodi-church'),'sunday');assert.equal(praiseService('ekodimission'),'saturday');assert.equal(praiseService('cgma'),'');
  assert.equal(withPraiseMenu(null,'cgma'),null);
});
test('담당자는 찬양설정만 있는 사이트관리를 받는다',()=>{
  for(const [subject,home] of [['ekodi-church','/church/'],['ekodimission','/mission/']]){
    const hub=withPraiseMenu(null,subject);
    assert.deepEqual(hub.groups.map(g=>g.items.map(i=>i.key)),[['praise']]);
    assert.equal(hub.groups[0].items[0].href,home+'praise?embed=my');assert.equal(hub.commonHref,null);assert.equal(hub.role,'');
  }
});
test('관리자의 기존 메뉴는 그대로 두고 하나만 더한다',()=>{
  const base=layoutSiteAdminHub(siteAdminHubMenu('ekodimission',{platformAdmin:true}),'ekodimission');
  const hub=withPraiseMenu(base,'ekodimission');
  // 2027-01-03 소유자 지시: 교회처럼 「모임」 묶음 안, 「모임자료」 다음.
  assert.deepEqual(hub.groups.map(g=>({...g,items:g.items.filter(i=>i.key!=='praise')})),base.groups);
  const keys=hub.groups[0].items.map(i=>i.key);assert.equal(keys.indexOf('praise'),keys.indexOf('saturday')+1);
});
test('데이터베이스가 허용한 계정에만, 마이페이지에서만 붙인다',()=>{
  const src=readFileSync(new URL('../site-chrome-runtime.js',import.meta.url),'utf8');
  assert.match(src,/if \(body\.myPage && await canEditPraise\(who, praiseService\(body\.subjectKey\)\)\)/);
  assert.match(src,/\?\.allowed === true/);
});
const PAGE='<!doctype html><html lang="ko"><head><title>x</title><link rel="stylesheet" href="/ekodichurch/praise/styles.css"></head><body><header class="top"><strong>a</strong></header><main class="wrap praise-page">본문</main><script src="/ekodichurch/praise/app.js"></script></body></html>';
const get=(path,init)=>sitePraisePage(new Request('https://ekodi.kr'+path,init),async()=>new Response(PAGE));
test('정식 주소는 두 사이트의 머리글·바닥글을 그대로 쓴다',async()=>{
  const church=await get('/church/praise'),mission=await get('/mission/praise');
  const a=await church.text(),b=await mission.text();
  assert.equal(church.status,200);assert.match(a,/class="site-header[^"]*"[\s\S]*에코디교회[\s\S]*본문[\s\S]*church-footer/);assert.doesNotMatch(a,/class="top"|EKODI MISSION/);
  assert.equal(mission.status,200);assert.match(b,/class="mission-site-header"[\s\S]*본문<\/main><footer/);assert.doesNotMatch(b,/class="top"|EKODI CHURCH/);
  assert.ok(a.indexOf('/ekodichurch/church-footer.css')<a.indexOf('/ekodichurch/praise/styles.css'));
  assert.equal(church.headers.get('x-frame-options'),'DENY');
});
test('마이페이지 안에서는 본문만, 같은 사이트 프레임에서만',async()=>{
  const r=await get('/mission/praise?embed=my'),t=await r.text();
  assert.doesNotMatch(t,/<header|<footer/);assert.equal(r.headers.get('x-frame-options'),'SAMEORIGIN');assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'self'/);
});
test('예전 주소는 새 주소로 이어지고 파일 주소는 건드리지 않는다',async()=>{
  for(const [from,to] of [['/ekodichurch/praise/','/church/praise'],['/ekodimission/praise/','/mission/praise'],['/church/praise/','/church/praise'],['/ekodichurch/praise/?embed=my','/church/praise?embed=my']]){
    const r=await get(from);assert.equal(r.status,302,from);assert.equal(r.headers.get('location'),to);
  }
  for(const p of ['/ekodichurch/praise/app.js','/church/praise/x','/cgma/praise','/church'])assert.equal(isSitePraisePath(p),false,p);
});
