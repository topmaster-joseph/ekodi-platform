import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Owner instruction 2026-12-07: while an edit is being saved, show a visible '저장 중' message.
test('accounting and member admin show a floating saving message during saves', () => {
  const acc = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(acc, /saveToast\(`\$\{label\} 중입니다…`, 'busy'\)/);
  assert.match(acc, /saveToast\(doneText, 'ok'\)/);
  assert.match(acc, /saveToast\(`\$\{label\} 실패: \$\{error\.message\}`, 'error'\)/);
  const mem = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  assert.match(mem, /if\(kind==='busy'\)saveToast\(m\+'…','busy'\)/); // save/delete progress only (2026-12-07: not list refresh)
  for (const src of [acc, mem]) {
    assert.match(src, /setAttribute\('aria-live','polite'\)/);
    assert.match(src, /position:fixed;left:50%;bottom:28px/);
  }
});
