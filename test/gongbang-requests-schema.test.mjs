import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const MIG = 'supabase/migrations/20261208090000_gongbang_requests.sql';

test('gongbang schema is additive, RLS-on and closed to anonymous callers', () => {
  const sql = read(MIG);
  assert.doesNotMatch(sql, /\b(drop\s+table|truncate|drop\s+column)\b/i);
  assert.doesNotMatch(sql, /\bto\s+anon\b/i);
  for(const table of ['gongbang_requests', 'gongbang_partner_applications']){
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`));
    assert.match(sql, new RegExp(`REVOKE ALL ON public\\.${table} FROM anon, authenticated, service_role`));
  }
  assert.equal((sql.match(/CREATE POLICY/g) || []).length, 6);
  assert.match(sql, /owner_id = \(select auth\.uid\(\)\) AND status = 'received' AND staff_note = ''/);
  assert.match(sql, /EKODI_GONGBANG_DAILY_LIMIT/);
  assert.match(sql, /EKODI_GONGBANG_ADMIN_REQUIRED/);
  assert.doesNotMatch(sql, /GRANT (UPDATE|DELETE) ON public\.gongbang_requests TO authenticated/); // column-scoped only
  assert.match(sql, /GRANT UPDATE \(status, staff_note, updated_at\) ON public\.gongbang_requests TO authenticated/);
});

test('release lane pins the reviewed migration and runs dev before prod', () => {
  const wf = read('.github/workflows/deploy-gongbang-requests-schema.yml');
  const blob = execFileSync('git', ['hash-object', MIG], { encoding:'utf8' }).trim();
  assert.ok(wf.includes(blob), 'workflow must pin the current migration blob');
  const dev = wf.indexOf('deploy-gongbang-requests-schema.sh lxcxwbdwwojjkgybbqii');
  const prod = wf.indexOf('deploy-gongbang-requests-schema.sh renzehysxirjilvdxacv');
  assert.ok(dev > 0 && prod > dev);
  assert.match(wf, /validate-ekodi-ai-change-orchestration\.mjs" --release/);
  const sh = read('scripts/deploy-gongbang-requests-schema.sh');
  assert.match(sh, /case "\$project" in lxcxwbdwwojjkgybbqii\|renzehysxirjilvdxacv\)/);
  assert.match(sh, /all\(\.\[\]; \.==true\)/);
  const converge = read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converge, /deploy-gongbang-requests-schema\.yml\/dispatches/);
});
