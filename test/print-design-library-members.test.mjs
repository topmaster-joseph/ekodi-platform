import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const MIG='supabase/migrations/20261207193000_print_design_library_members.sql';
const sql=read(MIG),pre=read('scripts/sql/print-intake-design-library-members-preflight.sql'),post=read('scripts/sql/print-intake-design-library-members-postflight.sql');
const js=read('print-studio/design-library.js'),html=read('print-studio/index.html'),wf=read('.github/workflows/deploy-print-intake-schema.yml');

test('member access migration: owner-only for everyone, admin keeps no cross-owner read, member quota on insert',()=>{
  const policy=name=>{const i=sql.indexOf('CREATE POLICY '+name+' ');assert.ok(i>0,name);return sql.slice(i,sql.indexOf(';',i))};
  for(const name of ['print_design_library_owner_read','print_design_storage_owner_read','print_design_storage_owner_insert']){
    assert.match(policy(name),/auth\.uid\(\)/);assert.doesNotMatch(policy(name),/is_platform_admin/,name+' must not depend on admin');
  }
  assert.match(policy('print_design_library_owner_read'),/USING \(owner_id = \(SELECT auth\.uid\(\)\)\)$/);
  assert.match(policy('print_design_library_owner_insert'),/owner_id = \(SELECT auth\.uid\(\)\)\s+AND \(\(SELECT public\.is_platform_admin\(\)\) OR public\.print_design_member_quota_ok\(byte_size\)\)/);
  assert.match(sql,/SECURITY DEFINER\nSET search_path = ''/);
  assert.match(sql,/< 30\n/);assert.match(sql,/<= 157286400;/);
  assert.match(sql,/REVOKE ALL ON FUNCTION public\.print_design_member_quota_ok\(integer\) FROM PUBLIC, anon;/);
  assert.doesNotMatch(sql,/DROP\s+(TABLE|COLUMN)|TRUNCATE|GRANT\s+(ALL|UPDATE|DELETE)|public\s*=\s*true|file_size_limit/i);
  assert.match(sql,/^BEGIN;[\s\S]*COMMIT;\s*$/m);
});

test('pre/postflight are read-only and prove owner-only access, quota and private bucket',()=>{
  for(const q of [pre,post])assert.doesNotMatch(q.replace(/'[^']*'/g,"''").replace(/--.*$/gm,''),/\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|GRANT|REVOKE)\b/i,'statements stay read-only (string literals ignored)');
  assert.match(pre,/AS fresh,/);assert.match(pre,/AS all_present;/);
  for(const k of ['row_security','anon_denied','no_update_delete','owner_only_member_access','member_quota_enforced','quota_function_locked','private_bucket'])assert.match(post,new RegExp('AS '+k+'\\b'));
  assert.doesNotMatch(read('scripts/sql/print-intake-design-library-postflight.sql'),/is_platform_admin/,'legacy proof must accept member policies');
});

test('guarded lane pins the migration blob and applies development before production',()=>{
  const pin=wf.match(/PINNED_MEMBERS_BLOB: ([a-f0-9]{40})/)[1];
  assert.equal(execFileSync('git',['hash-object',MIG],{cwd:new URL('..',import.meta.url)}).toString().trim(),pin);
  const step=wf.slice(wf.indexOf('Guarded member access for the design library'));
  assert.match(step,/for project in "\$DEV_PROJECT" "\$PROD_PROJECT"/);
  assert.match(step,/MEMBERS_PREFLIGHT" true[\s\S]*if jq -e '\.\[0\]\.fresh == true'[\s\S]*MEMBERS_MIGRATION" false[\s\S]*MEMBERS_POSTFLIGHT" true/);
  assert.match(wf,/supabase\/migrations\/20261207193000_print_design_library_members\.sql/);
  assert.match(read('scripts/converge-orchestrated-pr-merge.mjs'),/20261207193000_print_design_library_members\.sql/);
  assert.ok(existsSync(new URL('../'+MIG,import.meta.url)));
});

test('library UI opens for every signed-in member; event presets remain admin-only',()=>{
  assert.match(html,/<h2 id="printDesignLibraryTitle">내 시안 보관함 · 주문 전 등록<\/h2>/);
  assert.match(html,/<label id="printDesignPresetField" hidden>/);
  assert.match(js,/adminView=await isAdmin\(a\);check\(a,g\);\$\('printDesignPresetField'\)\.hidden=!adminView/);
  assert.match(js,/try\{check\(a,g\);await fn\(a,g\);\}/,'actions no longer require admin');
  assert.match(js,/const preset=adminView\?presets\[\$\('printDesignPreset'\)\.value\]:undefined;/);
  assert.match(js,/if\(res\.status===403\)throw Error\('quota'\)/);
  assert.match(js,/owner_id=eq\.'\+a\.id/);
  assert.match(read('print-studio/studio.css'),/#printDesignPresetField\[hidden\]\{display:none!important\}/);
});
