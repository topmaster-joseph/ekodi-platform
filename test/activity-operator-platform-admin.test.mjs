import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
test('platform admins operate every activity workspace through the single platform-admin rule', () => {
  const sql = read('supabase/migrations/20261220150000_activity_operator_platform_admin.sql');
  assert.match(sql, /create or replace function public\.activity_is_workspace_operator\(p_tenant_id uuid\)/);
  assert.match(sql, /public\.ekodi_platform_admin_for_auth_user\(auth\.uid\(\)\)/);
  assert.match(sql, /in \('tenant_admin','store_owner'\)/);
  assert.match(sql, /grant execute on function public\.activity_is_workspace_operator\(uuid\) to service_role;/);
  assert.doesNotMatch(sql, /drop\s+(table|function)|delete\s+from|truncate/i);
  const wf = read('.github/workflows/deploy-space.yml');
  assert.equal(wf.split('20261220150000_activity_operator_platform_admin.sql').length - 1, 4);
  assert.match(wf, /'"activity_platform_admin":true'/);
  assert.match(read('space-worker.js'), /\['tenant_admin','store_owner','platform_admin'\]\.includes\(role\)/);
});
