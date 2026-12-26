import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('admin hub frame fit has no +8 feedback growth and resets on load',()=>{
 const s=read('shell/site-admin-hub.js');
 assert.doesNotMatch(s,/Math\.min\(h\+8,6000\)/,'old growth loop removed');
 // SITE-ADMIN-HUB-SPLIT-001: 내용 높이로 맞추고, 60번 넘게 커지기만 하면 멈춰 안쪽 스크롤을 허용한다.
 assert.match(s,/if\(h<=cur&&cur-h<=2\)return;/);
 assert.match(s,/\+\+grown>60\|\|h>MAX_HEIGHT/);
 assert.match(s,/flattenFrame\(\);startView\(\);fit\(true\);loading\(false\);/);
 assert.ok(read('space/ekodimission-my.page').includes('/shell/site-admin-hub.js?v=20261226-2'),'cache-busted');
});
test('mission header and my page read the central session like the admin hub',()=>{
 for(const p of ['space/ekodimission-shell.js','space/ekodimission-my.js']){
  const s=read(p);assert.ok(s.includes('/^sb-renzehysxirjilvdxacv-auth-token(?:\\.\\d+)?$/'),p+' uses the shared key pattern');
  assert.ok(s.includes('raw?.currentSession||raw?.session||raw'),p+' accepts nested session shapes');
 }
 const shell=read('space/ekodimission-shell.js');
 assert.match(shell,/for\(const k of Object\.keys\(store\)\)if\(\/\^sb-renzehysxirjilvdxacv-auth-token/,'logout clears every central session key');
});
