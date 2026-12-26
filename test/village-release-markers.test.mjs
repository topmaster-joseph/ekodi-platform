// 배포 점검표가 찾는 문구가 실제 마을 화면 파일에 있는지 배포 전에 확인한다(2026-12-27 문구만 바꿔 배포가 되돌려진 일의 재발 방지).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('every village marker in the Community release manifest exists in its source page',()=>{
  const checks=[];(function walk(x){if(!x||typeof x!=='object')return;if(typeof x.url==='string'&&x.url.startsWith('https://ekodi.kr/community/villages'))checks.push(x);for(const v of Object.values(x))walk(v)})(JSON.parse(read('deploy/manifests/community.worker.json')));
  let checked=0;
  for(const c of checks){const path=new URL(c.url).pathname;if(path.endsWith('/operation-status'))continue;
    const html=read(path.slice(1)+(/\.(?:js|css)$/.test(path)?'':'/index.html'));
    for(const marker of c.expect||[]){assert.ok(html.includes(marker),path+' 에 「'+marker+'」 없음');checked++}}
  assert.ok(checked>=15);
});
test('changing only the Community release manifest still redeploys Community',async()=>{
  const {lanesForChangedFiles}=await import('../scripts/lib/worker-bundle-graph.mjs');
  const root=new URL('..',import.meta.url).pathname;
  for(const file of ['deploy/manifests/community.worker.json','community/villages/styles.css'])assert.ok(lanesForChangedFiles(root,[file]).dispatches.some(l=>l.workflow==='deploy-community.yml'),file);
});
