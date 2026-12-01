import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('#personal-ai deep link opens the account tab on the 내 AI (API key) panel', async () => {
  const app = await readFile(new URL('../my/app.js', import.meta.url), 'utf8');
  assert.match(app, /\['#personal-ai','account'\]/);
  assert.match(app, /if\(location\.hash==='#personal-ai'\)activeAccountTab='ai';/);
  assert.match(app, /if\(location\.hash==='#personal-ai'\)setAccountTab\('ai'\);/);
  const ui = await readFile(new URL('../my/user-ai-provider-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /section\.id = 'personal-ai'/);
  assert.match(ui, /section\.dataset\.accountPanel = 'ai'/);
});
