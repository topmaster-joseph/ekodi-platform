import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const mail='mail-admin-page.js';

test('Mail Admin is served by shared Site Core and never by direct bypass deployment',()=>{
  assert.match(read('platform-router-entry-worker.js'),/from '\.\/mail-admin-page\.js'/);
  const manifest=read('deploy/manifests/shared-site.worker.json');
  assert.match(manifest,/mail-admin/);
});

test('both immediate recovery and convergent merge dispatch Site Core for Mail Admin markup',()=>{
  const cases=[
    ['scripts/recover-release-provenance.mjs','sourceFiles'],
    ['scripts/converge-orchestrated-pr-merge.mjs','changedFiles'],
  ];
  for(const [path,files] of cases){
    const src=read(path),start=src.indexOf('const sharedSiteTouched='+files+'.some(file=>');
    assert.ok(start>=0,'required Site Core ownership block: '+path);
    const end=src.indexOf(');',start);
    const scope=src.slice(start,end);
    assert.match(scope,/file==='mail-admin-page\.js'/,path+' must dispatch Site Core for Mail Admin');
    assert.match(src,/actions\/workflows\/deploy-site-core\.yml\/dispatches/,path+' must preserve protected Site Core workflow');
    assert.match(src,/release_branch_ref:branchRef|release_branch_ref:branch/);
    assert.match(src,/release_task_id:taskId/);
  }
});
