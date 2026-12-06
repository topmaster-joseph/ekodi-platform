import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
test('individual-site link pruning keeps the signed-in name link',async()=>{
 const s=await read('shell/user-ui-header.js');
 assert.match(s,/isGlobalPlatformHeaderLink\(anchor\)&&!anchor\.closest\('\[data-ekodi-unified-auth\]'\)/);
});
test('header auth actions are vertically centred with site menu',async()=>{
 const css=await read('shell/user-ui-shell.css');
 assert.match(css,/:has\(> \[data-ekodi-unified-auth\]\)\{align-items:center\}/);
});
test('AI picker honours the auto choice and lists connectable AIs',async()=>{
 const s=await read('shell/personal-ai-switch.js');
 assert.match(s,/pref\.mode!=='auto'&&pref\.mode!=='ekodi-first'\?list\[0\]\.id:'auto'/);
 assert.match(s,/'에코디 자동'/);
 assert.match(s,/연결해서 쓸 수 있는 AI/);
 assert.match(s,/chatgpt&&!chatgpt\.connected&&chatgpt\.signInAvailable/);
});
