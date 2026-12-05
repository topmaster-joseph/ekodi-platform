import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MIGRATION = 'supabase/migrations/20261206010000_platform_admin_single_rule.sql';

test('최고관리자는 모든 운영공간 컨텍스트를 platform_admin으로 받는다(Google 확인된 같은 Person만)', () => {
  const sql = read(MIGRATION);
  assert.match(sql, /p\.platform_admin = true/);
  assert.match(sql, /li\.provider = 'google'\s+and li\.status = 'active'\s+and li\.email_verified/);
  assert.match(sql, /v_platform_admin := public\.ekodi_platform_admin_for_auth_user\(v_user_id\);/);
  assert.match(sql, /revoke all on function public\.ekodi_platform_admin_for_auth_user\(uuid\) from public, anon, authenticated;/);
  assert.match(sql, /'authorization_role', 'platform_admin'/);
  assert.match(sql, /'authority_scope', 'platform'/);
  assert.match(sql, /'platform_admin_active', true/);
  assert.match(sql, /where coalesce\(t\.settings->>'operating_model',''\) = 'customer-site'/);
  // 일반 계정은 기존과 같이 명시적 사이트 권한만.
  assert.match(sql, /from public\.site_access_registry r/);
  assert.match(sql, /'platform_admin_active', false/);
  assert.match(sql, /revoke execute on function public\.current_site_activity_contexts\(\) from anon;/);
  assert.doesNotMatch(sql, /\b(drop table|truncate|delete from|update public)\b/i);
});

test('운영공간 관리자 화면은 platform_admin 역할에 전체 메뉴를 준다', async () => {
  const { tenantAdminCapabilitiesForRole } = await import('../tenant-admin-policy.js');
  assert.deepEqual([...tenantAdminCapabilitiesForRole('platform_admin')], ['*']);
});

test('My EKODI 내 활동 목록에는 최고관리자 플랫폼 행을 나열하지 않는다', () => {
  assert.match(read('my/site-activity-role-ui.js'), /filter\(row=>row\?\.platform_admin_active!==true\)/);
});

test('스키마 반영은 검토된 파일 해시·개발 먼저·사후 검증을 거치는 보호 경로로만', () => {
  const wf = read('.github/workflows/deploy-platform-admin-site-contexts-schema.yml');
  const hash = execFileSync('git', ['hash-object', MIGRATION], { encoding: 'utf8' }).trim();
  assert.ok(wf.includes(`= '${hash}'`), 'workflow pins the reviewed migration blob');
  assert.match(wf, /if: github\.event_name == 'workflow_dispatch'/);
  assert.match(wf, /validate-ekodi-ai-change-orchestration\.mjs" --release/);
  assert.match(wf, /deploy-platform-admin-site-contexts-schema\.sh lxcxwbdwwojjkgybbqii\n[\s\S]*deploy-platform-admin-site-contexts-schema\.sh renzehysxirjilvdxacv/);
  // 로그인 점검 작업자는 허용 목록(/mnubiz/members)만 받는다.
  assert.match(wf, /inputs\[surface_path\]=\/mnubiz\/members/);
  const lane = read('scripts/deploy-platform-admin-site-contexts-schema.sh');
  assert.match(lane, /case "\$project" in lxcxwbdwwojjkgybbqii\|renzehysxirjilvdxacv\) ;; \*\) exit 1;; esac/);
  assert.match(lane, /platform-admin-site-contexts-postflight\.sql true/);
  const converge = read('scripts/converge-orchestrated-pr-merge.mjs');
  assert.match(converge, /deploy-platform-admin-site-contexts-schema\.yml/);
});

test('DB 최고관리자 판정은 access-api platformAdmin()과 같은 복구 목록을 쓴다(규칙이 갈라지지 않게)', () => {
  const sql = read(MIGRATION);
  const edge = read('supabase/functions/access-api/index.ts');
  const edgeList = [...edge.match(/BOOTSTRAP_SUPER_ADMIN_EMAILS=new Set\(\[([^\]]*)\]\)/)[1].matchAll(/"([^"]+)"/g)].map(m => m[1]).sort();
  const sqlList = [...sql.match(/array\[([^\]]*)\]::text\[\]/)[1].matchAll(/'([^']+)'/g)].map(m => m[1]).sort();
  assert.deepEqual(sqlList, edgeList);
  // 같은 Person의 확인된 Google 이메일만 복구 목록과 비교한다.
  assert.match(sql, /lower\(li\.email\) in \(select lower\(value\) from jsonb_array_elements_text\(coalesce\(v_account->'verified_emails'/);
});
