import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {plan,newKey,NAMES,APPROVAL} from '../scripts/provision-guro-petition-keys.mjs';
test('keys are created once and never rotated', () => {
  assert.equal(plan([]), 'create');
  assert.equal(plan(['OTHER']), 'create');
  assert.equal(plan([...NAMES, 'OTHER']), 'keep');
  assert.throws(() => plan(['GURO_PETITION_KEY']), /PARTIAL/);
});
test('generated keys match the runtime 32-byte base64 contract', () => {
  const k = newKey();
  assert.match(k, /^[A-Za-z0-9+/]{43}=$/);
  assert.equal(Buffer.from(k, 'base64').length, 32);
  assert.notEqual(newKey(), k);
});
test('workflow is owner-gated and never prints key material', () => {
  const wf = readFileSync('.github/workflows/provision-guro-petition-keys.yml', 'utf8');
  assert.match(wf, /workflow_dispatch/);
  assert.match(wf, new RegExp(APPROVAL));
  assert.match(wf, /release-receipt/);
  const src = readFileSync('scripts/provision-guro-petition-keys.mjs', 'utf8');
  assert.doesNotMatch(src, /console\.log\([^)]*(?:\ba\b|\bb\b|newKey)/);
});
test('live proof workflow is owner-gated and always deletes its synthetic record', () => {
  const wf = readFileSync('.github/workflows/verify-guro-petition-live-submit.yml', 'utf8');
  assert.match(wf, /RUN_EKODI_GURO_LIVE_PROOF/);
  assert.match(wf, /release-receipt/);
  assert.match(wf, /if: always\(\) && steps\.proof\.outputs\.receipt != ''/);
  assert.match(wf, /DELETE FROM resident_petition_records WHERE receipt_id='\$RECEIPT'/);
  assert.doesNotMatch(wf, /SELECT \*|payload_cipher/);
});
test('admin review proof is owner-gated, temporary and always cleans up', () => {
  const wf = readFileSync('.github/workflows/verify-guro-petition-review-proof.yml', 'utf8');
  assert.match(wf, /RUN_EKODI_GURO_REVIEW_PROOF/);
  assert.match(wf, /release-receipt/);
  assert.match(wf, /EKODI AI Orchestration Gate/);
  for (const a of ['approve', 'reject', 'withdraw']) assert.match(wf, new RegExp('review "\\$r[arw]" ' + a));
  assert.match(wf, /if: always\(\)\n[\s\S]*delete from public\.site_access_registry where id='\$GRANT_ID' and email='browser-verifier@ekodi\.kr'/);
  assert.match(wf, /DELETE FROM resident_petition_records WHERE receipt_id='\$r'/);
  assert.match(wf, /logout\?scope=global/);
  assert.doesNotMatch(wf, /cat roster\.html|echo "\$tok"|payload_cipher/);
});
