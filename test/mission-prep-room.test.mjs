import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {missionPrepRedirect,isMissionPrepPath,missionPrepRoom,MISSION_PREP_PATH} from '../mission-prep-room.js';

test('에코디선교회 모임준비실 is the single Saturday editor address',()=>{
  assert.equal(MISSION_PREP_PATH,'/ekodimission/prep/');
  for(const p of ['/ekodimission/admin/saturday','/ekodimission/admin/saturday/','/mission/admin/saturday','/ekodimission/prep','/mission/prep/']){
    const r=missionPrepRedirect(p);assert.equal(r.status,302,p);assert.equal(r.headers.get('location'),'/ekodimission/prep/');
  }
  for(const p of ['/ekodimission/admin','/ekodimission/admin/activities','/ekodimission/prep/','/ekodichurch/admin/worship'])assert.equal(missionPrepRedirect(p),null,p);
  assert.equal(isMissionPrepPath('/ekodimission/prep/'),true);
  assert.equal(isMissionPrepPath('/ekodimission/prep/x'),false);
});

test('mission prep room serves the shared console with mission title, no-store and strict headers',async()=>{
  const fake=async url=>{assert.equal(url,'https://ekodi-church.pages.dev/mypage/');return new Response('<title>에코디교회 예배준비실</title><meta name="description" content="교회"><script src="/ekodichurch/mypage/app.js?v=1" defer></script>')};
  const r=await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/?standalone'),fake);
  const html=await r.text();
  assert.equal(r.status,200);
  assert.match(html,/<title>에코디선교회 모임준비실/);
  assert.match(html,/noindex/);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.match(r.headers.get('content-security-policy'),/script-src 'self';/);
  const broken=await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/?standalone'),async()=>new Response('nope',{status:500}));
  assert.equal(broken.status,503);
  const foreign=await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/?standalone'),async()=>new Response('<script src="https://evil.example/x.js"></script>'));
  assert.equal(foreign.status,503);
});

test('both workers route the mission prep room before the SPACE mission site',()=>{
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.ok(router.indexOf('isMissionPrepPath(url.pathname)')<router.indexOf('if(host===PUBLIC_HOST&&isEkodiMissionSpacePath(url.pathname))'));
  assert.match(readFileSync(new URL('../site-worker.js',import.meta.url),'utf8'),/missionPrepRedirect\(url\.pathname\)/);
  assert.match(readFileSync(new URL('../workspace-admin-page.js',import.meta.url),'utf8'),/workspace==='ekodimission'&&section==='saturday'\)\{location\.replace\(/);
});

test('에코디선교회 찬양 입력 serves the shared praise page with private, no-referrer headers',async()=>{
  const {isMissionPraisePath,missionPraisePage,MISSION_PRAISE_PATH}=await import('../mission-prep-room.js');
  assert.equal(MISSION_PRAISE_PATH,'/ekodimission/praise/');
  assert.equal(isMissionPraisePath('/ekodimission/praise/'),true);
  assert.equal(isMissionPraisePath('/ekodimission/praise/x'),false);
  assert.equal(isMissionPraisePath('/ekodichurch/praise/'),false);
  const fake=async url=>{assert.equal(url,'https://ekodi-church.pages.dev/praise/');return new Response('<title>찬양 순서 입력 · 에코디</title><script src="/ekodichurch/praise/app.js?v=1"></script>')};
  const r=await missionPraisePage(new Request('https://ekodi.kr/ekodimission/praise/'),fake);
  assert.equal(r.status,200);
  assert.match(await r.text(),/<title>찬양 순서 입력 · 에코디선교회 토요모임<\/title>/);
  assert.equal(r.headers.get('referrer-policy'),'no-referrer');
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.match(r.headers.get('content-security-policy'),/connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co/);
  assert.equal((await missionPraisePage(new Request('https://ekodi.kr/ekodimission/praise/'),async()=>new Response('x',{status:500}))).status,503);
  assert.equal((await missionPraisePage(new Request('https://ekodi.kr/ekodimission/praise/'),async()=>new Response('<script src="https://evil.example/x.js"></script>'))).status,503);
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.ok(router.indexOf('isMissionPraisePath(url.pathname)')>0&&router.indexOf('isMissionPraisePath(url.pathname)')<router.indexOf('if(host===PUBLIC_HOST&&isEkodiMissionSpacePath(url.pathname))'));
  assert.match(readFileSync(new URL('../site-worker.js',import.meta.url),'utf8'),/isMissionPraisePath\(url\.pathname\)\) return missionPraisePage\(request\)/);
});

test('SITE-ADMIN-HUB-FLAT-002: embed=my opens only the Saturday content inside the same-origin My page frame', async () => {
  const { missionPrepRoom } = await import('../mission-prep-room.js');
  const page = '<html><head><title>x</title></head><body><header class="topbar"></header><script src="/ekodichurch/mypage/app.js"></script></body></html>';
  const framed = await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/?embed=my'), async () => new Response(page));
  assert.equal(framed.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(framed.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(await framed.text(), /#prepRoomSwitch[^{]*\{display:none!important\}/);
  const direct = await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/?standalone'), async () => new Response(page));
  assert.equal(direct.headers.get('x-frame-options'), 'DENY');
  assert.match(direct.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.doesNotMatch(await direct.text(), /data-ekodi-mission-prep-embed/);
});

test('SITE-ADMIN-UNIFY-001: the old prep address forwards to the mission site admin hub, never a separate page', async () => {
  const { missionPrepRoom, MISSION_PREP_HUB } = await import('../mission-prep-room.js');
  let fetched = false;
  const r = await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/'), async () => { fetched = true; return new Response('x'); });
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), '/ekodimission/my/?tab=site&admin=saturday');
  assert.equal(MISSION_PREP_HUB, r.headers.get('location'));
  assert.equal(fetched, false);
  const src = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');
  assert.match(src, /section==='saturday'\)\{location\.replace\(\(new URLSearchParams\(location\.search\)\.get\('embed'\)==='my'\|\|window\.top!==window\)\?'\/ekodimission\/prep\/\?embed=my':'\/ekodimission\/my\/\?tab=site&admin=saturday'\)/);
  const campus = readFileSync(new URL('../campus-actions.js', import.meta.url), 'utf8');
  for (const hub of ['/ekodichurch/my/?tab=site', '/ekodimission/my/?tab=site', '/cgma/my/?tab=site']) assert.ok(campus.includes(`hubPath: '${hub}'`), hub);
  assert.match(campus, /'사이트관리 열기'/);
});
