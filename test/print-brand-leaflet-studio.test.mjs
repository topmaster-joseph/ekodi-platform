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
  assert.doesNotMatch(js,/style="|style=\\"|\.innerHTML\s*=\s*[^;]*style=/,'generated markup must not carry style attributes');
  assert.doesNotMatch(js,/window\.api|require\(|ipcRenderer/,'no Electron bridges remain');
});

test('user content is escaped and stored images are validated before reuse',()=>{
  assert.match(js,/const esc=s=>String\(s\)\.replace\(\/\[&<>"'\]\/g/);
  assert.match(js,/const safeSrc=s=>\/\^data:image\\\/\(jpeg\|png\|webp\);base64,/);
  for(const sink of ['spare[i].src','r.src','ref.src'])assert.ok(js.includes('safeSrc('+sink+')'),sink+' must pass safeSrc');
});

test('reference images live in IndexedDB, form values stay browser-local and nothing is uploaded',()=>{
  assert.match(js,/indexedDB\.open\('ekodi-leaflet',1\)/);
  assert.match(js,/ekodi-leaflet-brand/);
  assert.doesNotMatch(js,/fetch\(|XMLHttpRequest|sendBeacon/);
});

test('four A4 landscape spreads, print rules and mobile preview-first layout are kept',()=>{
  for(const label of ['① 겉면','② 안쪽면','③ 브랜드 가이드','④ 무드보드'])assert.ok(html.includes(label),label);
  assert.match(css,/@page\{size:A4 landscape;margin:0\}/);
  assert.match(css,/\.wrap,\.wrap\.hide\{display:block!important;width:297mm!important;height:210mm!important/);
  assert.match(css,/@media\(max-width:900px\)\{[\s\S]*#preview\{order:-1/);
});
