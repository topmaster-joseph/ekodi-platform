import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeMusicPreview,MUSIC_PREVIEW_CSP} from '../music-preview-route.js';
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
 assert.match(MUSIC_PREVIEW_CSP,/media-src blob:/);assert.match(MUSIC_PREVIEW_CSP,/connect-src 'none'/);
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
