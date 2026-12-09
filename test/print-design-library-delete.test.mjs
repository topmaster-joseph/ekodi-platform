import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const MIG='supabase/migrations/20261207223000_print_design_library_owner_delete.sql';
const sql=read(MIG),pre=read('scripts/sql/print-intake-design-library-delete-preflight.sql'),post=read('scripts/sql/print-intake-design-library-delete-postflight.sql');
const js=read('print-studio/design-library.js'),html=read('print-studio/index.html'),wf=read('.github/workflows/deploy-print-intake-schema.yml');

test('owner delete migration: DELETE only, owner-only row and file, no admin bypass, no update/anon grant',()=>{
  assert.match(sql,/GRANT DELETE ON public\.print_design_library TO authenticated;/);
  assert.match(sql,/CREATE POLICY print_design_library_owner_delete ON public\.print_design_library FOR DELETE TO authenticated\s+USING \(owner_id = \(SELECT auth\.uid\(\)\)\);/);
  const file=sql.slice(sql.indexOf('CREATE POLICY print_design_storage_owner_delete'));
  assert.match(file,/FOR DELETE TO authenticated[\s\S]*bucket_id = 'ekodi-print-designs'[\s\S]*\(storage\.foldername\(name\)\)\[1\] = \(SELECT auth\.uid\(\)\)::text[\s\S]*EXISTS/);
  assert.doesNotMatch(sql,/is_platform_admin|GRANT\s+(ALL|UPDATE|INSERT)|TO anon|DROP\s+(TABLE|COLUMN)|TRUNCATE/i);
});

test('probes are read-only; older proofs no longer forbid DELETE but still forbid UPDATE',()=>{
  for(const q of [pre,post])assert.doesNotMatch(q.replace(/'[^']*'/g,"''").replace(/--.*$/gm,''),/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|GRANT|REVOKE)\b/i);
  for(const k of ['owner_delete_grant','anon_denied','row_owner_only','file_owner_only','private_bucket'])assert.match(post,new RegExp('AS '+k+'\\b'));
  const legacy=read('scripts/sql/print-intake-design-library-postflight.sql'),members=read('scripts/sql/print-intake-design-library-members-postflight.sql');
  assert.doesNotMatch(legacy+members,/'DELETE'\)/);
  assert.match(legacy,/NOT has_table_privilege\('authenticated','public\.print_design_library','UPDATE'\)/);
  assert.match(members,/NOT has_table_privilege\('authenticated','public\.print_design_library','UPDATE'\) AS no_update,/);
});

test('guarded lane pins the blob and applies development before production',()=>{
  const pin=wf.match(/PINNED_DELETE_BLOB: ([a-f0-9]{40})/)[1];
  assert.equal(execFileSync('git',['hash-object',MIG],{cwd:new URL('..',import.meta.url)}).toString().trim(),pin);
  const step=wf.slice(wf.indexOf('Guarded owner delete for the design library'));
  assert.match(step,/for project in "\$DEV_PROJECT" "\$PROD_PROJECT"[\s\S]*DELETE_PREFLIGHT" true[\s\S]*DELETE_MIGRATION" false[\s\S]*DELETE_POSTFLIGHT" true/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'),/20261207223000_print_design_library_owner_delete\.sql/);
});

test('UI deletes file first, proves it is gone, then deletes the owner row after an explicit confirm',()=>{
  assert.match(html,/<button type="button" id="printDesignDelete" class="danger">선택 시안 삭제<\/button>/);
  const fn=js.slice(js.indexOf("$('printDesignDelete')"));
  const confirmAt=fn.indexOf('confirm('),fileAt=fn.indexOf("'/storage/v1/object/ekodi-print-designs',{method:'DELETE'"),probeAt=fn.indexOf("'/storage/v1/object/authenticated/ekodi-print-designs/'+p"),rowAt=fn.indexOf("'/rest/v1/print_design_library?id=eq.'");
  assert.ok(confirmAt>0&&confirmAt<fileAt&&fileAt<probeAt&&probeAt<rowAt,'confirm → file → proof → row');
  assert.match(fn,/&owner_id=eq\.'\+encodeURIComponent\(a\.id\)/);
  assert.match(fn,/\(await res\.json\(\)\)\.length!==1\)throw Error\('delete_row'\)/);
  assert.match(fn,/const p=path\(row,a\)/,'path() rejects rows not owned by the session');
});

test('hub (/print/designs/) detail offers owner delete with the same safe order',()=>{
  const hub=read('print-studio/hub.js');
  const fn=hub.slice(hub.indexOf('async function deleteDesign'),hub.indexOf('async function designBlob'));
  const fileAt=fn.indexOf("'/storage/v1/object/ekodi-print-designs',{method:'DELETE'"),probeAt=fn.indexOf("'/storage/v1/object/authenticated/ekodi-print-designs/'+p"),rowAt=fn.indexOf("'/rest/v1/print_design_library?id=eq.'");
  assert.ok(fileAt>0&&fileAt<probeAt&&probeAt<rowAt);
  assert.match(fn,/const p=designPath\(a,row\)/);
  assert.match(fn,/&owner_id=eq\.'\+encodeURIComponent\(a\.id\)/);
  assert.match(hub,/if\(!window\.confirm\('「'\+titleOf\(row\)/);
  assert.match(hub,/grid,remove,el\('div',\{class:'hub-orderbar'\},fields\.est,fields\.note,confirm,go\)\);/);
});
