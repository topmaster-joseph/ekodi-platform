import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

test('SITE-ADMIN-REGISTRY-002: only fills blank operating_model, mirrors existing service admins, never deletes', () => {
  const sql = read('supabase/migrations/20261212233000_site_admin_registry_service_sites.sql');
  assert.match(sql, /where t\.slug in \('guro', 'mnubiz'\)\s+and coalesce\(t\.settings->>'operating_model', ''\) = ''/);
  assert.match(sql, /where not exists \(select 1 from public\.tenants t where t\.slug = 'volunteer'\)/);
  assert.match(sql, /if to_regclass\('public\.volunteer_site_admin_grants'\) is null then\s+return;/);
  assert.match(sql, /from public\.volunteer_site_admin_grants g[\s\S]*where g\.status = 'active'/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /\b(delete|truncate|drop|grant|revoke)\b/i);
});

test('SITE-ADMIN-REGISTRY-002 runs only through the receipt-gated lane (dev dry-run first, then production + postflight)', () => {
  const wf = read('.github/workflows/deploy-site-admin-registry-schema.yml');
  assert.match(wf, /environment: production/);
  assert.match(wf, /validate-ekodi-ai-change-orchestration\.mjs" --release/);
  assert.match(wf, /if: github\.event_name == 'workflow_dispatch'/);
  assert.match(wf, /deploy-site-admin-registry-schema\.sh lxcxwbdwwojjkgybbqii[\s\S]*deploy-site-admin-registry-schema\.sh renzehysxirjilvdxacv/);
  const sh = read('scripts/deploy-site-admin-registry-schema.sh');
  assert.match(sh, /echo 'rollback;'/, 'development is a rolled-back dry run');
  assert.match(sh, /site-admin-registry-postflight\.sql true/);
  const converge = read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converge, /if\(siteAdminRegistrySchemaTouched\)\{[\s\S]*deploy-site-admin-registry-schema\.yml\/dispatches/);
  const post = read('scripts/sql/site-admin-registry-postflight.sql');
  for (const k of ['guro_customer_site', 'mnubiz_customer_site', 'volunteer_roster', 'volunteer_mirror']) assert.ok(post.includes(`'${k}'`), k);
});
