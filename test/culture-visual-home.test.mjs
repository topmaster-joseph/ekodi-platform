import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeCanonicalSurface} from '../canonical-surface-router.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url));
const text=p=>read(p).toString('utf-8');
const webp=p=>{const b=read(p);assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');assert.ok(b.length<100000,p);return b};
const surfaces=['culture','art','photo','cinema','stage'];
test('all seven editorial hero assets are optimized local WebP and independent deploy copies',()=>{
  for(const id of [...surfaces,'music','publishing'])webp('culture-studio/images/'+id+'.webp');
  assert.deepEqual(webp('music-studio/hero.webp'),webp('culture-studio/images/music.webp'));
  assert.deepEqual(webp('publishing/hero.webp'),webp('culture-studio/images/publishing.webp'));
});
test('culture homes identify their own visual hero, use visible wrapped tab buttons and preserve beta boundaries',()=>{
  for(const id of surfaces){const html=text('culture-studio/'+id+'/index.html');assert.ok(html.includes('data-ekodi-culture-layout="visual-v2"'));assert.ok(html.includes('/_sites/culture/images/'+id+'.webp'));assert.ok(html.includes('AI 연출 이미지'));assert.match(html,/role="tablist"/);assert.match(html,/role="tabpanel"/);assert.ok(html.includes('noindex,nofollow,noarchive'));if(id!=='cinema')assert.match(html,/aria-controls="view"/);if(['art','photo','stage'].includes(id))assert.ok(html.includes('파일은 업로드하지 않습니다'));}
  const js=text('culture-studio/app.js');assert.match(js,/keyboardTabs/);assert.match(js,/tile.hidden/);assert.match(js,/URL.revokeObjectURL/);
});
test('music and publishing keep existing service entry points and same-origin local photo assets',()=>{
  const music=text('music-studio/index.html');assert.match(music,/data-ekodi-visual-home="v2"/);assert.match(music,/data-tab="library"/);assert.match(music,/id="audio"/);assert.match(text('music-studio/app.css'),/url\("\.\/hero\.webp"\)/);
  const pub=text('publishing/index.html');for(const id of ['work','services','consult']){assert.ok(pub.includes('aria-controls="pub-'+id+'"'));assert.ok(pub.includes('id="pub-'+id+'" role="tabpanel"'))}assert.match(pub,/id="consultationForm"/);assert.match(pub,/id="ws-progress"/);assert.match(pub,/src="\/home-tabs\.js"/);
});
test('publishing canonical router serves the new script and photo through its own prefix',async()=>{
  const seen=[];const env={PUBLISHING:{fetch:async request=>{const p=new URL(request.url).pathname;seen.push(p);if(p==='/')return new Response(text('publishing/index.html'),{headers:{'content-type':'text/html'}});if(p==='/home-tabs.js')return new Response(text('publishing/home-tabs.js'),{headers:{'content-type':'application/javascript'}});if(p==='/hero.webp')return new Response(read('publishing/hero.webp'),{headers:{'content-type':'image/webp'}});return new Response(null,{status:404})}}};
  const home=await routeCanonicalSurface(new Request('https://ekodi.kr/publishing/'),env);assert.match(await home.text(),/src="\/publishing\/home-tabs\.js"/);
  const script=await routeCanonicalSurface(new Request('https://ekodi.kr/publishing/home-tabs.js'),env);assert.equal(script.status,200);assert.match(await script.text(),/data-pub-tab/);
  const photo=await routeCanonicalSurface(new Request('https://ekodi.kr/publishing/hero.webp'),env);assert.equal(photo.status,200);assert.equal(photo.headers.get('content-type'),'image/webp');assert.equal(Buffer.from(await photo.arrayBuffer()).subarray(8,12).toString(),'WEBP');assert.deepEqual(seen,['/','/home-tabs.js','/hero.webp']);
});

test('publishing concise visual hero preserves the stable production identity marker',()=>{
  const expected=JSON.parse(text('deploy/manifests/publishing.worker.json')).worker.requests[0].expect[0];
  const html=text('publishing/index.html');assert.ok(html.includes('data-ekodi-publishing-service=\"'+expected+'\"'));assert.ok(html.includes('data-ekodi-visual-home=\"v2\"'));
});
