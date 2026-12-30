import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('a change to a dist-rewriting build post-step releases Site Core', () => {
  const converge = read('scripts/converge-orchestrated-pr-merge.mjs');
  const workflow = read('.github/workflows/deploy-site-core.yml');
  for (const file of ['scripts/footer-traffic-postbuild.mjs', 'scripts/link-preview-postbuild.mjs']) {
    assert.ok(converge.includes(`file==='${file}'||`), `converge dispatches Site Core for ${file}`);
    assert.ok(workflow.includes(`- '${file}'`), `Site Core push paths include ${file}`);
    assert.ok(read('package.json').includes(`node ${file}`), `${file} is part of npm run build`);
  }
});
