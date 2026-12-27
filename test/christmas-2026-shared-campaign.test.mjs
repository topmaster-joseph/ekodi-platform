import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {renderChristmasCampaign,projectChristmasHomepage as projectNow,christmasMessageBoard,CHRISTMAS_HOMEPAGE_ENDS_AT} from '../christmas-2026-campaign.js';const projectChristmasHomepage=(response,request,site,now=CHRISTMAS_HOMEPAGE_ENDS_AT-1)=>projectNow(response,request,site,now);import {renderMissionChristmas2026} from '../mission-christmas-2026-page.js';
const catalog={guest_registration_ready:true,activities:[{activity_key:'261225-christmas-worship',title:'2026년 에코디 성탄기념예배',starts_at:'2099-12-25T02:00:00Z',registration_open:true}]};
test('both direct campaign surfaces share the hero image (no summary cards on the detail page) and retain native identities and return paths',()=>{for(const site of ['mission','church'])for(const lang of ['ko','en']){const html=renderMissionChristmas2026(catalog,{site,lang});assert.ok(html.includes('data-christmas-site="'+site+'"'));assert.match(html,/christmas-2026-hero\.jpg/);assert.doesNotMatch(html,/christmas-campaign-card/);assert.ok(html.includes('href="/'+site+'"'));assert.ok(html.includes('return_to=https%3A%2F%2Fekodi.kr%2F'+site+'%2Fchristmas%2F2026'));assert.match(html,/data-christmas-messages/);assert.match(html,/data-christmas-guest="event"/);assert.equal((html.match(/christmas-2026-messages\.js/g)||[]).length,1)}});
test('two root homepages share campaign and greetings without replacing native content, assets or header/footer',async()=>{for(const site of ['church']){const root='https://ekodi.kr/'+site+'?lang=en';const html='<html><head><title>Native</title></head><body><header>Owner header</header><main class="native"><section>Owner content</section></main><footer>Owner footer</footer></body></html>';const r=await projectChristmasHomepage(new Response(html,{headers:{'content-type':'text/html','etag':'old'}}),new Request(root),site);const result=await r.text();assert.match(result,/Owner header/);assert.match(result,/Owner footer/);assert.match(result,/Owner content/);assert.match(result,/Christmas Greetings &amp; Encouragement/);assert.ok(result.includes('/'+site+'/christmas/2026?lang=en#outreach'));assert.ok(result.indexOf('Owner content')<result.indexOf('data-christmas-messages'));assert.doesNotMatch(result,/data-message-admin/);assert.equal(r.headers.get('etag'),null);assert.equal(r.headers.get('x-ekodi-christmas-campaign'),'2026-shared');const untouched=await projectChristmasHomepage(new Response(html,{headers:{'content-type':'text/html'}}),new Request(root.replace('?lang=en','/admin')),site);assert.equal(await untouched.text(),html)}});
test('real hero JPEG and common same-origin asset routes',()=>{const jpg=readFileSync(new URL('../space/christmas-2026-hero.jpg',import.meta.url));assert.equal(jpg[0],255);assert.equal(jpg[1],216);assert.ok(jpg.length<200000);const worker=readFileSync(new URL('../space-worker.js',import.meta.url),'utf8');assert.match(worker,/url.pathname==='\/church\/christmas\/2026'/);for(const name of ['christmas-2026-hero.jpg','christmas-2026-campaign.css','christmas-2026-messages.js'])assert.ok(worker.includes("['/ekodimission/assets/"+name+"','/"+name+"']"));});

test('mission homepage keeps its native main image and shows only a Christmas entry link',async()=>{for(const lang of ['','?lang=en']){const html='<html><head><title>Native</title></head><body><header>Owner header</header><main class="native"><section class="hero"><img src="/mission/assets/mission-table-hero.svg">Owner content</section></main><footer>Owner footer</footer></body></html>';const r=await projectChristmasHomepage(new Response(html,{headers:{'content-type':'text/html','etag':'old'}}),new Request('https://ekodi.kr/mission'+lang),'mission');const out=await r.text();assert.match(out,/Owner header/);assert.match(out,/Owner footer/);assert.match(out,/mission-table-hero\.svg/);assert.doesNotMatch(out,/data-christmas-campaign/);assert.doesNotMatch(out,/christmas-2026-hero\.jpg/);assert.doesNotMatch(out,/data-christmas-messages/);assert.match(out,/data-christmas-link/);assert.ok(out.includes('href="/mission/christmas/2026'+(lang?'?lang=en':'')+'"'));assert.equal(r.headers.get('x-ekodi-christmas-campaign'),'2026-link');const detail=await projectChristmasHomepage(new Response(html,{headers:{'content-type':'text/html'}}),new Request('https://ekodi.kr/mission/christmas/2026'),'mission');assert.equal(await detail.text(),html)}});

test('registration panel keeps forms in a main column and account status in a side column',async()=>{
  const {readFile}=await import('node:fs/promises');
  const src=await readFile(new URL('../mission-christmas-2026-page.js',import.meta.url),'utf8');
  // CHRISTMAS-APPLY-TABS-001 (2026-12-20): 회원/비회원 신청 탭 — 누른 쪽 양식만 보인다(같은 일정 선택이 두 번 보이지 않음).
  assert.match(src,/<div class="christmas-apply-main christmas-apply-simple">'\+applyBody\+'<\/div><\/section>/);
  assert.match(src,/data-apply-mode="member">'\+\(english\?'Register as a member':'회원으로 신청하기'\)/);
  assert.match(src,/data-apply-mode="guest">'\+\(english\?'Register as a guest':'비회원으로 신청하기'\)/);
  assert.match(src,/data-apply-pane="member" hidden>'\+memberPane/);
  assert.match(src,/data-apply-pane="guest" hidden>/);
  const css=await readFile(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
  assert.match(css,/\.christmas-apply-switch\{display:grid;grid-template-columns:1fr 1fr/);
});

test('Christmas detail page has a 관련사진 tab with the seven preparation photos served as mission assets',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {renderMissionChristmas2026}=await import('../mission-christmas-2026-page.js');
  const {PREP_PHOTOS}=await import('../christmas-2026-prep-photos.js');
  const act=[{activity_key:'261225-christmas-worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}];
  const r=renderMissionChristmas2026({activities:act});const html=typeof r==='string'?r:await r.text();
  assert.doesNotMatch(html,/data-christmas-tab="apply"/);
  assert.ok(html.indexOf('id="photos" data-christmas-panel')<html.indexOf('id="apply" data-christmas-panel'));
  assert.equal(PREP_PHOTOS.length,35);
  const worker=await readFile(new URL('../space-worker.js',import.meta.url),'utf8');
  for(const [file] of PREP_PHOTOS){
    assert.ok(html.includes('src="/mission/assets/'+file+'"'));
    assert.ok(worker.includes("['/ekodimission/assets/"+file+"','/"+file+"']"));
    const jpg=await readFile(new URL('../space/'+file,import.meta.url));assert.equal(jpg[0],0xff);assert.ok(jpg.length<300*1024);
  }
});

test('Christmas tabs include the message board as a panel and stay sticky; contact-less accounts fall back to the guest form',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {renderMissionChristmas2026}=await import('../mission-christmas-2026-page.js');
  const act=[{activity_key:'261225-christmas-worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}];
  const r=renderMissionChristmas2026({activities:act});const html=typeof r==='string'?r:await r.text();
  assert.ok(html.indexOf('data-christmas-tab="photos"')<html.indexOf('data-christmas-tab="messages"'));
  assert.doesNotMatch(html,/data-christmas-tab="apply"/);assert.match(html,/data-christmas-tab="messages">성탄축하 및 격려 메시지 남기기</);
  assert.match(html,/<section class="christmas-messages-panel" id="messages" data-christmas-panel[^>]*><section class="christmas-message-board"/);
  const css=await readFile(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
  assert.match(css,/\.christmas-page \.christmas-tabs\{position:sticky;top:var\(--christmas-tabs-top,0px\)/);
  const js=await readFile(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
  assert.match(js,/--christmas-tabs-top/);
  assert.match(js,/d\.error==='CONTACT_REQUIRED'\)\{document\.dispatchEvent\(new CustomEvent\('ekodi:christmas-contact-fallback',\{detail:\{kind:'cooperation'/);
  assert.match(js,/guests\.forEach\(f=>f\.hidden=signed&&f\.dataset\.christmasFallback!=='1'\)/);
  assert.match(js,/if\(token\(\)&&f\.dataset\.christmasFallback!=='1'\)\{sync\(\);return\}/);
});

test('worship and celebration-meal order sheets render in the worship tab with print and live controls',async()=>{
  const {readFile}=await import('node:fs/promises');
  const {renderMissionChristmas2026}=await import('../mission-christmas-2026-page.js');
  const act=[{activity_key:'261225-christmas-worship',starts_at:'2099-12-25T02:00:00Z',registration_open:true}];
  const r=renderMissionChristmas2026({activities:act});const html=typeof r==='string'?r:await r.text();
  const guide=html.slice(html.indexOf('id="event-guide"'),html.indexOf('id="outreach"'));
  for(const id of ['order-worship','order-meal']){
    assert.match(guide,new RegExp('id="'+id+'" data-christmas-order'));
    assert.match(guide,new RegExp('data-christmas-print="'+id+'"'));
  }
  assert.doesNotMatch(html,/거리홍보활동 순서/);
  // 2026-12-23: one broadcast button per sheet, opening the whole viewer in one window.
  assert.equal(guide.split('data-christmas-live-open="/live/church/?mode=viewer&amp;embed=church-online&amp;view=full"').length,3);
  assert.doesNotMatch(guide,/새 창에서 방송 보기/);
  const css=await readFile(new URL('../space/christmas-2026-campaign.css',import.meta.url),'utf8');
  assert.match(css,/html\[data-christmas-print="order-worship"\] body \*:not\(:has\(#order-worship\)\)/);
  const js=await readFile(new URL('../space/ekodimission-christmas-2026.js',import.meta.url),'utf8');
  assert.match(js,/christmas-live-dialog/);assert.match(js,/showModal\(\)/);
});

test('photos tab uses step buttons with one short line per step and no repeated captions',async()=>{
  const {renderPrepPhotos,PREP_STEPS,PREP_PHOTOS}=await import('../christmas-2026-prep-photos.js');
  const html=renderPrepPhotos();
  assert.equal((html.match(/role="tab"/g)||[]).length,PREP_STEPS.length);
  assert.equal((html.match(/role="tabpanel"/g)||[]).length,PREP_STEPS.length);
  assert.equal(new Set(PREP_STEPS.map(s=>s[3])).size,PREP_STEPS.length);
  const used=PREP_STEPS.flatMap(s=>s[5]);assert.deepEqual([...used].sort((a,b)=>a-b),PREP_PHOTOS.map((_,i)=>i));
  assert.match(html,/christmas-2026-prep-08\.jpg/);assert.match(html,/christmas-2026-prep-19\.jpg/);assert.match(html,/christmas-2026-prep-21\.jpg/);assert.match(html,/가게 비치/);assert.match(html,/id="photo-step-flowers"/);assert.match(html,/id="photo-step-celebration"/);assert.match(html,/id="photo-step-meal"/);assert.match(html,/<video controls playsinline preload="none"[^>]*data-photo-video><source src="\/mission\/assets\/christmas-2026-prep-meeting\.mp4"/);assert.match(html,/12일 모임/);assert.doesNotMatch(html,/성탄행사를 준비하는 사람들 —/);
});

test('행사 날짜가 지나면 두 첫 화면에서 성탄 안내가 저절로 내려간다',async()=>{
  const html='<html><head><title>Native</title></head><body><main>Owner content</main></body></html>';
  assert.equal(new Date(CHRISTMAS_HOMEPAGE_ENDS_AT).toISOString(),'2026-12-25T15:00:00.000Z');
  for(const site of ['mission','church']){
    const at=async now=>(await projectNow(new Response(html,{headers:{'content-type':'text/html'}}),new Request('https://ekodi.kr/'+site),site,now)).text();
    assert.notEqual(await at(CHRISTMAS_HOMEPAGE_ENDS_AT-1),html,site);
    assert.equal(await at(CHRISTMAS_HOMEPAGE_ENDS_AT),html,site);
  }
});
