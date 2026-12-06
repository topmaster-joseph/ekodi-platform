import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('storage deploy health check matches the current OAuth callback failure title', () => {
  const wf = readFileSync(new URL('../.github/workflows/deploy-storage.yml', import.meta.url), 'utf8');
  const src = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  const title = /const title = ok \? '[^']+' : '([^']+)'/.exec(src)?.[1];
  assert.ok(title, 'callback failure title');
  const pattern = /grep -Eq '([^']+)' \/tmp\/storage-canonical-callback\.html/.exec(wf)?.[1];
  assert.ok(pattern, 'health step greps the callback page');
  assert.match(title, new RegExp(pattern));
});
