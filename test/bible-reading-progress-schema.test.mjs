import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const MIG = 'supabase/migrations/20261228010000_bible_reading_progress.sql';
const PG_URL = process.env.BIBLE_READING_PG_URL || '';

test('bible reading progress schema is additive, private and closed to anonymous callers', () => {
  const sql = read(MIG);
  assert.doesNotMatch(sql, /\b(drop\s+table|truncate|drop\s+column|delete\s+from)\b/i);
  assert.doesNotMatch(sql, /\bto\s+anon\b/i);
  for (const table of ['bible_reading_progress', 'bible_reading_settings']) {
    assert.match(sql, new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY`));
    assert.match(sql, new RegExp(`REVOKE ALL ON public\\.${table} FROM anon, authenticated, service_role`));
  }
  assert.equal((sql.match(/CREATE POLICY/g) || []).length, 6);
  assert.equal((sql.match(/user_id = \(select auth\.uid\(\)\)/g) || []).length, 7);
  assert.doesNotMatch(sql, /GRANT [A-Z, ]*UPDATE[A-Z, ]* ON public\.bible_reading_progress TO authenticated/);
  assert.match(sql, /never used to rate faith/);
});

test('release lane pins the reviewed migration, proves it on PostgreSQL and runs dev before prod', () => {
  const wf = read('.github/workflows/deploy-bible-reading-schema.yml');
  const blob = execFileSync('git', ['hash-object', MIG], { encoding: 'utf8' }).trim();
  assert.ok(wf.includes(blob), 'workflow must pin the current migration blob');
  assert.match(wf, /BIBLE_READING_PG_URL/);
  const dev = wf.indexOf('deploy-bible-reading-schema.sh lxcxwbdwwojjkgybbqii');
  const prod = wf.indexOf('deploy-bible-reading-schema.sh renzehysxirjilvdxacv');
  assert.ok(dev > 0 && prod > dev);
  assert.match(wf, /validate-ekodi-ai-change-orchestration\.mjs" --release/);
  const sh = read('scripts/deploy-bible-reading-schema.sh');
  assert.match(sh, /case "\$project" in lxcxwbdwwojjkgybbqii\|renzehysxirjilvdxacv\)/);
  assert.match(sh, /all\(\.\[\]; \.==true\)/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'), /deploy-bible-reading-schema\.yml\/dispatches/);
});

test('members see and change only their own reading record (real PostgreSQL)', { skip: !PG_URL && 'BIBLE_READING_PG_URL not set' }, () => {
  const psql = (args) => execFileSync('psql', [PG_URL, '-v', 'ON_ERROR_STOP=1', '-qAt', ...args], { encoding: 'utf8' });
  psql(['-c', 'drop schema if exists auth cascade; drop table if exists public.bible_reading_progress, public.bible_reading_settings cascade;']);
  psql(['-f', 'test/fixtures/bible-reading-pg-stub.sql']);
  psql(['-f', MIG]);
  psql(['-f', MIG]); // idempotent
  const out = psql(['-f', 'test/fixtures/bible-reading-pg-scenario.sql']).split('\n').map(s => s.trim()).filter(Boolean);
  assert.ok(out.includes('B_SEES_0'), out.join(','));
  assert.ok(out.includes('A_SEES_2'), out.join(','));
  assert.ok(out.includes('A_MODE_one-year'), out.join(','));
  assert.ok(out.includes('A_AFTER_DELETE_1'), out.join(','));
  assert.throws(() => psql(['-c', "set role authenticated; select set_config('test.uid','22222222-2222-2222-2222-222222222222',false); insert into public.bible_reading_progress(user_id,plan_id,reading_date,column_id) values ('11111111-1111-1111-1111-111111111111','mccheyne','2027-01-02','family-1');"]), /row-level security/);
  assert.throws(() => psql(['-c', "set role anon; select count(*) from public.bible_reading_progress;"]), /permission denied/);
  assert.throws(() => psql(['-c', "set role authenticated; select set_config('test.uid','11111111-1111-1111-1111-111111111111',false); insert into public.bible_reading_progress(plan_id,reading_date,column_id) values ('mccheyne','2027-01-03','family-9');"]), /check constraint/);
  const post = psql(['-f', 'scripts/sql/bible-reading-progress-postflight.sql']).trim();
  const result = JSON.parse(post);
  assert.ok(Object.values(result).every(v => v === true), post);
});

test('postflight proves every privacy property it claims', () => {
  const sql = read('scripts/sql/bible-reading-progress-postflight.sql');
  const keys = [...sql.matchAll(/^\s+'([a-z_]+)',/gm)].map(m => m[1]);
  assert.deepEqual(keys, ['progress_table', 'progress_rls', 'settings_table', 'settings_rls', 'anon_no_select_progress', 'anon_no_select_settings', 'auth_no_update_progress', 'auth_no_delete_settings', 'policies', 'own_rows_only']);
  assert.doesNotMatch(sql, /\b(insert|update|delete)\s+(into|from)?\s*public\./i, 'postflight must stay read-only');
});
