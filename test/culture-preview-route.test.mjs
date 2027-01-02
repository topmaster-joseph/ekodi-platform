import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {routeCulturePreview,CULTURE_PREVIEW_CSP,CINEMA_CSP} from '../culture-preview-route.js';
const ids=['culture','art','photo','cinema','reading','stage'];
const fixture=(rows=[],sites=[])=>({DB:{prepare:sql=>({all:async()=>({results:sql.includes('customer_tenants')?rows:sites})})},ASSETS:{fetch:async request=>new Response(new URL(request.url).pathname)}});
test('exact routes only, independent collision gates and no mutation',async()=>{
 for(const id of ids){for(const suffix of ['', '/','/index.html']){const r=await routeCulturePreview(new Request('https://ekodi.kr/'+id+suffix),fixture());assert.equal(r.status,200);assert.equal(r.headers.get('x-ekodi-route'),'culture-local-preview');assert.equal(r.headers.get('content-security-policy'),id==='culture'?CULTURE_PREVIEW_CSP:CINEMA_CSP);assert.equal(await r.text(),'/_sites/culture/'+id+'/')}
 assert.equal(await routeCulturePreview(new Request('https://ekodi.kr/'+id+'/'),fixture([{slug:id}])),null);
 assert.equal(await routeCulturePreview(new Request('https://ekodi.kr/'+id+'/'),fixture([],[{domain:'https://ekodi.kr/'+id,site_id:'other'}])),null)}
 for(const path of ['/music/','/publishing/','/art/admin','/culture-other/'])assert.equal(await routeCulturePreview(new Request('https://ekodi.kr'+path),fixture()),null);
 assert.equal(await routeCulturePreview(new Request('https://ekodi.kr/culture/',{method:'POST'}),fixture()),null);
 assert.equal(await routeCulturePreview(new Request('https://ekodi.kr/culture/'),{}),null);
 const head=await routeCulturePreview(new Request('https://ekodi.kr/cinema/',{method:'HEAD'}),fixture());assert.equal(await head.text(),'');
});
test('local-only content, external same-origin assets, existing service links',()=>{
 for(const id of ids){const html=readFileSync(new URL('../culture-studio/'+id+'/index.html',import.meta.url),'utf8');assert.ok(html.includes('data-ekodi-culture-preview="'+id+'"'));assert.match(html,/src="\/_sites\/culture\/app.js"/);assert.doesNotMatch(html,/<script>|\sautoplay[\s=>]/i);assert.match(html,/href="\/music\/"/);assert.match(html,/href="\/publishing\/"/)}
 const js=readFileSync(new URL('../culture-studio/app.js',import.meta.url),'utf8');assert.match(js,/URL\.createObjectURL/);assert.match(js,/sessionStorage/);assert.doesNotMatch(js,/\bfetch\s*\(|\bXMLHttpRequest\b|\binnerHTML\s*=/);assert.match(CULTURE_PREVIEW_CSP,/connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co;/)
});
