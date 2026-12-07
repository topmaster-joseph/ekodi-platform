import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const html=read('brand-leaflet-studio/index.html');
const js=read('brand-leaflet-studio/leaflet.js');
const css=read('brand-leaflet-studio/leaflet.css');
const build=read('scripts/build.mjs');
const shell=read('print-studio/index.html');

test('brand leaflet studio ships at /print/leaflets/ and is linked from the print home',()=>{
  assert.match(build,/cp\(`\$\{root\}brand-leaflet-studio`, `\$\{output\}print\/leaflets`/);
  assert.match(shell,/<a href="\/print\/leaflets\/"><strong>브랜드 리플릿 스튜디오<\/strong>/);
  assert.match(html,/<link rel="canonical" href="https:\/\/ekodi\.kr\/print\/leaflets\/">/);
});

test('studio is CSP-safe under the scoped /print/* policy (self only, no inline)',()=>{
  assert.match(html,/<link rel="stylesheet" href="\/print\/leaflets\/leaflet\.css">/);
  assert.match(html,/<script defer src="\/print\/leaflets\/leaflet\.js"><\/script>/);
  assert.doesNotMatch(html,/<script>(?!<\/script>)|<style|\sstyle="|\son[a-z]+="/i,'no inline script/style/handlers in markup');
  assert.doesNotMatch(html+css,/fonts\.googleapis|fonts\.gstatic|https?:\/\/(?!ekodi\.kr)/,'no third-party assets');
  // The only style="..." string is the wrapper of the isolated SVG image used for PDF rasterization.
  const styleStrings=js.split('\n').filter(l=>/style="/.test(l));
  assert.equal(styleStrings.length,1);
  assert.match(styleStrings[0],/^  const xhtml='<div xmlns="http:\/\/www\.w3\.org\/1999\/xhtml" style="'\+attr\(/);
  assert.doesNotMatch(js,/setAttribute\('style'|\.innerHTML\s*=\s*[^;]*style=/,'page DOM must not receive style attributes');
  assert.doesNotMatch(js,/window\.api|require\(|ipcRenderer/,'no Electron bridges remain');
});

test('user content is escaped and stored images are validated before reuse',()=>{
  assert.match(js,/const esc=s=>String\(s\)\.replace\(\/\[&<>"'\]\/g/);
  assert.match(js,/const safeSrc=s=>\/\^data:image\\\/\(jpeg\|png\|webp\);base64,/);
  for(const sink of ['spare[i].src','r.src','ref.src'])assert.ok(js.includes('safeSrc('+sink+')'),sink+' must pass safeSrc');
});

test('reference images live in IndexedDB; network is limited to own stylesheet and RLS-scoped admin library',()=>{
  assert.match(js,/indexedDB\.open\('ekodi-leaflet',1\)/);
  assert.match(js,/ekodi-leaflet-brand/);
  assert.doesNotMatch(js,/XMLHttpRequest|sendBeacon/);
  const fetches=[...js.matchAll(/fetch\(([^,)]+)/g)].map(m=>m[1].trim());
  assert.deepEqual(fetches.sort(),["'/print/leaflets/leaflet.css'",'SB.api+path'].sort());
  assert.match(js,/api:'https:\/\/renzehysxirjilvdxacv\.supabase\.co'/);
  assert.doesNotMatch(js,/service_role|sb_secret/);
});

test('print PDF is built in the browser: A4 landscape, 300 PPI, two print pages for orders and library',()=>{
  assert.match(js,/const PPI_SCALE=3\.125;/);
  assert.match(js,/const A4W=841\.89,A4H=595\.28/);
  assert.match(js,/\/Filter \/DCTDecode/);
  assert.match(js,/blob=await makePdf\(\[0,1\]\)[\s\S]*location\.assign\('\/print\/orders\/#leaflet-handoff'\)/);
  assert.match(js,/if\(blob\.size>20\*1024\*1024\)throw Error\('too_large'\)/);
  assert.match(js,/replace\(\/@media screen/,'fold guides stay out of the print file');
});

test('library save is open to signed-in members (RLS owner-only) and verifies the stored original',()=>{
  assert.match(js,/const memberCheck=\(\)=>sbSession\(\);/);
  assert.doesNotMatch(js,/rpc\/is_platform_admin/,'members are not gated on admin');
  assert.match(js,/product_key:'booklets',title,format_label:PRINT_FORMAT/);
  assert.match(js,/ekodi-print-designs\/'\+a\.id\+'\/'\+row\.id\+'\/original\.pdf'/);
  assert.match(js,/'x-upsert':'false'/);
  assert.match(js,/b\.size===row\.byte_size&&await sha256\(b\)===row\.sha256/);
  assert.match(js,/if\(res\.status===403\)throw Error\('quota'\)/);
  assert.match(html,/<div class="row" id="saveRow" hidden>/,'save button hidden until a session exists');
});

test('order center imports the leaflet PDF once from same-origin IndexedDB, never from the URL',()=>{
  const orders=read('print-studio/orders.js');
  assert.match(orders,/HANDOFF_DB='ekodi-print-handoff'/);
  assert.match(orders,/if\(location\.hash!==HANDOFF_HASH\)return;/);
  assert.match(orders,/blob\.type!=='application\/pdf'\|\|blob\.size<=0\|\|blob\.size>20\*1024\*1024\|\|Date\.now\(\)-Number\(rec\.at\)>7200000/);
  assert.match(orders,/if\(!session\(\)\)\{open\(spec\);promptLogin\(\)/);
  assert.match(orders,/s\.delete\(HANDOFF_KEY\)/);
  assert.match(orders,/kind:'booklets'/);
});

test('four A4 landscape spreads, print rules and mobile preview-first layout are kept',()=>{
  for(const label of ['① 겉면','② 안쪽면','③ 브랜드 가이드','④ 무드보드'])assert.ok(html.includes(label),label);
  assert.match(css,/@page\{size:A4 landscape;margin:0\}/);
  assert.match(css,/\.wrap,\.wrap\.hide\{display:block!important;width:297mm!important;height:210mm!important/);
  assert.match(css,/@media\(max-width:900px\)\{[\s\S]*#preview\{order:-1/);
});
