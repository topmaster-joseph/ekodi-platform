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
  const r=await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/'),fake);
  const html=await r.text();
  assert.equal(r.status,200);
  assert.match(html,/<title>에코디선교회 모임준비실/);
  assert.match(html,/noindex/);
  assert.equal(r.headers.get('cache-control'),'no-store');
  assert.match(r.headers.get('content-security-policy'),/script-src 'self';/);
  const broken=await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/'),async()=>new Response('nope',{status:500}));
  assert.equal(broken.status,503);
  const foreign=await missionPrepRoom(new Request('https://ekodi.kr/ekodimission/prep/'),async()=>new Response('<script src="https://evil.example/x.js"></script>'));
  assert.equal(foreign.status,503);
});

test('both workers route the mission prep room before the SPACE mission site',()=>{
  const router=readFileSync(new URL('../platform-router-entry-worker.js',import.meta.url),'utf8');
  assert.ok(router.indexOf('isMissionPrepPath(url.pathname)')<router.indexOf('if(host===PUBLIC_HOST&&isEkodiMissionSpacePath(url.pathname))'));
  assert.match(readFileSync(new URL('../site-worker.js',import.meta.url),'utf8'),/missionPrepRedirect\(url\.pathname\)/);
  assert.match(readFileSync(new URL('../workspace-admin-page.js',import.meta.url),'utf8'),/workspace==='ekodimission'&&section==='saturday'\)\{location\.replace\('\/ekodimission\/prep\/'\)/);
});
