import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const sql = readFileSync(new URL('../supabase/migrations/20261210010000_church_service_registry.sql', import.meta.url), 'utf8');
const published = JSON.parse(readFileSync(new URL('../sites/mokpo-presbytery/data/churches.json', import.meta.url), 'utf8'));
const wf = readFileSync(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');

test('seed is exactly the publicly released 함무시찰 list, names only', () => {
  const seeded = [...sql.matchAll(/^\s+\((\d+), '([^']+)교회', '(draft|existing_ekodi_site)', (null|'[^']+')\)/gm)].map((m) => m[2]);
  assert.deepEqual(seeded, published['함무']);
  assert.match(sql, /https:\/\/ekodi\.kr\/mokpo-presbytery\/#churches/);
  assert.match(sql, /\('?\d+'?, '에코디교회', 'existing_ekodi_site', 'https:\/\/ekodi\.kr\/church'\)/);
  for (const col of ['address', 'pastor_name', 'denomination_detail']) assert.match(sql, new RegExp(`^\\s+${col} text,`, 'm'), `${col} stays unverified`);
});

test('no private slug is written in the public repository; the database generates them', () => {
  assert.doesNotMatch(sql.replace(/check \(private_slug[^\n]*/g, ''), /'ch-[a-z0-9]{10}'/);
  assert.match(sql, /private_slug text not null unique default church_service\.new_private_slug\(\)/);
  assert.match(sql, /'abcdefghijkmnpqrstuvwxyz23456789'/);
});

test('registry is closed: RLS, no grants, admin-checked RPC without slugs', () => {
  assert.match(sql, /alter table church_service\.registry enable row level security/);
  assert.match(sql, /revoke all on table church_service\.registry from public, anon, authenticated, service_role/);
  assert.match(sql, /revoke all on schema church_service from public, anon, authenticated/);
  assert.doesNotMatch(sql, /create policy/i);
  const rpc = sql.slice(sql.indexOf('create or replace function public.church_service_registry_list'));
  assert.match(rpc, /if not public\.homepage_subscription_is_admin\(\) then return/);
  assert.doesNotMatch(rpc.slice(0, rpc.indexOf('revoke')), /private_slug/);
  assert.doesNotMatch(sql, /to anon/);
});

test('promoted by the space lane DEV before PROD with a proof query', () => {
  const dev = wf.indexOf('apply_dev_migration "supabase/migrations/20261210010000_church_service_registry.sql"');
  const prod = wf.indexOf('apply_migration "supabase/migrations/20261210010000_church_service_registry.sql"');
  assert.ok(dev > 0 && prod > dev);
  assert.equal((wf.match(/"registry_ready":true/g) || []).length, 2);
});
