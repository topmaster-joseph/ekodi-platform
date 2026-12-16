import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeMusicPreview,MUSIC_PREVIEW_CSP} from '../music-preview-route.js';
import {publicMusicCatalog} from '../music-catalog.js';
const fixture=(rows=[])=>({DB:{prepare:sql=>({all:async()=>({results:sql.includes('customer_tenants')?rows:[]})})},ASSETS:{fetch:async request=>{assert.equal(new URL(request.url).pathname,'/_sites/music/');return new Response('EKODI MUSIC')}}});
test('music preview only serves exact GET and HEAD paths, never an occupied or unknown locator',async()=>{
  for(const path of ['/music','/music/','/music/index.html']){
    const r=await routeMusicPreview(new Request('https://ekodi.kr'+path),fixture());
    assert.equal(r.status,200);assert.equal(r.headers.get('x-ekodi-route'),'music-local-preview');
    assert.equal(r.headers.get('content-security-policy'),MUSIC_PREVIEW_CSP);
  }
  const head=await routeMusicPreview(new Request('https://ekodi.kr/music/',{method:'HEAD'}),fixture());assert.equal(await head.text(),'');
  for(const path of ['/music/admin','/music/other','/musical/'])assert.equal(await routeMusicPreview(new Request('https://ekodi.kr'+path),fixture()),null);
  assert.equal(await routeMusicPreview(new Request('https://ekodi.kr/music/',{method:'POST'}),fixture()),null);
  assert.equal(await routeMusicPreview(new Request('https://ekodi.kr/music/'),fixture([{slug:'music',domain:'https://ekodi.kr/music'}])),null);
  assert.equal(await routeMusicPreview(new Request('https://ekodi.kr/music/'),{}),null);
});
test('local audio beta uses external same-origin scripts, explicit user input and no upload',()=>{
 const html=readFileSync(new URL('../music-studio/index.html',import.meta.url),'utf8');
 const js=readFileSync(new URL('../music-studio/app.js',import.meta.url),'utf8');
 assert.match(html,/data-ekodi-music-preview="v1"/);assert.match(html,/src="\/_sites\/music\/app.js"/);
 assert.doesNotMatch(html,/<script>|\sautoplay[\s=>]/i);
 assert.match(js,/URL\.createObjectURL\(f\)/);assert.match(js,/audio\.play\(\)/);
 assert.doesNotMatch(js,/\bfetch\s*\(|\bXMLHttpRequest\b|\binnerHTML\s*=/);
 assert.match(MUSIC_PREVIEW_CSP,/media-src blob:/);assert.match(MUSIC_PREVIEW_CSP,/connect-src 'self'/);
});

test('music layout v2 leaves one shared footer and reserves space for the fixed player',()=>{
 const html=readFileSync(new URL('../music-studio/index.html',import.meta.url),'utf8');
 const css=readFileSync(new URL('../music-studio/app.css',import.meta.url),'utf8');
 const js=readFileSync(new URL('../music-studio/app.js',import.meta.url),'utf8');
 assert.match(html,/data-ekodi-music-layout="v2"/);
 assert.doesNotMatch(html,/<footer\b/i);
 assert.match(html,/<aside class="music-note"/);
 assert.match(html,/href="\/my\/"/);
 assert.match(css,/body\{padding-bottom:var\(--music-player-inset/);
 assert.match(js,/ResizeObserver\(reserveMusicPlayerSpace\)/);
 assert.match(js,/musicPlayer\.getBoundingClientRect\(\)\.height/);
});

test('public catalog is fail-closed, projects only public metadata, has no playback source',()=>{
 const now=Date.parse('2026-12-17T00:00:00Z');
 const approved={id:'fixture-only',title:'Fixture title',artist:'Fixture artist',category:'기도와 묵상',licenseLabel:'Fixture rights label',rights:{status:'approved',revoked:false,composition:true,recording:true,lyrics:true,publicStreaming:true,reviewRef:'fixture-review',approvedAt:'2026-12-16T00:00:00Z',expiresAt:'2027-01-01T00:00:00Z'},privateNote:'never public',audioUrl:'https://example.invalid/file'};
 assert.deepEqual(publicMusicCatalog([approved],now),{ok:true,schemaVersion:1,playbackEnabled:false,tracks:[{id:approved.id,title:approved.title,artist:approved.artist,category:approved.category,licenseLabel:approved.licenseLabel}]});
 for(const patch of [{status:'pending'},{revoked:true},{composition:false},{recording:false},{lyrics:false},{publicStreaming:false},{reviewRef:''},{approvedAt:'2027-01-01T00:00:00Z'},{expiresAt:'2026-12-17T00:00:00Z'},{expiresAt:'2027-02-30T00:00:00Z'}])assert.deepEqual(publicMusicCatalog([{...approved,rights:{...approved.rights,...patch}}],now).tracks,[]);
 assert.deepEqual(publicMusicCatalog([approved,approved],now).tracks.length,1);
});
test('central public catalog route is GET/HEAD only and preserves tenant collision checks',async()=>{
 const endpoint='https://ekodi.kr/music/api/catalog';
 const r=await routeMusicPreview(new Request(endpoint),fixture());assert.equal(r.status,200);assert.equal(r.headers.get('x-ekodi-route'),'music-public-catalog');assert.equal(r.headers.get('cache-control'),'no-store');assert.deepEqual(await r.json(),publicMusicCatalog());
 const head=await routeMusicPreview(new Request(endpoint,{method:'HEAD'}),fixture());assert.equal(await head.text(),'');
 assert.equal(await routeMusicPreview(new Request(endpoint,{method:'POST'}),fixture()),null);
 assert.equal(await routeMusicPreview(new Request(endpoint),fixture([{slug:'music',domain:'https://ekodi.kr/music'}])),null);
 assert.equal(await routeMusicPreview(new Request(endpoint),{}),null);
});
test('catalog client reads the same-origin public API, without sending local files or enabling media delivery',()=>{
 const js=readFileSync(new URL('../music-studio/catalog.js',import.meta.url),'utf8');
 const html=readFileSync(new URL('../music-studio/index.html',import.meta.url),'utf8');
 assert.match(html,/data-ekodi-music-catalog="v1"/);
 assert.match(js,/fetch\('\/music\/api\/catalog',\{method:'GET',credentials:'omit'/);
 assert.doesNotMatch(js,/FormData|XMLHttpRequest|innerHTML\s*=|\.src\s*=/);
});
