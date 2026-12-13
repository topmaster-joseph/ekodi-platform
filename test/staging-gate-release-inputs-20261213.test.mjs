// STAGING-GATE-RELEASE-INPUTS-001 (2026-12-13): Work/Energy production lanes failed every post-merge
// dispatch since 2026-12-07 ("production-bound release branch must be orchestrator-issued ...: main")
// because the reusable staging gate never received the orchestrator receipt from the caller.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

for (const lane of ['work', 'energy']) {
  test(`${lane}: caller forwards the orchestrator receipt into the reusable staging gate`, async () => {
    const caller = await readFile(new URL(`../.github/workflows/deploy-${lane}.yml`, import.meta.url), 'utf8');
    const gate = await readFile(new URL(`../.github/workflows/deploy-${lane}-staging.yml`, import.meta.url), 'utf8');
    assert.match(caller, new RegExp(`uses: \\./\\.github/workflows/deploy-${lane}-staging\\.yml\\n    secrets: inherit\\n    with:\\n      release_branch_ref: \\$\\{\\{ inputs\\.release_branch_ref \\|\\| '' \\}\\}\\n      release_task_id: \\$\\{\\{ inputs\\.release_task_id \\|\\| '' \\}\\}`));
    assert.match(gate, /workflow_call:\n(?:\s+#.*\n)*\s+inputs:\n\s+release_branch_ref:/);
    assert.match(gate, /EKODI_RELEASE_BRANCH_REF: \$\{\{ inputs\.release_branch_ref \|\| '' \}\}/);
    assert.match(gate, /EKODI_RELEASE_TASK_ID: \$\{\{ inputs\.release_task_id \|\| '' \}\}/);
    const gateStep = gate.indexOf('validate-ekodi-ai-change-orchestration.mjs" --release');
    assert.ok(gate.indexOf('EKODI_RELEASE_BRANCH_REF') < gateStep, 'receipt env is set before the release gate runs');
    assert.match(gate, /if: github\.event_name != 'pull_request'/, 'staging lane still never runs from a PR');
  });
}
