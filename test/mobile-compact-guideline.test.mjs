import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const read=p=>readFile(new URL(`../${p}`,import.meta.url),'utf8');

test('EKODI-MOBILE-COMPACT-001: shared CSS enforces compact mobile defaults',async()=>{
  const css=await read('shell/user-ui-shell.css');
  const start=css.indexOf('EKODI-MOBILE-COMPACT-001');
  assert.ok(start>0,'mobile compact layer present');
  const layer=css.slice(start);
  assert.match(layer,/@media\(max-width:760px\)/);
  assert.match(layer,/--ekodi-mobile-gutter:8px/);
  assert.match(layer,/:not\(\[data-ekodi-mobile-compact="off"\]\):not\(\[data-ekodi-shell-surface="admin"\]\)/);
  assert.match(layer,/line-height:1\.5!important/);
  assert.match(layer,/\[role="tablist"\][^{]*\{\s*display:flex!important;\s*flex-wrap:wrap!important/);
  assert.match(layer,/text-overflow:clip!important/);
  assert.match(layer,/\[data-ekodi-duplicate-text="hidden"\]\{display:none!important\}/);
  // must not change brand colours or fonts
  assert.doesNotMatch(layer,/font-family|background(-color)?:\s*#/);
});

test('EKODI-MOBILE-COMPACT-001: duplicate text guard ships in the shared mobile script',async()=>{
  const js=await read('shell/mobile-fixed-header.js');
  assert.match(js,/__EKODI_DUPLICATE_TEXT_GUARD_BOOTED/);
  assert.match(js,/data-ekodi-keep-duplicate/);
  assert.match(js,/ekodiMobileCompact==='off'/);
});

test('EKODI-MOBILE-COMPACT-001 is recorded as a default guideline',async()=>{
  const [doc,agents,tenant]=await Promise.all([read('docs/user-ui-module-principles.md'),read('AGENTS.md'),read('TENANT_UX_PRINCIPLES.md')]);
  for(const text of [doc,agents,tenant])assert.match(text,/EKODI-MOBILE-COMPACT-001/);
});
