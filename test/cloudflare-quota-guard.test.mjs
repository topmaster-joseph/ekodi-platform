import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  assertProductionAccountBoundary,
  classifyQuotaState,
  detectWorkersPaidPlan,
  cloudflareUsageWindow,
  isQuotaCircuitBreak
} from '../scripts/cloudflare-quota-guard-lib.mjs';

test('quota states enforce 70 percent warning and 90 percent protection', () => {
  assert.equal(classifyQuotaState({ requests: 69999, limit: 100000, warningRatio: 0.7, protectRatio: 0.9 }).state, 'normal');
  assert.equal(classifyQuotaState({ requests: 70000, limit: 100000, warningRatio: 0.7, protectRatio: 0.9 }).state, 'warning');
  assert.equal(classifyQuotaState({ requests: 90000, limit: 100000, warningRatio: 0.7, protectRatio: 0.9 }).state, 'protect');
  const exhausted = classifyQuotaState({ requests: 100000, limit: 100000, warningRatio: 0.7, protectRatio: 0.9 });
  assert.equal(exhausted.state, 'exhausted');
  assert.equal(exhausted.skipNonessential, true);
});

test('Workers Paid detection is conservative and usage windows switch from day to month', () => {
  assert.equal(detectWorkersPaidPlan([{
    state:'Paid',
    rate_plan:{public_name:'Workers Paid',sets:['workers']}
  }]), true);
  assert.equal(detectWorkersPaidPlan([{
    state:'Paid',
    rate_plan:{public_name:'Workers Free',sets:['workers']}
  }]), false);
  assert.equal(detectWorkersPaidPlan([]), false);

  const now=new Date('2026-09-28T02:00:00.000Z');
  const free=cloudflareUsageWindow({paid:false,now});
  const paid=cloudflareUsageWindow({paid:true,now});
  assert.equal(free.periodKind,'day');
  assert.equal(free.start,'2026-09-28T00:00:00.000Z');
  assert.equal(paid.periodKind,'month');
  assert.equal(paid.start,'2026-09-01T00:00:00.000Z');
});

test('production account cannot resolve to development account', () => {
  assert.throws(() => assertProductionAccountBoundary({
    productionAccountId: 'dev-account',
    developmentAccountId: 'dev-account',
    knownDevelopmentAccountIds: []
  }), /must differ/);
  assert.throws(() => assertProductionAccountBoundary({
    productionAccountId: 'known-dev',
    developmentAccountId: '',
    knownDevelopmentAccountIds: ['known-dev']
  }), /known Development/);
  assert.equal(assertProductionAccountBoundary({
    productionAccountId: 'prod',
    developmentAccountId: 'dev',
    knownDevelopmentAccountIds: ['known-dev']
  }), 'prod');
});

test('429 and Cloudflare Error 1027 open the circuit breaker', () => {
  const config = {
    statuses: [429],
    bodyMarkers: ['Error 1027', 'temporarily rate limited']
  };
  assert.equal(isQuotaCircuitBreak({ status: 429, body: '', config }), true);
  assert.equal(isQuotaCircuitBreak({ status: 200, body: 'Error 1027', config }), true);
  assert.equal(isQuotaCircuitBreak({ status: 503, body: 'temporarily rate limited', config }), true);
  assert.equal(isQuotaCircuitBreak({ status: 500, body: 'ordinary failure', config }), false);
});

test('production verification is consolidated into one post-deploy canary', async () => {
  const productionGate = await readFile(new URL('../.github/workflows/production-gate.yml', import.meta.url), 'utf8');
  const reliability = await readFile(new URL('../.github/workflows/reliability-validation.yml', import.meta.url), 'utf8');
  assert.match(productionGate, /workflow_run:/);
  assert.match(productionGate, /Run one quota-aware post-deploy canary/);
  assert.doesNotMatch(productionGate, /cron:/);
  assert.doesNotMatch(reliability, /production-synthetic:/);
  assert.doesNotMatch(reliability, /workflow_run:/);
});

test('production probe loops fail fast on quota circuit and deep E2E remains push-disabled', async () => {
  const [shellVerify, churchOwnership, adminRetry, adminAuthenticated, adminUi, adminAuthenticatedUi, productionGate] = await Promise.all([
    readFile(new URL('../scripts/verify-ekodi-shell-live.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/ensure-church-route-ownership.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/admin-authenticated-e2e-retry.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/admin-authenticated-e2e.yml', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/verify-admin-production-ui-e2e.yml', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/verify-admin-authenticated-production-e2e.yml', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/production-gate.yml', import.meta.url), 'utf8'),
  ]);

  assert.match(shellVerify, /One essential probe owns the quota decision/);
  assert.match(shellVerify, /isQuotaCircuitBreak/);
  assert.match(shellVerify, /stopping live verification without retries or fan-out/);
  assert.match(churchOwnership, /CF-QUOTA-001 circuit open/);
  assert.match(churchOwnership, /no retry/);
  assert.match(adminRetry, /throwIfQuotaCircuit/);
  assert.match(adminRetry, /CF-QUOTA-001 circuit open/);

  for (const workflow of [adminAuthenticated, adminAuthenticatedUi]) {
    assert.match(workflow, /on:\n  workflow_dispatch:/);
    assert.doesNotMatch(workflow, /\n  push:/);
  }
  assert.match(adminUi, /on:\n  workflow_call:\n  workflow_dispatch:/);
  assert.doesNotMatch(adminUi, /\n  push:/);
  for (const workflow of [adminAuthenticated, adminAuthenticatedUi]) {
    assert.match(workflow, /https:\/\/ekodi\.kr\/api\/session/);
    assert.doesNotMatch(workflow, /curl[^\n]*--retry[^\n]*api\/session/);
  }

  assert.match(productionGate, /workflow_run:/);
  assert.match(productionGate, /Run one quota-aware post-deploy canary/);
});

test('Shared Site release and Mission E2E obey the same production quota budget without duplicate full-menu probes', async () => {
  const [shared,mission] = await Promise.all([
    readFile(new URL('../.github/workflows/deploy-site-core.yml', import.meta.url), 'utf8'),
    readFile(new URL('../.github/workflows/verify-ekodimission-admin-production-e2e.yml', import.meta.url), 'utf8')
  ]);
  assert.doesNotMatch(shared, /\n\s*admin-authenticated-e2e:\s*\n/);
  assert.match(shared, /Read Production Cloudflare quota Source of Truth/);
  assert.match(shared, /cloudflare-production-budget\.mjs/);
  assert.match(shared, /Resolve four-layer deployment continuity/);
  assert.match(shared, /steps\.continuity\.outputs\.release_action == 'prepare-and-hold'/);
  assert.match(shared, /Cloudflare Workers runtime quota is exhausted/);
  assert.match(shared, /steps\.quota\.outputs\.skip_nonessential != 'true'/);
  assert.match(shared, /schedule:\s*\n(?:\s*#[^\n]*\n)*\s*- cron: '17 0-5 \* \* \*'/);
  assert.match(shared, /scheduled_release_gate:/);
  assert.match(shared, /gh run list -R "\$GITHUB_REPOSITORY" --workflow deploy-site-core\.yml --branch main/);
  assert.match(shared, /gh run view "\$candidate_id" -R "\$GITHUB_REPOSITORY" --json jobs/);
  assert.match(shared, /select\(\.name == "deploy"\)/);
  assert.match(shared, /prior_deploy_conclusion="\$deploy_conclusion"/);
  assert.match(shared, /reason=no-meaningful-prior-release/);
  assert.match(shared, /reason=latest-meaningful-release-succeeded/);
  assert.match(shared, /gh run view "\$prior_id" -R "\$GITHUB_REPOSITORY" --log-failed/);
  assert.match(shared, /Cloudflare Workers runtime quota is exhausted\\\. EKODI completed CI, staging and immutable artifact continuity/);
  assert.match(shared, /reason=quota-reset-retry/);
  assert.match(shared, /reason=non-quota-failure-requires-review/);
  assert.match(shared, /if: needs\.scheduled_release_gate\.outputs\.proceed == 'true'/);
  assert.doesNotMatch(mission, /schedule:/);
  assert.match(mission, /workflow_run:/);
  assert.match(mission, /cloudflare-production-budget\.mjs/);
  assert.match(mission, /skip_nonessential != 'true'/);
});

test('Admin entry stays Worker-first while Admin static modules remain asset-first', async () => {
  const [wrangler, build, headers] = await Promise.all([
    readFile(new URL('../wrangler.site.toml', import.meta.url), 'utf8'),
    readFile(new URL('../scripts/build.mjs', import.meta.url), 'utf8'),
    readFile(new URL('../_headers', import.meta.url), 'utf8')
  ]);
  for (const securityCritical of ['/auth-bootstrap.js','/auth-router.js']) {
    assert.equal(wrangler.includes(`"${securityCritical}"`), true, `${securityCritical} must remain Worker-first`);
  }
  for (const adminEntry of ['/admin','/admin/*']) {
    assert.equal(wrangler.includes(`"${adminEntry}"`), true, `${adminEntry} must remain Worker-first for canonical URL and security policy`);
  }
  for (const forbiddenExclusion of ['!/admin','!/admin/']) {
    assert.equal(wrangler.includes(`"${forbiddenExclusion}"`), false, `${forbiddenExclusion} must not bypass Worker invocation`);
  }
  for (const assetFirst of ['!/admin/*.js','!/admin/*.css']) {
    assert.equal(wrangler.includes(`"${assetFirst}"`), true, `${assetFirst} should remain asset-first`);
  }
  const routeLine = wrangler.split('\n').find(line => line.trim().startsWith('run_worker_first =')) || '';
  assert.ok((routeLine.match(/"/g) || []).length / 2 <= 100, 'Cloudflare run_worker_first entries must stay within the 100-entry limit');
  assert.match(build, /adminStaticMirrorDir/);
  assert.match(build, /admin-shell\.html/);
  assert.match(headers, /\/admin\/\*[\s\S]*Content-Security-Policy:[\s\S]*Cache-Control: no-store/);
  for (const ordinaryStatic of ['/styles.css', '/homepage-ambient.css', '/mall.css']) {
    assert.equal(wrangler.includes(`"${ordinaryStatic}"`), false, `${ordinaryStatic} should use Static Assets asset-first delivery`);
  }
});

test('production budget exposes adaptive infrastructure outputs without changing billing automatically',async()=>{
  const source=await readFile('scripts/cloudflare-production-budget.mjs','utf8');
  assert.match(source,/buildAdaptiveInfrastructureDecision/);
  assert.match(source,/adaptive_mode/);
  assert.match(source,/adaptive_burn_rate/);
  assert.match(source,/adaptive\.blockNonessential/);
  assert.match(source,/automaticPurchase:\s*false/);
});
