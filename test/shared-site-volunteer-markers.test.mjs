import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// The Site Core release verifies the coal-delivery page by body markers. When the page copy
// changes, a stale marker rolls back every Site Core release, so each marker must exist in the source.
test('shared-site coal-delivery markers exist in the volunteer page source',()=>{
  const manifest=JSON.parse(fs.readFileSync('deploy/manifests/shared-site.worker.json','utf8'));
  const source=fs.readFileSync('volunteer-module.js','utf8');
  const found=[];
  JSON.stringify(manifest,(key,value)=>{
    if(value&&typeof value==='object'&&value.url==='https://ekodi.kr/volunteer/activities/2026-coal-delivery'&&Array.isArray(value.expect))found.push(value);
    return value;
  });
  assert.ok(found.length>0,'coal-delivery route is verified by the shared-site manifest');
  for(const route of found)for(const marker of route.expect)
    assert.ok(source.includes(marker),`volunteer-module.js must render "${marker}"`);
});
