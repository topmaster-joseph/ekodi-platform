import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listAllCheckRuns } from '../scripts/lib/list-all-check-runs.mjs';
const run = name => ({ name, status: 'completed', conclusion: 'success' });
const many = n => Array.from({ length: n }, (_, i) => run(`c${i}`));

test('a required check on page 2 is found (release #13220: 129 check runs)', async () => {
  const pages = { '': many(100), '&page=2': [...many(28), run('test')] };
  const asked = [];
  const result = await listAllCheckRuns(async more => { asked.push(more); return { ok: true, status: 200, data: { check_runs: pages[more] } }; });
  assert.equal(result.ok, true);
  assert.equal(result.runs.length, 129);
  assert.ok(result.runs.some(r => r.name === 'test'));
  assert.deepEqual(asked, ['', '&page=2']);
});

test('one short page costs one request', async () => {
  let calls = 0;
  await listAllCheckRuns(async () => { calls++; return { ok: true, status: 200, data: { check_runs: many(12) } }; });
  assert.equal(calls, 1);
});

test('a failed page or an endless list fails the lookup instead of returning a partial answer', async () => {
  const failed = await listAllCheckRuns(async more => more ? { ok: false, status: 502, data: {} } : { ok: true, status: 200, data: { check_runs: many(100) } });
  assert.deepEqual(failed, { ok: false, status: 502, runs: [] });
  const endless = await listAllCheckRuns(async () => ({ ok: true, status: 200, data: { check_runs: many(100) } }));
  assert.equal(endless.ok, false);
});

test('both release scripts read every page and keep their pass criteria', () => {
  for (const file of ['converge-orchestrated-pr-merge', 'recover-release-provenance']) {
    const src = readFileSync(new URL(`../scripts/${file}.mjs`, import.meta.url), 'utf8');
    assert.match(src, /listAllCheckRuns\(/);
    assert.match(src, /run\.app\?\.slug==='github-actions'/);
  }
});
