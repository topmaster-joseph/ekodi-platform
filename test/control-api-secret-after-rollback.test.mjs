import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const workflow=fs.readFileSync(new URL('../.github/workflows/deploy-control-api.yml',import.meta.url),'utf8');
const step=workflow.slice(workflow.indexOf('- name: Provision SeonamMedi hourly crawl dispatch token'),workflow.indexOf('- name: Record configured AI providers'));

// A rolled-back guarded candidate leaves the latest Worker version undeployed; Cloudflare then
// refuses `secret put`. The always-run token step must not block every later production deploy.
test('SeonamMedi token provisioning survives an undeployed latest Worker version',()=>{
  assert.match(step,/secret put SEONAMMEDI_DISPATCH_TOKEN --config wrangler\.api\.toml >\/dev\/null 2>\/tmp\/seonammedi-secret\.err; then/);
  assert.match(step,/versions secret put SEONAMMEDI_DISPATCH_TOKEN --config wrangler\.api\.toml/);
  assert.ok(step.indexOf('versions secret put')>step.indexOf('else'),'fallback only after the in-place edit fails');
  assert.doesNotMatch(step,/echo "\$SEONAMMEDI_DISPATCH_TOKEN"|cat \/tmp\/seonammedi-secret\.err/,'never print the token or raw errors');
  // The guarded release still runs after this step and promotes the staged version.
  assert.ok(workflow.indexOf('Guarded 0-percent Control candidate then promote')>workflow.indexOf('Provision SeonamMedi hourly crawl dispatch token'));
});

// CONTROL-API-SECRET-STAGE-001 (2026-12-10): the same refusal aborted the Mail/credential step
// (e.g. runs 48529400487, 48533929007) and left the platform undeployed. Every in-place production
// secret edit in that step now goes through put_secret, which stages on a new version instead.
const mailStep=workflow.slice(workflow.indexOf('- name: Provision isolated Mail OAuth and credential secrets'),workflow.indexOf('- name: Provision SeonamMedi hourly crawl dispatch token'));
test('credential step stages secrets on a new version when the latest Worker version is not deployed',()=>{
  assert.match(mailStep,/put_secret\(\) \{/);
  assert.match(mailStep,/grep -Fq "isn't currently deployed" "\$err"/);
  assert.match(mailStep,/versions secret put "\$name" --config wrangler\.api\.toml/);
  const direct=mailStep.split('\n').filter(line=>/ secret put \w+ --config wrangler\.api\.toml/.test(line)&&!/versions secret put/.test(line));
  assert.deepEqual(direct,[],'no in-place production secret put outside put_secret');
  for(const name of ['MAIL_GOOGLE_CLIENT_SECRET','VWORLD_API_KEY','INSURANCE_INTERNAL_TOKEN','MAIL_CREDENTIAL_KEY','NOTIFICATION_VAPID_PRIVATE_JWK','NOTIFICATION_VAPID_PUBLIC_KEY','MOTOR_FESTIVAL_PII_KEY','MOKPO_MISSION_PII_KEY','USER_AI_CREDENTIAL_ENCRYPTION_KEY'])
    assert.match(mailStep,new RegExp(`put_secret ${name}\\b`),name);
  assert.doesNotMatch(mailStep,/cat "\$err"|echo "\$value"/,'never print secret values or raw errors');
  assert.ok(workflow.indexOf('Guarded 0-percent Control candidate then promote')>workflow.indexOf('Provision isolated Mail OAuth and credential secrets'));
});
