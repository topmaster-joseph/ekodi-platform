import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const s=readFileSync(new URL('../shell/site-member-menu.js',import.meta.url),'utf8');
test('member-menu admin buttons are hidden only while the header shows the same buttons',()=>{
 assert.match(s,/const TOOL_LABEL=\{'site-admin':\/사이트관리\/,'platform-admin':\/전체관리\/\};/);
 assert.match(s,/for\(const a of document\.querySelectorAll\('header a, header button'\)\)/);
 assert.match(s,/a\.hidden=dup;a\.style\.display=dup\?'none':'';/);
 assert.match(s,/if\(tools\.childNodes\.length\)parts\.push\(tools\);\n  dedupeTools\(tools\);/);
 assert.match(s,/new MutationObserver\(\(\)=>requestAnimationFrame\(applyToolDedupe\)\)/,'late header render re-checked');
 // The links themselves are still built, so sites without header buttons keep their way in.
 assert.ok(s.includes("tools.append(link('사이트관리'"));assert.ok(s.includes("tools.append(link('최고관리자 전용 · 전체관리'"));
});
