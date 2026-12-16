import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

// The runbook is the human-readable index of how a release is issued. These
// assertions fail when the code it describes changes, so the doc cannot drift.
test('release issuance runbook matches the recovery, gate and convergence code',async()=>{
  const [doc,claude,recoverWf,recoverJs,gate,converge,policy]=await Promise.all([
    read('docs/RELEASE-ISSUANCE-RUNBOOK.md'),read('CLAUDE.md'),
    read('.github/workflows/recover-release-provenance.yml'),read('scripts/recover-release-provenance.mjs'),
    read('.github/workflows/ekodi-ai-orchestration-gate.yml'),read('.github/workflows/converge-orchestrated-pr-merge.yml'),
    read('config/ai-change-orchestration-policy.json')
  ]);
  // Draft PRs never start issuance.
  assert.match(recoverWf,/\.draft==false/);
  assert.match(doc,/workflow_run/);
  assert.match(doc,/Draft로 두면 발급이 시작되지 않습니다/);
  // Task id and orchestrator branch shape.
  assert.ok(recoverJs.includes('const taskId=`orch_recovery_${headSha.slice(0,32).toLowerCase()}`;'));
  assert.ok(recoverJs.includes('const branchRef=`ai/${agent}/${taskId}`;'));
  assert.ok(doc.includes('ai/<agent>/orch_recovery_<sha32>'));
  // Receipt endpoint.
  assert.ok(recoverJs.includes("https://ekodi.kr/api/orchestrator/release-receipt"));
  assert.ok(doc.includes('https://ekodi.kr/api/orchestrator/release-receipt'));
  // Required checks before the protected merge.
  assert.ok(recoverJs.includes("const requiredChecks=['test','EKODI AI Orchestration Gate'];"));
  assert.ok(doc.includes('필수 체크(test, EKODI AI Orchestration Gate)'));
  // Owner standing delegation replaced the per-PR approval label.
  assert.ok(recoverJs.includes("delegation:'owner-removed-per-pr-human-gate-20261019'"));
  assert.ok(doc.includes('owner-removed-per-pr-human-gate-20261019'));
  // Gate hands off to convergence; convergence runs on orchestrator branches.
  assert.ok(gate.includes('converge-orchestrated-pr-merge.yml/dispatches'));
  assert.match(converge,/- 'ai\/\*\/orch_\*'/);
  // Branch naming pattern stays the one the doc tells workers to use.
  const naming=JSON.parse(policy).sourceControl.branchNaming;
  assert.equal(naming.requiredPattern,'^ai/[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*$');
  // First-party issuance surfaces the doc names.
  const [mcp,control]=await Promise.all([read('ekodi-mcp-external-tools.js'),read('ai-command-control.js')]);
  assert.ok(mcp.includes("name:'submit_task'")&&doc.includes('submit_task'));
  assert.ok(control.includes("const PREFIX = '/api/control/ai/v8';")&&control.includes('`${PREFIX}/orchestrator/submit`'));
  assert.ok(doc.includes('POST /api/control/ai/v8/orchestrator/submit'));
  // CLAUDE.md points at the runbook instead of saying the process is undocumented.
  assert.ok(claude.includes('docs/RELEASE-ISSUANCE-RUNBOOK.md'));
  assert.doesNotMatch(claude,/is\s+not documented in this repository/);
});
