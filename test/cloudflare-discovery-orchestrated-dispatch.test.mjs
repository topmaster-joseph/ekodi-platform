import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

// CF-DISCOVERY-DISPATCH-20261205: 토큰 병합은 main push 가 없으므로 정책 반영을 영수증과 함께 직접 실행한다.
test('converge merge dispatches Cloudflare discovery policy with the orchestrator receipt',async()=>{
 const source=await read('scripts/converge-orchestrated-pr-merge.mjs');
 assert.match(source,/const cloudflareDiscoveryTouched=changedFiles\.some\(file=>\[[\s\S]*?'discovery-layer\.js'[\s\S]*?'scripts\/enforce-cloudflare-discovery-policy\.mjs'/);
 assert.match(source,/if\(cloudflareDiscoveryTouched\)\{[\s\S]*?actions\/workflows\/cloudflare-discovery-policy\.yml\/dispatches[\s\S]*?inputs:\{release_branch_ref:branch,release_task_id:taskId\}/);
 assert.match(source,/workflow:'cloudflare-discovery-policy\.yml',pr:pr\.number,taskId,branch,authority:'ekodi-orchestrator'/);
 assert.match(source,/'homepage-followup-alert\.js',/);
});

test('Cloudflare discovery policy dispatch requires orchestrator release intent',async()=>{
 const wf=await read('.github/workflows/cloudflare-discovery-policy.yml');
 assert.match(wf,/workflow_dispatch:\s*\n[\s\S]*?release_branch_ref:[\s\S]*?release_task_id:/);
 assert.match(wf,/EKODI_RELEASE_BRANCH_REF: \$\{\{ inputs\.release_branch_ref \|\| '' \}\}/);
 assert.match(wf,/EKODI_RELEASE_TASK_ID: \$\{\{ inputs\.release_task_id \|\| '' \}\}/);
 assert.match(wf,/\^ai\/\[a-zA-Z0-9\._-\]\+\/orch_/);
 assert.ok(wf.indexOf('Verify orchestrator release intent')<wf.indexOf('Enforce purpose-bound Cloudflare AI bot policy'));
 assert.match(wf,/CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_DISCOVERY_POLICY_TOKEN \|\| secrets\.CLOUDFLARE_API_TOKEN \}\}/);
 assert.doesNotMatch(wf,/continue-on-error: true/);
});
