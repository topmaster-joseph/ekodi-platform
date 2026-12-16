import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { constitutionReleaseDecision, protectedConstitutionFiles } from '../scripts/lib/constitution-release-gate.mjs';

const protectedPaths = JSON.parse(readFileSync(new URL('../governance/constitution/constitution.json', import.meta.url), 'utf8').replace(/^﻿/, '')).changeControl.protectedPaths;
const run = (conclusion, completed_at, status = 'completed', id = 1) => ({ id, name: 'constitution', app: { slug: 'github-actions' }, status, conclusion, completed_at });

test('ordinary changes never need the constitution gate', () => {
  const decision = constitutionReleaseDecision({ files: ['site-worker.js', 'test/x.test.mjs'], protectedPaths, checkRuns: [] });
  assert.equal(decision.required, false);
});

test('#10874 shape: a CONSTITUTION.md change without approval is blocked', () => {
  assert.deepEqual(protectedConstitutionFiles(['CONSTITUTION.md', 'site-worker.js'], protectedPaths), ['CONSTITUTION.md']);
  const decision = constitutionReleaseDecision({ files: ['CONSTITUTION.md'], protectedPaths, checkRuns: [run('failure', '2026-12-03T23:35:51Z')] });
  assert.equal(decision.state, 'owner_approval_required');
});

test('missing or running constitution checks stay pending', () => {
  assert.equal(constitutionReleaseDecision({ files: ['CONSTITUTION.md'], protectedPaths, checkRuns: [] }).state, 'pending');
  assert.equal(constitutionReleaseDecision({ files: ['CONSTITUTION.md'], protectedPaths, checkRuns: [run(null, null, 'in_progress')] }).state, 'pending');
});

test('the latest run decides: a labeled re-run that passes approves the release', () => {
  const decision = constitutionReleaseDecision({ files: ['CONSTITUTION.md'], protectedPaths, checkRuns: [run('failure', '2026-12-04T01:00:00Z', 'completed', 1), run('success', '2026-12-04T01:05:00Z', 'completed', 2)] });
  assert.equal(decision.state, 'approved');
  const revoked = constitutionReleaseDecision({ files: ['CONSTITUTION.md'], protectedPaths, checkRuns: [run('success', '2026-12-04T01:00:00Z', 'completed', 1), run('failure', '2026-12-04T01:05:00Z', 'completed', 2)] });
  assert.equal(revoked.state, 'owner_approval_required');
});

test('check runs from other apps or names are ignored', () => {
  const forged = { ...run('success', '2026-12-04T01:00:00Z'), app: { slug: 'some-other-app' } };
  assert.equal(constitutionReleaseDecision({ files: ['CONSTITUTION.md'], protectedPaths, checkRuns: [forged] }).state, 'pending');
});

test('recovery and convergence are wired to the gate', () => {
  const recovery = readFileSync(new URL('../scripts/recover-release-provenance.mjs', import.meta.url), 'utf8');
  assert.match(recovery, /constitutionReleaseDecision\(\{files:sourceFiles,/);
  assert.match(recovery, /const checksReady=baseChecksReady&&\(!constitutionGate\.required\|\|constitutionGate\.state==='approved'\);/);
  const converge = readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs', import.meta.url), 'utf8');
  assert.match(converge, /constitution owner approval required/);
  const workflow = readFileSync(new URL('../.github/workflows/constitution-check.yml', import.meta.url), 'utf8');
  assert.match(workflow, /types: \[opened, synchronize, reopened, ready_for_review, labeled, unlabeled\]/);
});
