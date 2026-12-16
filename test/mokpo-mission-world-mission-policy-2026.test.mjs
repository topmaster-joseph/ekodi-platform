import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const SQL=fs.readFileSync(new URL('../supabase/migrations/20261210120000_mokpo_mission_world_mission_policy_2026.sql',import.meta.url),'utf8');
const SITE=fs.readFileSync(new URL('../sites/mokpo-presbytery/mission/site.js',import.meta.url),'utf8');
test('seed is additive, idempotent and scoped to mokpo-mission',()=>{
  const code=SQL.split('\n').filter(l=>!l.trim().startsWith('--')).join('\n');
  assert.doesNotMatch(code.replace(/on delete cascade/g,""),/\b(drop|truncate|delete|update|grant)\b/i);
  // only the missing roster table may be created, exactly as 20261105210000 defines it, private by default
  assert.deepEqual(code.match(/create table[^(]+/gi),['create table if not exists public.organization_event_rosters']);
  assert.deepEqual(code.match(/alter table[^;]+/gi),['alter table public.organization_event_rosters enable row level security']);
  assert.match(code,/revoke all on public\.organization_event_rosters from public, anon, authenticated, service_role;/);
  assert.match(SQL,/on conflict \(tenant_id, event_key, seq\) do nothing/);
  assert.match(SQL,/not exists \(select 1 from public\.organization_meetings/);
  assert.equal((SQL.match(/t\.slug = 'mokpo-mission'/g)||[]).length,2);
  assert.match(SQL,/'pck-wm-policy-2026', 1, '선교부', '부장', '김찬구', '목사', '안좌대리교회', 'O'/);
  assert.match(SQL,/2026-12-15 10:30:00\+09/);
});
test('no phone number is stored in the repository',()=>{
  assert.doesNotMatch(SQL,/01[0-9]-?\d{3,4}-?\d{4}/);
  assert.doesNotMatch(SITE,/2549-6632/);
});
test('site reads the public roster masked and the full roster only through the admin RPC',()=>{
  assert.match(SITE,/organization_event_roster_public',\{p_slug:CFG\.slug,p_event:WM_EVENT\}/);
  assert.match(SITE,/authed\('organization_event_roster_admin',\{p_slug:CFG\.slug,p_event:WM_EVENT\}/);
  assert.match(SITE,/r\.phone\|\|r\.phoneMasked/);
  new Function(SITE);
});
test('deploy proof tolerates a database without the roster table',()=>{
  const wf=fs.readFileSync(new URL('../.github/workflows/deploy-space.yml',import.meta.url),'utf8');
  assert.match(wf,/case when to_regclass\('public\.organization_event_rosters'\) is null or to_regclass\('public\.organization_meetings'\) is null then false else/);
  assert.doesNotMatch(wf.replace(/query_to_xml\(\\\$q\\\$[^]*?\\\$q\\\$/g,''),/from public\.organization_event_rosters/);
});
