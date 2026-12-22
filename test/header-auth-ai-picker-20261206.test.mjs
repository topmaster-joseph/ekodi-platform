import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('individual-site link pruning keeps the signed-in name link',async()=>{
 const s=await read('shell/user-ui-header.js');
 assert.match(s,/isGlobalPlatformHeaderLink\(anchor\)&&!anchor\.closest\('\[data-ekodi-unified-auth\],\[data-ekodi-keep-links\]'\)/);
});
test('header auth actions are vertically centred with site menu',async()=>{
 const css=await read('shell/user-ui-shell.css');
 assert.match(css,/:has\(> \[data-ekodi-unified-auth\]\)\{align-items:center\}/);
});
test('AI picker honours the auto choice and lists connectable AIs',async()=>{
 const s=await read('shell/personal-ai-switch.js');
 assert.match(s,/pref\.mode!=='auto'&&pref\.mode!=='ekodi-first'\?list\[0\]\.id:'auto'/);
 assert.match(s,/'에코디 자동'/);
 assert.match(s,/l==='에코디 자동'\?T\('AI 자동','AI auto'\)/);
 assert.match(s,/연결해서 쓸 수 있는 AI/);
 assert.match(s,/chatgpt&&!chatgpt\.connected&&chatgpt\.signInAvailable/);
});
test('logout link ignores the shared role=button minimum height so header text lines up',async()=>{
 const css=await read('shell/user-ui-shell.css');
 assert.match(css,/\.ekodi-unified-auth \.ekodi-unified-auth__link\{display:inline-flex;align-items:center;min-height:0;padding-block:0\}/);
});
test('volunteer footer is centred with visit statistics separated',async()=>{
 const css=await read('space/volunteer.css');
 assert.match(css,/\.site-bottom\{flex-direction:column;justify-content:center;align-items:center;text-align:center/);
 assert.match(css,/\.site-bottom \[data-ekodi-footer-traffic\]\{[^}]*border-top:1px dashed/);
});
