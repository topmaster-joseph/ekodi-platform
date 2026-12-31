import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { MAX_FILES, isRepairable, judge, planText, repairTree } from '../scripts/constitution-site-repair.mjs';
const host=l=>[l,'ekodi','kr'].join('.'),shell=host('shell'),hosts=[shell];
const ok=async()=>new Response('x',{headers:{'content-type':'text/javascript'}});
const tree=files=>{const root=fs.mkdtempSync(path.join(os.tmpdir(),'cr-'));for(const [f,t] of Object.entries(files)){fs.mkdirSync(path.dirname(path.join(root,f)),{recursive:true});fs.writeFileSync(path.join(root,f),t)}return {root,files:Object.keys(files),read:f=>fs.readFileSync(path.join(root,f),'utf8')}};
test('정적 파일 주소만 바꾸고 버전 꼬리표와 나머지 글자는 그대로 둔다',async()=>{
  const src=`<p>가</p><script src="https://${shell}/media.js?v=3" defer></script>`,t=tree({'index.html':src});
  const r=await repairTree({...t,hosts,fetcher:ok});assert.deepEqual(r,{changed:['index.html'],central:[]});
  assert.equal(t.read('index.html'),src.replace(`https://${shell}/`,'https://ekodi.kr/shell/'));
});
test('주소 뿌리, API, 다른 호스트는 바꾸지 않는다',()=>{
  for(const s of [`'https://${shell}'`,`https://${shell}/api/x`,`https://${host('auth')}/a.js`,`https://${shell}/a.js/x`])assert.equal(planText(s).size,0,s);
});
test('보호 파일은 손대지 않고 중앙 검토로 넘긴다',async()=>{
  const u=`"https://${shell}/a.js"`,t=tree({'member-auth.js':u,'functions/x.js':u,'admin/index.html':u,'payment.js':u,'.github/x.js':u});
  const r=await repairTree({...t,hosts,fetcher:ok});assert.equal(r.changed.length,0);assert.equal(r.central.length,5);for(const f of t.files)assert.equal(t.read(f),u);
  assert.equal(isRepairable('index.html'),true);assert.equal(isRepairable('a.test.mjs'),false);
});
test('새 주소가 같은 종류의 파일을 주지 않으면 바꾸지 않는다',async()=>{
  for(const fetcher of [async()=>new Response('',{status:404}),async()=>new Response('<html>',{headers:{'content-type':'text/html'}}),async()=>{throw new Error('down')}]){
    const u=`"https://${shell}/a.js"`,t=tree({'a.html':u});const r=await repairTree({...t,hosts,fetcher});assert.equal(r.changed.length,0);assert.equal(r.central.length,1);assert.equal(t.read('a.html'),u)}
});
test('파일이 한도보다 많으면 하나도 고치지 않는다',async()=>{
  const u=`"https://${shell}/a.js"`,t=tree(Object.fromEntries(Array.from({length:MAX_FILES+1},(_,i)=>[`p${i}.html`,u])));
  const r=await repairTree({...t,hosts,fetcher:ok});assert.equal(r.changed.length,0);assert.equal(t.read('p0.html'),u);
});
test('재점검 판정',()=>{
  const s=(o={},h=200)=>({httpStatus:h,checks:{guest_open:{status:'pass'},one_address:{status:'fix'},no_secret:{status:'pass'},...o}});
  assert.equal(judge(s(),s({one_address:{status:'pass'}})).verdict,'keep');assert.equal(judge(s(),s()).verdict,'unresolved');
  assert.equal(judge(s(),s({no_secret:{status:'fix'}})).verdict,'rollback');assert.equal(judge(s(),s({},500)).verdict,'rollback');
});
test('공통 절차는 새 비밀키 없이, CI 뒤에만 병합한다',()=>{
  const w=fs.readFileSync(new URL('../.github/workflows/constitution-site-repair.yml',import.meta.url),'utf8');
  assert.doesNotMatch(w,/secrets\./);assert.ok(w.indexOf('"$CI_WORKFLOW" "$BRANCH"')<w.indexOf('merge_pr "$BRANCH"'));assert.match(w,/git revert/);
});
