import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('mobile fixed header pins via CSSOM when CSP blocks the injected style (no double top gap)',()=>{
 const s=read('shell/mobile-fixed-header.js');
 assert.match(s,/if\(getComputedStyle\(header\)\.position!=='fixed'\)\{\n    for\(const \[k,v\] of INLINE_FIXED\)header\.style\.setProperty\(k,v,'important'\);/);
 assert.match(s,/for\(const \[k\] of INLINE_FIXED\)activeHeader\.style\.removeProperty\(k\)/,'detach restores the header');
 assert.ok(s.includes("['position','fixed']"));
});
test('admin quick-action links never break inside the word',()=>{
 assert.ok(read('workspace-admin-page.js').includes('.service-row a{font-size:11px;color:#1f3c88;text-decoration:none;white-space:nowrap;flex:0 0 auto}.service-row>div{min-width:0}'));
});
