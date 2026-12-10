import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('Control API deploy provisions the personal AI vault key once and never rotates it', async () => {
  const wf = await readFile(new URL('../.github/workflows/deploy-control-api.yml', import.meta.url), 'utf8');
  const prod = wf.match(/if ! printf '%s' "\$mf_names" \| grep -Fq 'USER_AI_CREDENTIAL_ENCRYPTION_KEY'; then\n.*put_secret USER_AI_CREDENTIAL_ENCRYPTION_KEY\b/);
  assert.ok(prod, 'production generates only when the authoritative listing lacks the key');
  assert.ok(wf.indexOf('refusing to generate MOTOR_FESTIVAL_PII_KEY') < wf.indexOf("put_secret USER_AI_CREDENTIAL_ENCRYPTION_KEY"), 'runs after the non-empty listing guard');
  assert.match(wf, /secret put USER_AI_CREDENTIAL_ENCRYPTION_KEY --config wrangler\.api\.staging\.runtime\.toml/);
  assert.equal((wf.match(/secret put USER_AI_CREDENTIAL_ENCRYPTION_KEY/g) || []).length, 1, 'staging in-place put');
  // CONTROL-API-SECRET-STAGE-001: production goes through put_secret (stages on a new version if refused).
  assert.equal((wf.match(/put_secret USER_AI_CREDENTIAL_ENCRYPTION_KEY/g) || []).length, 1, 'production put');
});
