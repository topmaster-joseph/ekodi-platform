// SITE-ADMIN-REGISTRY-001 (owner decision 2026-12-09, option 1): 주민협의체·희년세상·열린유통 운영공간만 만들고
// 관리자는 등록하지 않는다. 최고관리자만 관리, 위임자는 나중에 이메일만 추가.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MIG = 'supabase/migrations/20261209200000_site_admin_registry_cgmurrc_coops.sql';

test('the migration only adds three customer-site workspaces and registers nobody', () => {
  const sql = read(MIG);
  for (const slug of ['cgmurrc', 'jubilee', 'open']) assert.match(sql, new RegExp(`\\('${slug}', '`));
  assert.match(sql, /where not exists \(select 1 from public\.tenants t where t\.slug = v\.slug\)/);
  assert.equal((sql.match(/'operating_model','customer-site'/g) || []).length, 3);
  const code = sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(code, /site_access_registry|\b(update|delete|drop|truncate|grant)\b/i);
});

test('the protected tenant schema release pins, applies and proves it on dev then prod', () => {
  const wf = read('.github/workflows/deploy-tenant-site-service-schema.yml');
  const blob = execFileSync('git', ['hash-object', MIG], { encoding: 'utf8' }).trim();
  assert.ok(wf.includes(`SITE_REGISTRY_PINNED_BLOB: ${blob}`));
  assert.equal((wf.match(/test "\$\(git hash-object "\$SITE_REGISTRY_MIGRATION"\)" = "\$SITE_REGISTRY_PINNED_BLOB"/g) || []).length, 2);
  const dev = wf.indexOf('query "$DEV_PROJECT" "$SITE_REGISTRY_MIGRATION"'), prod = wf.indexOf('query "$PROD_PROJECT" "$SITE_REGISTRY_MIGRATION"');
  assert.ok(dev > 0 && prod > dev);
  assert.match(wf, /\(select count\(\*\)=3 from public\.tenants where slug in \('cgmurrc','jubilee','open'\) and settings->>'operating_model'='customer-site'\) as site_registry_ready/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'), /file==='supabase\/migrations\/20261209200000_site_admin_registry_cgmurrc_coops\.sql'\|\|/);
});

test('주민협의체 admin joins the logged-in check with a job-scoped grant', () => {
  const wf = read('.github/workflows/ekodi-authenticated-browser-check.yml');
  assert.match(wf, /'\/cgmurrc\/admin\/documents'(, '\/[a-z0-9\/?=-]+')*\]/);
  assert.match(wf, /\/cgmurrc\/admin\*\) site_key=cgmurrc;;/);
  const at = wf.indexOf('/cgmurrc/admin/documents)');
  assert.doesNotMatch(wf.slice(at, wf.indexOf(';;', at)), /"type":"(click|fill|press)"/);
});
