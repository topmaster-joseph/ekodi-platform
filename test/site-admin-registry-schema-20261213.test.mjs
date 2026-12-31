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

test('SITE-ADMIN-REGISTRY-003: both EKODI super admins on every site, now and for every new site', () => {
  const sql = read('supabase/migrations/20261225030000_default_super_admins_every_site.sql');
  const rule = read('supabase/migrations/20261206010000_platform_admin_single_rule.sql');
  const pair = "array['topmaster.joseph@gmail.com','joseph@ekodi.kr']";
  assert.ok(sql.includes(pair), 'default pair');
  assert.ok(rule.includes(pair), 'same pair the platform-admin rule already recognises — no widening');
  assert.match(sql, /create trigger tenants_default_site_admins\s+after insert on public\.tenants\s+for each row execute function public\.ekodi_register_default_site_admins\(\)/);
  assert.match(sql, /revoke all on function public\.ekodi_default_site_admin_emails\(\) from public, anon, authenticated;/);
  assert.match(sql, /revoke all on function public\.ekodi_register_default_site_admins\(\) from public, anon, authenticated;/);
  assert.match(sql, /-- Backfill every existing tenant\.[\s\S]*from public\.tenants t\s+cross join unnest\(public\.ekodi_default_site_admin_emails\(\)\)/);
  assert.doesNotMatch(sql.replace(/--.*$/gm, ''), /\b(delete\s+from|truncate|drop\s+(table|column|function))\b/i);
  const sh = read('scripts/deploy-site-admin-registry-schema.sh');
  assert.match(sh, /migrations=\(supabase\/migrations\/20261212233000_site_admin_registry_service_sites\.sql supabase\/migrations\/20261225030000_default_super_admins_every_site\.sql supabase\/migrations\/20261231080000_site_ai_auditor_role\.sql supabase\/migrations\/20261231140000_common_site_admin_tenants\.sql\)/);
  const post = read('scripts/sql/site-admin-registry-postflight.sql');
  for (const k of ['every_tenant_has_both_super_admins', 'default_admin_trigger', 'default_admin_helpers_not_public']) assert.ok(post.includes(`'${k}'`), k);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'), /file==='supabase\/migrations\/20261225030000_default_super_admins_every_site\.sql'/);
});
