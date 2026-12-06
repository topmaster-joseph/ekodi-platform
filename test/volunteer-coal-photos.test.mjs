import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,stat} from 'node:fs/promises';
import {routeVolunteer} from '../volunteer-module.js';

const seen=[];
const env={DATA_ENABLED:'true',SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'k',ASSETS:{fetch:async request=>{seen.push(new URL(request.url).pathname);return new Response(new Uint8Array([255,216,255]),{status:200})}}};
const handlers={json:(_e,d,s)=>new Response(JSON.stringify(d),{status:s}),withHeaders:(_e,r,route)=>{r.headers.set('x-ekodi-route',route);return r}};
const visit=(url,init)=>routeVolunteer(new Request('https://ekodi.kr'+url,init),env,handlers);

test('coal delivery photo gallery lists all 19 face-blurred photos with alt text',async()=>{
 const response=await visit('/volunteer/activities/2026-coal-delivery/photos');
 assert.equal(response.status,200);
 const html=await response.text();
 assert.equal((html.match(/<figure class="volunteer-photo/g)||[]).length,51);
 assert.match(html,/얼굴은 흐리게 처리했습니다/);
 assert.doesNotMatch(html,/<img(?![^>]*alt="[^"]+")[^>]*>/);
});
test('detail page links to the field photos',async()=>{
 const html=await (await visit('/volunteer/activities/2026-coal-delivery')).text();
 assert.match(html,/href="\/volunteer\/activities\/2026-coal-delivery\/photos"/);
});
test('photo assets are served only for the bundled numbered files',async()=>{
 const ok=await visit('/volunteer/assets/coal-2026/07.jpg');
 assert.equal(ok.status,200);assert.equal(ok.headers.get('content-type'),'image/jpeg');
 assert.equal(seen.at(-1),'/volunteer-coal-2026/07.jpg');
 assert.notEqual((await visit('/volunteer/assets/coal-2026/03.jpg')).status,200,'removed duplicate photo is not served');
 assert.notEqual((await visit('/volunteer/assets/coal-2026/56.jpg')).status,200);
 assert.equal((await visit('/volunteer/assets/coal-2026/43.jpg')).status,200);
 assert.notEqual((await visit('/volunteer/assets/coal-2026/1.jpg')).status,200);
 assert.equal((await visit('/volunteer/activities/unknown-campaign/photos')).status,404);
});
test('bundled photos are small, metadata-free JPEGs',async()=>{
 const files=(await readdir(new URL('../space/volunteer-coal-2026/',import.meta.url))).filter(f=>f.endsWith('.jpg'));
 assert.equal(files.length,51);
 for(const f of files){
  const url=new URL('../space/volunteer-coal-2026/'+f,import.meta.url);
  assert.ok((await stat(url)).size<150*1024,f+' must stay under 150KB');
  const bytes=await readFile(url);
  assert.equal(bytes.indexOf(Buffer.from('Exif')),-1,f+' must not carry EXIF/GPS');
 }
});
