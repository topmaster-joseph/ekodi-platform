import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
const read=path=>fs.readFileSync(new URL(path,import.meta.url),'utf8');
test('mission attendance is tenant-isolated and private',()=>{
 const page=read('../space/ekodimission-presence.page');
 const js=read('../space/ekodimission-presence.js');
 assert.match(page,/noindex,nofollow,noarchive/);
 assert.match(page,/id="operator" hidden/);
 assert.match(js,/tenant:'ekodimission'/);
 assert.match(js,/if\(response.status===403\)/);
 assert.doesNotMatch(js,/service_role|SERVICE_ROLE_KEY/);
});
test('mission public worker routes onsite presence while preserving private robots',()=>{
 const worker=read('../space-worker.js');
 assert.match(worker,/\['\/ekodimission\/presence','\/ekodimission-presence\.page'\]/);
 assert.match(worker,/pathname==='\/ekodimission\/presence'/);
 assert.match(worker,/ekodimission\/assets\/presence-operator\.js/);
});

test('mission hidden resolution form cannot leak through CSS',()=>{assert.match(read('../space/ekodimission-presence.css'),/\.ekodi-presence \[hidden\]\{display:none!important\}/);});

test('로그인 버튼은 권한 확인 뒤 숨고, 모임이 없으면 다음 토요모임을 채워만 둔다',async()=>{
  const fs=await import('node:fs/promises'),read=p=>fs.readFile(new URL('../'+p,import.meta.url),'utf8');
  assert.match(await read('space/ekodimission-presence.css'),/(^|\n)\[hidden\]\{display:none!important\}/);
  const operator=await read('space/ekodimission-presence-operator.js');
  assert.equal(operator,await read('presence/operator.js'));
  const suggest=operator.slice(operator.indexOf('async function suggest('),operator.indexOf('async function refresh('));
  assert.doesNotMatch(suggest,/call\(|mutate\(/,'자동으로 개설하지 않는다');
  assert.match(await read('space/ekodimission-presence.js'),/suggestSession:nextSaturday/);
});
