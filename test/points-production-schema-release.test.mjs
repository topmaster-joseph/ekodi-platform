import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {releaseMigrations,buildPlan,LEDGER_COUNT_SQL} from '../scripts/points-production-schema-release.mjs';
import {pointMigrations} from '../scripts/verify-points-release-readiness.mjs';

const dir=new URL('../supabase/migrations/',import.meta.url).pathname;
const wf=readFileSync(new URL('../.github/workflows/points-production-schema-release.yml',import.meta.url),'utf8');

test('release plan covers exactly the readiness-gate migrations in source order',()=>{
  const files=readdirSync(dir);
  const plan=releaseMigrations(files);
  assert.deepEqual(plan.map(m=>m.name),pointMigrations(files));
  const versions=plan.map(m=>m.version);
  assert.deepEqual(versions,[...versions].sort());
});

test('plan is one script with every migration followed by its ledger row, no transaction control',()=>{
  const sql=buildPlan(dir);
  const plan=releaseMigrations(readdirSync(dir));
  assert.equal((sql.match(/INSERT INTO supabase_migrations\.schema_migrations/g)||[]).length,plan.length);
  let at=0;
  for(const m of plan){const i=sql.indexOf(`-- ${m.file}`,at);assert.ok(i>=at,m.file);at=i;}
  assert.doesNotMatch(sql,/^\s*(begin|commit|rollback)\s*;/im);
  assert.throws(()=>buildPlan(dir,()=> 'BEGIN;\nselect 1;'),/TRANSACTION_CONTROL_IN_/);
});

test('ledger count uses the readiness gate name patterns',()=>{
  assert.match(LEDGER_COUNT_SQL,/^select count\(\*\) from \(select version,name\s+from supabase_migrations\.schema_migrations/);
});

test('workflow is manual, production-gated, owner-approved, backup-gated, single transaction',()=>{
  assert.match(wf,/^on:\n  workflow_dispatch:/m);
  assert.doesNotMatch(wf,/^\s+(push|pull_request|schedule):/m);
  assert.match(wf,/environment: production/);
  assert.match(wf,/test "\$OWNER_APPROVAL" = OWNER_APPROVED_SINGLE/);
  assert.match(wf,/BACKUP_RUN_TOO_OLD/);
  assert.match(wf,/"automated_restore_verified":true/);
  assert.match(wf,/test "\$before" -lt "\$expected"/);
  assert.match(wf,/test "\$\(\(before \+ pending\)\)" = "\$expected"/);
  assert.match(wf,/--single-transaction -v ON_ERROR_STOP=1/);
  assert.match(wf,/test "\$after" = "\$expected"/);
  assert.doesNotMatch(wf,/upload-artifact|functions deploy|points-api deploy/);
});

test('inline node gate has no single quotes that would end the shell string',()=>{
  const block=wf.slice(wf.indexOf("node -e '")+9,wf.indexOf("' \"$run\""));
  assert.ok(block.length>100);
  assert.doesNotMatch(block,/'/);
  assert.match(wf,/--log > \/tmp\/backup-run\.log/);
});

test('follow-up release plans only migrations missing from the ledger',()=>{
  const all=releaseMigrations(readdirSync(dir));
  const applied=new Set(all.slice(0,-1).map(m=>m.version));
  const sql=buildPlan(dir,undefined,applied);
  assert.equal((sql.match(/INSERT INTO supabase_migrations\.schema_migrations/g)||[]).length,1);
  assert.match(sql,new RegExp(all.at(-1).file));
  assert.match(sql,/ekodi_points_active_credit_bounded/);
});
