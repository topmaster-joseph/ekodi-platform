import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, readdir} from 'node:fs/promises';

// FOOTER-TRAFFIC-GUARANTEE (2026-11-29 audit): /cgma/ is served by a gateway
// deployed from another repository, so the in-repo route guard never saw it.
// Every workflow that deploys a public surface from an external repository must
// name who provides the footer visit statistics there.
const EXTERNAL_PUBLIC_SOURCES = {
  'deploy-cgma-apex-edge.yml': 'cheonggye-market site-shell.js mounts the shared footer summary + beacon (cheonggye-market#227)',
  'deploy-ekodi-church-homepage.yml': 'ekodi-church church-shell.js declares the public surface and mounts the shared footer (ekodi-church#208)',
  'deploy-marketing-pages.yml': 'served through the Shared Site entry, which wraps every response with withFooterTraffic()',
  'stage-marketing-pages-shell.yml': 'staging only; production goes through deploy-marketing-pages.yml',
};

test('workflows that deploy external public sources declare their footer visit statistics owner', async () => {
  const missing = [];
  for (const name of await readdir('.github/workflows')) {
    if (!name.endsWith('.yml')) continue;
    const source = await readFile(`.github/workflows/${name}`, 'utf8');
    const external = /repository:\s*topmaster-joseph\/(?!ekodi-platform\b)[a-z0-9-]+/.test(source);
    const deploys = /wrangler[@\w.-]*\s+deploy|pages deploy/.test(source);
    if (external && deploys && !EXTERNAL_PUBLIC_SOURCES[name]) missing.push(name);
  }
  assert.deepEqual(missing, [], 'Register the footer visit statistics owner for each externally sourced public deployment.');
});

test('external source registry has no stale entries', async () => {
  for (const name of Object.keys(EXTERNAL_PUBLIC_SOURCES)) await readFile(`.github/workflows/${name}`, 'utf8');
});
