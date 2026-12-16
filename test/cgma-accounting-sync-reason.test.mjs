import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { syncFailure } from '../cgma-accounting-control.js';

test('sync failure carries stage, HTTP status and a redacted short reason', () => {
  const error = Object.assign(new Error('The caller does not have permission Bearer ya29.secret https://sheets.googleapis.com/v4/x'), { status:403 });
  const out = syncFailure(error, 'push');
  assert.equal(out.stage, 'push');
  assert.equal(out.status, 403);
  assert.match(out.reason, /does not have permission/);
  assert.doesNotMatch(out.reason, /ya29|Bearer|https:/);
  assert.ok(out.reason.length <= 160);
});

test('manager banner shows where the sync failed', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /웹→시트 기록/);
  assert.match(ui, /시트→웹 불러오기/);
});
