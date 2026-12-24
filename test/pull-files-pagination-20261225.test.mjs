import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { completePullFiles } from '../scripts/lib/list-all-pull-files.mjs';
const files = (n, from = 0) => Array.from({ length: n }, (_, i) => ({ filename: `f${from + i}` }));

test('every page of a 213-file release is collected in order', async () => {
  const pages = { '&page=2': files(100, 100), '&page=3': files(13, 200) };
  const all = await completePullFiles(files(100), async more => pages[more]);
  assert.equal(all.length, 213);
  assert.equal(all.at(-1).filename, 'f212');
});

test('a short first page needs no further request; exactly 100 files still checks the next page', async () => {
  assert.equal((await completePullFiles(files(7), async () => assert.fail('no request expected'))).length, 7);
  assert.equal((await completePullFiles(files(100), async () => [])).length, 100);
});

test('a broken page or an endless list is an error, never a partial list', async () => {
  await assert.rejects(completePullFiles({ message: 'x' }, async () => []));
  await assert.rejects(completePullFiles(files(100), async () => ({ message: 'server error' })));
  await assert.rejects(completePullFiles(files(100), async () => files(100)), /exceeds/);
});

test('release scripts that choose lanes or authorities read every changed file', () => {
  for (const file of ['converge-orchestrated-pr-merge', 'education-release-continuity', 'verify-education-release-snapshot']) {
    const src = readFileSync(new URL(`../scripts/${file}.mjs`, import.meta.url), 'utf8');
    assert.match(src, /completePullFiles\(/, file);
    assert.doesNotMatch(src, /changed\.length===100/, file);
  }
});
