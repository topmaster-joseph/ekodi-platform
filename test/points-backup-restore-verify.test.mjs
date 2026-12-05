import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {countDumpRows,compareCounts,restoredCounts} from '../scripts/points-backup-restore-verify.mjs';

const dump=[
  'SET statement_timeout = 0;',
  'COPY "public"."point_ledger" ("id", "amount") FROM stdin;','1\t5','2\t3','\\.',
  'COPY "public"."point_sites" ("id") FROM stdin;','\\.',
  'COPY public.members (id) FROM stdin;','a','\\.',
].join('\n');

test('dump COPY blocks are counted per table, including empty tables',()=>{
  const c=countDumpRows(dump);
  assert.deepEqual([...c],[['"public"."point_ledger"',2],['"public"."point_sites"',0],['public.members',1]]);
});

test('unterminated COPY block fails closed',()=>{
  assert.throws(()=>countDumpRows('COPY "a"."b" ("x") FROM stdin;\n1'),/DUMP_COPY_BLOCK_UNTERMINATED/);
});

test('any row-count mismatch or missing table is reported',()=>{
  const e=countDumpRows(dump);
  assert.equal(compareCounts(e,new Map(e)).mismatches,0);
  const bad=new Map(e);bad.set('public.members',0);
  assert.equal(compareCounts(e,bad).mismatches,1);
  bad.delete('"public"."point_sites"');
  assert.equal(compareCounts(e,bad).mismatches,2);
  assert.equal(compareCounts(e,new Map(e)).rows,3);
});

test('restore target must be the throwaway local database, never production',()=>{
  for(const url of ['postgresql://postgres.renzehysxirjilvdxacv:x@aws-0.pooler.supabase.com:5432/postgres','']){
    assert.throws(()=>restoredCounts(url,['public.members']),/RESTORE_TARGET_MUST_BE_EPHEMERAL_LOCAL/);
  }
});

test('workflow restores and verifies before upload and cleans up',()=>{
  const wf=readFileSync(new URL('../.github/workflows/points-protected-logical-backup.yml',import.meta.url),'utf8');
  const restore=wf.indexOf('scripts/points-backup-restore-verify.mjs');
  const encrypt=wf.indexOf('POINTS_BACKUP_ENCRYPTED_PATH=');
  assert.ok(restore>0&&encrypt>restore,'restore verification must precede upload');
  assert.match(wf,/supabase stop --no-backup/);
  assert.match(wf,/POINTS_BACKUP_AUTOMATED_RESTORE/);
  assert.doesNotMatch(wf,/upload-artifact/);
});

test('restore failure shows a masked first error line',()=>{
  const wf=readFileSync(new URL('../.github/workflows/points-protected-logical-backup.yml',import.meta.url),'utf8');
  assert.match(wf,/grep -m1 -E 'ERROR:' "\$dir\/restore\.log"/);
  assert.match(wf,/s\/'\[\^'\]\*'\/'…'\/g/);
  assert.match(wf,/case "\$err" in \*data\.sql:\*\)/);
});

test('restore runs as the local stack superuser so roles.sql can alter reserved roles',()=>{
  const wf=readFileSync(new URL('../.github/workflows/points-protected-logical-backup.yml',import.meta.url),'utf8');
  assert.match(wf,/RESTORE_DB_URL='postgresql:\/\/supabase_admin:postgres@127\.0\.0\.1:54322\/postgres'/);
});
