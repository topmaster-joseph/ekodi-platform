import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { validateProfiles, buildTokenRequest, MAX_TTL_DAYS, PROFILES_PATH, TOKEN_NAME_PREFIX } from '../scripts/ekodi-credential-broker.mjs';

const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const base = async () => JSON.parse(await read(PROFILES_PATH));

test('approved profile list is valid, zone-scoped and least-privilege', async () => {
  const doc = await base();
  assert.deepEqual(validateProfiles(doc), []);
  const discovery = doc.profiles.find(p => p.id === 'cloudflare-discovery-policy');
  assert.deepEqual(discovery.permissions, ['Bot Management Write', 'Zone Read']);
  assert.equal(discovery.zone, 'ekodi.kr');
  assert.equal(discovery.targetSecret, 'CLOUDFLARE_DISCOVERY_POLICY_TOKEN');
  assert.match(discovery.zoneId, /^[a-f0-9]{32}$/);
});

test('broker refuses dangerous profiles', async () => {
  const doc = await base();
  const bad = (patch) => validateProfiles({ ...doc, profiles: [{ ...doc.profiles[0], ...patch }] });
  assert.match(bad({ permissions: ['API Tokens Write'] }).join(), /forbidden permission/);
  assert.match(bad({ permissions: ['Account Settings Write'] }).join(), /forbidden permission/);
  assert.match(bad({ permissions: ['DNS Write'] }).join(), /forbidden permission/);
  assert.match(bad({ ttlDays: MAX_TTL_DAYS + 1 }).join(), /ttlDays/);
  assert.match(bad({ zone: '*' }).join(), /exactly one zone/);
  assert.match(bad({ targetSecret: 'CLOUDFLARE_TOKEN_ISSUER' }).join(), /protected/);
  assert.match(bad({ targetSecret: 'CLOUDFLARE_API_TOKEN' }).join(), /protected/);
  assert.match(bad({ provider: 'aws' }).join(), /only cloudflare/);
  assert.match(bad({ zoneId: 'nope' }).join(), /zoneId/);
  assert.match(validateProfiles({ ...doc, profiles: [doc.profiles[0], doc.profiles[0]] }).join(), /duplicate id/);
});

test('token request is zone-scoped with an expiry and a rotatable name', async () => {
  const [profile] = (await base()).profiles;
  const now = Date.parse('2026-12-06T00:00:00Z');
  const req = buildTokenRequest(profile, { zoneId: 'z'.repeat(32), permissionIds: ['a', 'b'], now });
  assert.equal(req.name, `${TOKEN_NAME_PREFIX}cloudflare-discovery-policy:2026-12-06`);
  assert.deepEqual(Object.keys(req.policies[0].resources), [`com.cloudflare.api.account.zone.${'z'.repeat(32)}`]);
  assert.deepEqual(req.policies[0].permission_groups, [{ id: 'a' }, { id: 'b' }]);
  assert.equal(req.expires_on, '2027-02-04T00:00:00Z');
});

test('broker runs only through orchestrator receipts and never logs the value', async () => {
  const wf = await read('.github/workflows/ekodi-credential-broker.yml');
  assert.match(wf, /if: github\.ref == 'refs\/heads\/main' && github\.event_name == 'workflow_dispatch'/);
  assert.ok(wf.indexOf('Verify orchestrator release intent') < wf.indexOf('EKODI AI Orchestration Gate'));
  assert.ok(wf.indexOf('EKODI AI Orchestration Gate') < wf.indexOf('Issue, verify, store and rotate'));
  const src = await read('scripts/ekodi-credential-broker.mjs');
  assert.match(src, /::add-mask::\$\{value\}/);
  assert.ok(src.indexOf('::add-mask::') < src.indexOf("'secret', 'set'"), 'mask before any further use');
  assert.ok(src.indexOf("'secret', 'set'") < src.indexOf('const stale'), 'revoke previous only after the new secret is stored');
  assert.doesNotMatch(src, /console\.log\([^)]*\bvalue\b(?!\})/);
  const converge = await read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converge, /if\(credentialBrokerTouched\)\{[\s\S]*?ekodi-credential-broker\.yml\/dispatches[\s\S]*?release_branch_ref:branch,release_task_id:taskId/);
  assert.match(converge, /if\(cloudflareDiscoveryTouched&&!credentialBrokerTouched\)\{/);
  assert.match(wf, /issue:[\s\S]*?environment: production[\s\S]*?EKODI_RELEASE_WORKFLOWS_TOKEN/);
  const discovery = await read('.github/workflows/cloudflare-discovery-policy.yml');
  assert.match(discovery, /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_DISCOVERY_POLICY_TOKEN \|\| secrets\.CLOUDFLARE_API_TOKEN \}\}/);
});
