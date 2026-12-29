import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { landedSquashCommit } from '../scripts/lib/list-all-pull-files.mjs';

const pr = { number: 13815, title: '[EKODI recovery] 성경읽기와 말씀대화', created_at: '2026-12-29T14:24:00Z' };
const commit = (sha, message, date) => ({ sha, commit: { message, committer: { date } } });

test('a merge that landed while the PR still looked open is found by its squash subject', () => {
  const list = [commit('b', '다른 변경', '2026-12-29T14:27:00Z'), commit('a', `${pr.title}\n\n본문`, '2026-12-29T14:26:01Z')];
  assert.equal(landedSquashCommit(list, pr).sha, 'a');
  assert.equal(landedSquashCommit([commit('c', `${pr.title} (#13815)`, '2026-12-29T14:26:01Z')], pr).sha, 'c');
});

test('an older or different commit is never mistaken for this PR', () => {
  assert.equal(landedSquashCommit([commit('old', pr.title, '2026-12-28T00:00:00Z')], pr), null);
  assert.equal(landedSquashCommit([commit('x', `${pr.title} (#1)`, '2026-12-29T14:26:01Z')], pr), null);
  assert.equal(landedSquashCommit([], pr), null);
  assert.equal(landedSquashCommit(null, pr), null);
});

test('the converger resolves the landed files before any lane or protected-path decision', () => {
  const source = fs.readFileSync(new URL('../scripts/converge-orchestrated-pr-merge.mjs', import.meta.url), 'utf8');
  const at = source.indexOf('EMPTY-DIFF-LANDED-001');
  assert.ok(at > 0 && at < source.indexOf('const constitutionProtectedFiles=') && at < source.indexOf('const cgmaApexTouched='));
});
