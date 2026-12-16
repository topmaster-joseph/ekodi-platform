import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
// Owner report 2026-12-10: 403 on /cheonggye/admin/forest, "다른 Google 계정으로 로그인" signed
// straight back in with the same account, and the title was unreadable.
test('switch-account link asks for an account instead of reusing the session', () => {
  const s=readFileSync('local-region-admin-auth.js','utf8');
  assert.match(s,/function authUrl\(chooseAccount=false\)\{[^}]*if\(chooseAccount\)url\.searchParams\.set\('select_account','1'\)/);
  assert.match(s,/\{href:authUrl\(true\),label:'다른 Google 계정으로 로그인'\}/);
  assert.match(s,/font-size:28px;margin:8px 0 10px;color:#10202c/);
  const client=readFileSync('auth-site/client-auth.js','utf8');
  assert.match(client,/const ADMIN_TOOL_CHOOSE_ACCOUNT=site==='portal'&&params\.get\('select_account'\)==='1'/);
});
test('403 echoes only the caller\'s own email so the owner sees which account was used', () => {
  const s=readFileSync('regional-access-control.js','utf8');
  assert.match(s,/email:result\.status===403\?clean\(result\.email\|\|''\):''/);
});
test('owner grant migration is additive and keeps secrets and deploy denied', () => {
  const sql=readFileSync('migrations/202612101940_cheonggye_owner_admin.sql','utf8');
  assert.match(sql,/INSERT OR IGNORE INTO customer_access_grants/);
  assert.doesNotMatch(sql,/\bUPDATE\b|\bDELETE\b/);
  for(const email of ['topmaster.joseph@gmail.com','joseph@ekodi.kr'])assert.ok(sql.includes(`'cheonggye-local','${email}'`));
  assert.match(sql,/tenant\.production\.deploy/);assert.match(sql,/platform\.secrets\.read/);
});
