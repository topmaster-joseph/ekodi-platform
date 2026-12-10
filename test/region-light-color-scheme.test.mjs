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
test('light regional designs keep their own ink under the dark admin shell', () => {
  // shell/workspace.css sets admin body text to light; content must not inherit it.
  const shell=readFileSync('shell/workspace.css','utf8');
  assert.match(shell,/:root\[data-ekodi-shell-surface="admin"\] body[^{]*\{background:var\(--ekodi-ui-bg\)!important;color:var\(--ekodi-ui-text\)\}/);
  assert.match(readFileSync('local-region-forest-page.js','utf8'),/main\{color:#18372c\}\.admin-header \.nav a\[aria-current="page"\]\{background:#dceee4;color:#174837\}/);
  assert.match(readFileSync('local-region-page.js','utf8'),/\nmain\{color:var\(--ink\)\}/);
});
test('forest admin menus show all at once on phones (owner request 2026-12-11)', () => {
  const s=readFileSync('local-region-forest-page.js','utf8');
  assert.match(s,/@media\(max-width:820px\)\{\.tabs\[data-forest-admin-tabs\]\{position:static;display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
});
