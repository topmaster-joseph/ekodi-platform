import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const helperName='20261207010500_platform_admin_helper.sql';
const helper=readFileSync(new URL('supabase/migrations/'+helperName,root),'utf8');
const lane=readFileSync(new URL('.github/workflows/deploy-print-intake-schema.yml',root),'utf8');

test('is_platform_admin helper is create-if-absent and never replaces production',()=>{
  assert.match(helper,/IF to_regprocedure\('public\.is_platform_admin\(\)'\) IS NULL THEN/);
  assert.ok(!/CREATE\s+OR\s+REPLACE/i.test(helper),'must not replace an existing definition');
  assert.match(helper,/STABLE SECURITY DEFINER/);
  assert.match(helper,/SET search_path TO 'public'/);
  assert.match(helper,/p\.user_id = auth\.uid\(\)\s+and p\.platform_admin = true/);
  assert.match(helper,/REVOKE ALL ON FUNCTION public\.is_platform_admin\(\) FROM PUBLIC/);
  assert.match(helper,/REVOKE ALL ON FUNCTION public\.is_platform_admin\(\) FROM anon/);
  assert.ok(!/drop|truncate|delete\s+from|update\s+public/i.test(helper));
});

test('helper replays before the design library that depends on it',()=>{
  const files=readdirSync(new URL('supabase/migrations/',root)).sort();
  assert.ok(files.indexOf(helperName)>=0);
  assert.ok(files.indexOf(helperName)<files.indexOf('20261207011000_print_design_library.sql'));
});

test('print schema lane pins and applies the helper before the design library in each project',()=>{
  assert.match(lane,/ADMIN_HELPER_MIGRATION: supabase\/migrations\/20261207010500_platform_admin_helper\.sql/);
  assert.match(lane,/PINNED_ADMIN_HELPER_BLOB: [0-9a-f]{40}/);
  const loop=lane.slice(lane.indexOf('for project in "$DEV_PROJECT" "$PROD_PROJECT"'));
  assert.ok(loop.indexOf('ADMIN_HELPER_MIGRATION')<loop.indexOf('DESIGN_PREFLIGHT'));
  assert.match(loop,/\.\[0\]\.anon_denied == true/);
});
