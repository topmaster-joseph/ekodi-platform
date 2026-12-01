import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('read-only proof retains all scope and checks without CTE',()=>{
 for(const name of ['preflight','postflight']){
  const sql=read('scripts/sql/mission-christmas-2026-'+name+'.sql');
  assert.match(sql,/^select\s/i);
  assert.doesNotMatch(sql,/\bwith\s+(tenant|series)\b/i);
  assert.match(sql,/t.slug='ekodimission'/);
  assert.match(sql,/metadata->>'series_key'='2026-christmas'/);
 }
 const pre=read('scripts/sql/mission-christmas-2026-preflight.sql');
 assert.match(pre,/as baseline/);assert.match(pre,/as fresh/);
 const post=read('scripts/sql/mission-christmas-2026-postflight.sql');
 for(const key of ['exact_count','outreach','table_capacity','worship','cooperation','free','closed','guards','public_read','private_write','private_publish','admin_entry'])assert.ok(post.includes('as '+key));
});
test('error diagnostics preserve read-only proof and fail closed',()=>{
 const sh=read('scripts/deploy-mission-christmas-2026-schema.sh');
 assert.match(sh,/file=\$\(basename "\$file"\)/);
 assert.match(sh,/SQLSTATE=\$safe_code/);
 assert.match(sh,/query scripts\/sql\/mission-christmas-2026-preflight.sql true/);
 assert.match(sh,/query scripts\/sql\/mission-christmas-2026-postflight.sql true/);
 assert.match(sh,/return 1/);
});

test('anonymous public proof is separate from management read-only metadata check',()=>{
 const post=read('scripts/sql/mission-christmas-2026-postflight.sql');
 const sh=read('scripts/deploy-mission-christmas-2026-schema.sh');
 const wf=read('.github/workflows/deploy-mission-christmas-2026-schema.yml');
 assert.doesNotMatch(post,/jsonb_array_length\(public\.mission_christmas_2026_public_catalog\(/);
 assert.match(post,/has_function_privilege\('anon','public\.mission_christmas_2026_public_catalog\(\)','EXECUTE'\)/);
 assert.match(sh,/rest\/v1\/rpc\/mission_christmas_2026_public_catalog/);
 assert.match(sh,/\.ok == true and \(\.activities \| type == "array" and length == 0\)/);
 assert.match(sh,/test "\$catalog_ok" = true/);
 assert.match(sh,/lxcxwbdwwojjkgybbqii\) public_key="\$\{CHRISTMAS_DEV_PUBLISHABLE_KEY/);
 assert.match(sh,/renzehysxirjilvdxacv\) public_key="\$\{CHRISTMAS_PROD_PUBLISHABLE_KEY/);
 assert.match(wf,/SUPABASE_DEV_PUBLISHABLE_KEY/);
 assert.match(wf,/SUPABASE_PROD_PUBLISHABLE_KEY/);
 assert.doesNotMatch(sh,/grant execute/i);
});
