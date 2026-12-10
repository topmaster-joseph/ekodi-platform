import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Owner report 2026-12-10: on the phone, Chrome's automatic dark mode turned the forest admin
// headings and dashboard text white on white panels. These pages are designed light-only.
for (const file of ['local-region-forest-page.js','local-region-page.js']) {
  test(`${file} opts out of browser auto-dark`, () => {
    const s=readFileSync(file,'utf8');
    assert.match(s,/<meta name="color-scheme" content="only light">/);
    assert.match(s,/:root\{color-scheme:only light\}/);
  });
}
