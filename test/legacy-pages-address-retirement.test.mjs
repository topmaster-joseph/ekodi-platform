import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

function run(scenario, args = ['--execute']) {
  const r = spawnSync(process.execPath, ['--import', './test/fixtures/legacy-retirement-fetch-mock.mjs', 'scripts/retire-legacy-pages-address.mjs', ...args], {
    encoding: 'utf8', timeout: 60000,
    env: { ...process.env, EKODI_MOCK_SCENARIO: scenario, CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'acc', EKODI_APPROVED_LEGACY_RETIREMENT: 'LAR-2026-12-04-ekodicommunity', GITHUB_OUTPUT: '' }
  });
  const pick = tag => JSON.parse((r.stdout.match(new RegExp('^' + tag + ' (.*)$', 'm')) || [])[1] || 'null');
  return { ...r, calls: pick('MOCK_CALLS'), state: pick('MOCK_STATE') };
}

test('self-test passes and the ekodicommunity config is valid and owner-approved', () => {
  const r = spawnSync(process.execPath, ['scripts/retire-legacy-pages-address.mjs', '--self-test'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const c = JSON.parse(fs.readFileSync('config/legacy-address-retirements/ekodicommunity.json', 'utf8'));
  assert.equal(c.pagesProject, 'ekodicommunity');
  assert.equal(c.canonical, 'https://ekodi.kr/mission');
  assert.deepEqual(c.redirectHosts, ['ekodi.or.kr', 'www.ekodi.or.kr']);
  assert.equal(c.approval.receipt, 'LAR-2026-12-04-ekodicommunity');
});

test('managed zone: 301 is set and proven before the domain is detached and the project deleted', () => {
  const r = run('managed');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /RETIREMENT VERIFIED/);
  const i = s => r.calls.findIndex(c => c.startsWith(s));
  const put = i('PUT api.cloudflare.com/client/v4/zones/z1/rulesets');
  const proof = r.calls.indexOf('GET ekodi.or.kr/', put);
  const detach = i('DELETE api.cloudflare.com/client/v4/accounts/acc/pages/projects/ekodicommunity/domains/');
  const del = r.calls.indexOf('DELETE api.cloudflare.com/client/v4/accounts/acc/pages/projects/ekodicommunity');
  assert.ok(put >= 0 && put < proof && proof < detach && detach < del, JSON.stringify(r.calls));
  assert.equal(r.state.project, null);
  assert.ok(r.state.rules.some(x => x.ref === 'existing_rule'), 'unrelated redirect rule preserved');
  assert.ok(r.state.dns.some(x => x.type === 'MX'), 'mail DNS preserved');
  assert.ok(r.state.dns.some(x => x.name === 'ekodi.or.kr' && x.type === 'AAAA' && x.proxied), 'legacy CNAME replaced by proxied placeholder');
  assert.ok(r.state.dns.some(x => x.name === 'www.ekodi.or.kr' && x.type === 'AAAA'), 'www placeholder created');
});

test('unmanaged zone: project is kept for a redirect-only deploy, nothing deleted', () => {
  const r = run('unmanaged');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /"mode":"redirect-deploy"/);
  assert.ok(!r.calls.some(c => c.startsWith('DELETE') || c.startsWith('PUT') || c.startsWith('POST')), JSON.stringify(r.calls));
});

test('foreign unproxied DNS blocks before any change; read-only and missing receipt never mutate', () => {
  const blocked = run('blocked');
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /blocked before any change/);
  assert.ok(!blocked.calls.some(c => /^(DELETE|PUT|POST)/.test(c)));
  const ro = run('managed', []);
  assert.equal(ro.status, 0);
  assert.match(ro.stdout, /READ ONLY/);
  assert.ok(!ro.calls.some(c => /^(DELETE|PUT|POST)/.test(c)));
  const noReceipt = spawnSync(process.execPath, ['--import', './test/fixtures/legacy-retirement-fetch-mock.mjs', 'scripts/retire-legacy-pages-address.mjs', '--execute'], {
    encoding: 'utf8', env: { ...process.env, CLOUDFLARE_API_TOKEN: 't', CLOUDFLARE_ACCOUNT_ID: 'acc', EKODI_APPROVED_LEGACY_RETIREMENT: '' } });
  assert.notEqual(noReceipt.status, 0);
  assert.match(noReceipt.stderr, /receipt/);
});
