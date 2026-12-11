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

// CREDENTIAL-AUTO-ROTATE-20261208
import { rotationPlan, RENEW_BEFORE_DAYS } from '../scripts/ekodi-credential-broker.mjs';

test('rotation plan marks missing or soon-expiring keys as due', () => {
  const now = Date.parse('2026-12-08T00:00:00Z');
  const profiles = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  const tokens = [
    { name: 'ekodi-broker:a:2026-12-07', expires_on: '2027-02-05T00:00:00Z', status: 'active' },
    { name: 'ekodi-broker:b:2026-10-01', expires_on: '2026-12-20T00:00:00Z', status: 'active' },
    { name: 'ekodi-broker:c:2026-01-01', expires_on: '2026-03-01T00:00:00Z', status: 'expired' },
    { name: 'someone-else', expires_on: '2026-12-09T00:00:00Z' },
  ];
  assert.deepEqual(rotationPlan(profiles, tokens, now), [
    { id: 'a', daysLeft: 59, due: false },
    { id: 'b', daysLeft: 12, due: true },
    { id: 'c', daysLeft: null, due: true },
  ]);
  assert.equal(RENEW_BEFORE_DAYS, 14);
});

test('scheduled run only checks and requests rotation through a PR', async () => {
  const wf = await read('.github/workflows/ekodi-credential-broker.yml');
  assert.match(wf, /schedule:\s*\n\s*- cron: '17 0 \* \* 1'/);
  const check = wf.slice(wf.indexOf('  rotation-check:'));
  assert.match(check, /if: github\.event_name == 'schedule' && github\.ref == 'refs\/heads\/main'/);
  assert.match(check, /--check-due/);
  // PR 은 REST 로 연다(EKODI-PR-REST-001). gh pr create 는 GraphQL 을 쓰고
  // EKODI 토큰으로는 접근할 수 없어, 브랜치만 올라가고 PR 은 열리지 않았다.
  assert.match(check, /bash scripts\/open-pr-rest\.sh main/);
  assert.doesNotMatch(check.replace(/#.*$/gm, ''), /\bgh\s+pr\s+create\b/);
  assert.doesNotMatch(check, /secret', 'set'|gh secret set|node scripts\/ekodi-credential-broker\.mjs\s*$/m);
  const issue = wf.slice(wf.indexOf('  issue:'), wf.indexOf('  rotation-check:'));
  assert.match(issue, /github\.event_name == 'workflow_dispatch'/);
  const src = await read('scripts/ekodi-credential-broker.mjs');
  const checkDue = src.slice(src.indexOf("argv.includes('--check-due')"), src.indexOf("argv.includes('--check-due')") + 1400);
  assert.doesNotMatch(checkDue, /method: 'POST'|method: 'DELETE'|gh', \['secret'/);
});
