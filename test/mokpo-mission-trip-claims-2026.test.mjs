import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const SQL=read('supabase/migrations/20261210180000_mokpo_mission_trip_claims_2026.sql');
const SITE=read('sites/mokpo-presbytery/mission/site.js');
const HTML=read('sites/mokpo-presbytery/mission/index.html');
const WF=read('.github/workflows/deploy-space.yml');
const code=SQL.split('\n').filter(l=>!l.trim().startsWith('--')).join('\n');

test('claims seed is data-only, idempotent, private and scoped to mokpo-mission',()=>{
  assert.doesNotMatch(code,/\b(drop|truncate|delete|update|grant|create|alter)\b/i);
  assert.match(code,/on conflict \(tenant_id, period_label\) do nothing/);
  assert.match(code,/where not exists \(select 1 from public\.organization_finance_entries e/);
  assert.equal((code.match(/slug = 'mokpo-mission'/g)||[]).length,2);
  assert.match(code,/'review', now\(\)/);
  assert.match(code,/v\.ev, true/);
});
test('claim totals match their line items',()=>{
  const sum=k=>[...code.matchAll(new RegExp(`'${k}', '[^']+', (\\d+)::bigint`,'g'))].reduce((a,m)=>a+Number(m[1]),0);
  assert.equal(sum('claim-20261210'),236680);
  assert.equal(sum('claim-20261215'),66300);
  assert.match(code,/2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 236680::bigint/);
  assert.match(code,/2026-12-15 총회세계선교부 정책협의회', date '2026-12-15', 66300::bigint/);
});
test('no card, account or phone number lives in the repository',()=>{
  assert.doesNotMatch(SQL,/01[0-9]-?\d{3,4}-?\d{4}/);
  assert.doesNotMatch(SQL,/\d{4}\*{2,}|61792169|62276703|LC\d{6}/);
});
test('claim categories never collide with budget line keys',()=>{
  assert.match(SITE,/function isClaim\(e\)\{return \/\^claim-\\d\{8\}\$\//);
  for(const k of ['claim-20261210','claim-20261215'])assert.doesNotMatch(k,/^[a-z0-9_]{2,40}$/);
});
test('page has a 정산 menu with per-event tabs, hidden from the accounting lists',()=>{
  assert.equal((HTML.match(/<a href="#claims">정산<\/a>/g)||[]).length,2);
  assert.match(HTML,/<section id="claims">/);
  assert.match(HTML,/\.rp-tabs button\[aria-selected=true\]/);
  assert.match(SITE,/role:'tablist'/);
  assert.match(SITE,/panel\('claims','출장비 정산',kids\)/);
  assert.match(SITE,/budget\(\);claims\(\);meetings\(\)/);
  assert.match(SITE,/allReports\(\)\.filter\(function\(r\)\{return !isClaimReport\(r\);\}\)/);
  assert.match(SITE,/allEntries\(\)\.filter\(function\(e\)\{return !isClaim\(e\);\}\)/);
  assert.match(SITE,/if\(role==='manager'&&admin\)\{\n      var reps2/);
  new Function(SITE);
});
test('deploy applies the seed and proves both claims exist',()=>{
  assert.match(WF,/MOKPO_TRIP_CLAIMS_MIGRATION: supabase\/migrations\/20261210180000_mokpo_mission_trip_claims_2026\.sql/);
  assert.match(WF,/apply_migration "\$MOKPO_TRIP_CLAIMS_MIGRATION"/);
  assert.match(WF,/as mokpo_trip_claims;"/);
  assert.equal((WF.match(/20261210180000_mokpo_mission_trip_claims_2026\.sql'/g)||[]).length,2);
});
