import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('a marketing-pages release trigger is dispatched by convergence with the orchestrator receipt', () => {
  const converge = read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converge, /const marketingPagesTouched=changedFiles\.includes\('\.github\/release-triggers\/marketing-pages\.txt'\);/);
  assert.match(converge, /\[marketingPagesTouched,'deploy-marketing-pages\.yml'\]/);
  assert.match(converge, /deploy-marketing-pages\.yml\/dispatches[\s\S]{0,120}release_branch_ref:branch,release_task_id:taskId/);
});

test('the receipt reaches both release gates of the Marketing AI Pages workflow', () => {
  const deploy = read('.github/workflows/deploy-marketing-pages.yml');
  const stage = read('.github/workflows/stage-marketing-pages-shell.yml');
  for (const key of ['release_branch_ref', 'release_task_id']) {
    assert.ok(deploy.includes(`      ${key}:\n`), `deploy dispatch input ${key}`);
    assert.ok(deploy.includes(`${key}: \${{ inputs.${key} || '' }}`), `deploy passes ${key} to staging`);
    assert.ok(stage.includes(`      ${key}:\n        required: false`), `staging workflow_call input ${key}`);
  }
  assert.match(deploy, /EKODI_RELEASE_BRANCH_REF: \$\{\{ inputs\.release_branch_ref \|\| '' \}\}/);
  assert.match(stage, /EKODI_RELEASE_BRANCH_REF: \$\{\{ inputs\.release_branch_ref \|\| '' \}\}\n\s+EKODI_RELEASE_TASK_ID: \$\{\{ inputs\.release_task_id \|\| '' \}\}\n\s+run: node "\$GITHUB_WORKSPACE\/\.ekodi-control\/scripts\/validate-ekodi-ai-change-orchestration\.mjs" --release/);
});
