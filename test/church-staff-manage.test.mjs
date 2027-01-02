import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('CHURCH-STAFF-MANAGE-001: 담당자 수정·삭제는 담임목회자만, 본인·시스템 계정은 보호하고 기록을 남긴다', () => {
  const sql = read('supabase/migrations/20270103030000_church_staff_manage.sql'), api = read('supabase/functions/church-pastor-api/index.ts');
  for (const mark of [/role = 'senior_pastor'/, /staff_self/, /staff_system/, /church_private\.audit_logs/, /revoke all on function[^;]+from public, anon, authenticated/]) assert.match(sql, mark);
  assert.doesNotMatch(sql.match(/v_role not in \(([^)]+)\)/)[1], /senior_pastor|site_ai_auditor/, '이 화면에서 담임목회자·시스템 역할을 새로 주지 않는다');
  const at = api.indexOf("if(table==='church_staff'){");
  assert.ok(at > 0);
  assert.match(api.slice(at, at + 200), /staff\.role!=='senior_pastor'/);
});

test('사용자 · 권한 목록에 수정·삭제 버튼이 있고 삭제는 한 번 더 묻는다', () => {
  const page = read('church-pastor-admin-page.js');
  for (const mark of ['data-staff-edit', 'data-staff-save', 'data-staff-delete', '<th>관리</th>']) assert.ok(page.includes(mark), mark);
  assert.match(page, /each\('delete',b=>\{[^\n]*confirm\(/);
});
