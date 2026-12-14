import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source=await readFile(new URL('../scripts/provision-realtime-sfu.mjs',import.meta.url),'utf8');
const workflow=await readFile(new URL('../.github/workflows/deploy-control-api.yml',import.meta.url),'utf8');

test('realtime provisioner never prints provider credentials',()=>{
  assert.match(source,/calls\/apps/);
  assert.match(source,/sessions\/new/);
  assert.match(source,/REALTIME_SFU_APP_ID/);
  assert.match(source,/REALTIME_SFU_APP_SECRET/);
  assert.doesNotMatch(source,/console\.log\([^\n]*(uid|secret)\b/i);
});

test('production control release validates and verifies realtime provisioning',()=>{
  assert.match(workflow,/node --check scripts\/provision-realtime-sfu\.mjs/);
  assert.match(workflow,/Provision Cloudflare Realtime SFU if needed/);
  assert.match(workflow,/Verify Realtime SFU production health/);
});

test('TURN relay key is provisioned once, verified, stored only as secrets and never printed', () => {
  assert.match(source, /calls\/turn_keys/);
  assert.match(source, /credentials\/generate-ice-servers/);
  assert.match(source, /putSecret\('REALTIME_TURN_KEY_ID'/);
  assert.match(source, /putSecret\('REALTIME_TURN_KEY_API_TOKEN'/);
  assert.match(source, /Realtime TURN Worker secrets already exist; preserving current credentials/);
  assert.match(source, /Sessions keep STUN-only fallback/, 'TURN failure never breaks the release');
  assert.doesNotMatch(source, /console\.log\([^\n]*created\.(uid|secret)/);
});

test('TURN secrets are stored after the production release is promoted', () => {
  const turn = workflow.indexOf('Provision Cloudflare Realtime TURN relay if needed');
  const promote = workflow.indexOf('Guarded 0-percent Control candidate then promote');
  const verify = workflow.indexOf('Verify Realtime SFU production health');
  assert.ok(promote > 0 && turn > promote && turn < verify);
  assert.match(source, /process\.argv\.includes\('--turn'\)/);
  assert.match(source, /deleteTurnKey\(created\.uid\)/, 'a key whose secret could not be stored is removed');
});
