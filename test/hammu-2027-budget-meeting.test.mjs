import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { organizationAdminScript } from '../organization-admin-page.js';

const sql = fs.readFileSync(new URL('../supabase/migrations/20261209120000_hammu_2027_budget_meeting.sql', import.meta.url), 'utf8');
const wf = fs.readFileSync(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
const sumOf = block => [...block.matchAll(/\('[a-z_]+', '[^']+', (\d+), \d+\)/g)].map(m => Number(m[1]));
const section = (start, end) => sql.slice(sql.indexOf(start), sql.indexOf(end, sql.indexOf(start)));

test('2026 budget lines total the reported 51,947,627원 and 2027 draft totals 54,050,000원', () => {
  const y26 = sumOf(section('-- 2026 budget (already', 'on conflict'));
  const y27 = sumOf(section('-- 2027 budget proposal', 'on conflict'));
  assert.equal(y26.reduce((a, b) => a + b, 0), 51947627);
  assert.equal(y27.length, 17);
  assert.equal(y27.reduce((a, b) => a + b, 0), 54050000);
  assert.match(sql, /'2026', 51947627, '2027', 54050000/);
});

test('settlement ledger summary reconciles: 6,347,627 + 46,702,559 - 46,016,160 = 7,034,026', () => {
  const rows = [...section('rows(entry_type', 'insert into public.organization_finance_entries').matchAll(/\('(income|expense)', '[a-z_]+', '[^']+', (\d+)\)/g)];
  const tot = t => rows.filter(r => r[1] === t).reduce((a, r) => a + Number(r[2]), 0);
  assert.equal(tot('income'), 46702559);
  assert.equal(tot('expense'), 46016160);
  assert.equal(6347627 + tot('income') - tot('expense'), 7034026);
  assert.match(sql, /6347627, 46702559, 46016160, 7034026/);
  assert.match(sql, /'review'\s*\nfrom t on conflict/, 'settlement stays unpublished until an operator publishes it');
});

test('church dues plan: 24 churches, 1,443 baptized, 47,000,000원 assigned', () => {
  const json = JSON.parse(sql.match(/coalesce\(settings #> '\{dues_allocations,2027\}', '(\[.*?\])'::jsonb\)/s)[1].replace(/''/g, "'"));
  assert.equal(json.length, 24);
  assert.equal(json.reduce((a, x) => a + x.baptized, 0), 1443);
  assert.equal(json.reduce((a, x) => a + x.prev, 0), 45600000);
  assert.equal(json.reduce((a, x) => a + x.presbytery, 0), 33372000);
  assert.equal(json.reduce((a, x) => a + x.assigned, 0), 47000000);
  for (const x of json) assert.equal(x.diff, x.assigned - x.presbytery, x.church);
});

test('migration is additive, idempotent and keeps dues private to managers', () => {
  assert.doesNotMatch(sql, /\b(drop|truncate)\b|delete\s+from/i);
  assert.match(sql, /'duesAllocations', coalesce\(v_settings #> array\['dues_allocations', p_year::text\]/);
  assert.equal((sql.match(/organization_can_manage\(v_tenant\)/g) || []).length, 1);
  assert.match(sql, /revoke all on function public\.organization_budget_snapshot\(text,integer\) from public, anon/);
  assert.equal((sql.match(/on conflict \(tenant_id, fiscal_year, line_key\) do nothing/g) || []).length, 2);
  assert.match(sql, /where not exists \(select 1 from public\.organization_meetings/);
});

test('space deploy applies the migration once and proves it afterwards', () => {
  assert.match(wf, /HAMMU_2027_BUDGET_MIGRATION: supabase\/migrations\/20261209120000_hammu_2027_budget_meeting\.sql/);
  assert.match(wf, /as hammu_2027_budget,/);
  assert.match(wf, /apply_migration "\$HAMMU_2027_BUDGET_MIGRATION"/);
  assert.match(wf, /'"hammu_2027_budget":true'/);
});

test('admin budget screen renders the church dues table', async () => {
  const js = await (await organizationAdminScript()).text();
  assert.match(js, /교회별 상회비 배정/);
  assert.match(js, /duesAllocations/);
});

test('2027 approval follow-up: owner-confirmed 12/8 date, draft-only approval, applied once', () => {
  const ap = fs.readFileSync(new URL('../supabase/migrations/20261209170000_hammu_2027_budget_approve.sql', import.meta.url), 'utf8');
  assert.doesNotMatch(ap, /\b(drop|truncate)\b|delete\s+from/i);
  assert.match(ap, /fiscal_year = 2027 and status = 'draft'/);
  assert.match(ap, /set held_at = '2026-12-08 00:00:00\+09'/);
  assert.match(ap, /budget_over_target/);
  assert.match(wf, /'"hammu_2027_budget_approved":true'/);
  assert.match(wf, /apply_migration "\$HAMMU_2027_BUDGET_APPROVE_MIGRATION"/);
});
