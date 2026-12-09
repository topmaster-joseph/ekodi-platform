import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// PROFILE-API-LANE-001 (2026-12-04): AUTH-HYBRID-002 merged through an orchestrator branch,
// but the Profile API lane listened only to push events (none are emitted for GITHUB_TOKEN
// merges), so profile-api was never deployed. It now follows the Identity API dispatch contract.
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('Profile API is included in authoritative post-merge dispatch selection',async()=>{
  const source=await read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(source,/const profileApiTouched=changedFiles\.some\(file=>/);
  assert.match(source,/file\.startsWith\('supabase\/functions\/profile-api\/'\)/);
  assert.match(source,/\[profileApiTouched,'deploy-profile-api\.yml'\]/);
  assert.match(source,/if\(profileApiTouched\)\{[\s\S]*?actions\/workflows\/deploy-profile-api\.yml\/dispatches[\s\S]*?inputs:\{release_branch_ref:branch,release_task_id:taskId\}/);
});

test('Profile API production recovers orchestrator provenance before deploying',async()=>{
  const wf=await read('.github/workflows/deploy-profile-api.yml');
  assert.match(wf,/workflow_dispatch:[\s\S]*?release_branch_ref:[\s\S]*?release_task_id:/);
  assert.match(wf,/if: github\.event_name == 'push' \|\| \(github\.event_name == 'workflow_dispatch' && github\.ref == 'refs\/heads\/main'\)/);
  assert.match(wf,/Missing authoritative orchestrator release provenance/);
  assert.ok(wf.indexOf('Recover exact orchestrator release provenance')<wf.indexOf('EKODI AI Orchestration Gate'));
  assert.ok(wf.indexOf('EKODI AI Orchestration Gate')<wf.indexOf('- name: Deploy profile API'));
});
