import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeCheckin, CHECKIN_MANAGE_JS, manageHtml } from '../checkin-route.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261226010000_presence_superadmin_manage.sql');
const edge=read('supabase/functions/presence-attendance-api/index.ts');

test('EKODI-PRESENCE-SUPERADMIN-001: 최고관리자 두 계정만, 서비스 역할로만, 모두 기록',()=>{
  assert.match(sql,/p\.platform_admin is true and u\.email_confirmed_at is not null\s+and lower\(u\.email\) in \('topmaster\.joseph@gmail\.com','joseph@ekodi\.kr'\)/);
  const apply=sql.slice(sql.indexOf('function public.presence_admin_apply('));
  assert.ok(apply.indexOf("'service_role_required'")<apply.indexOf("'superadmin_required'")&&apply.indexOf("'superadmin_required'")<apply.indexOf("p_op='session_save'"),'권한 확인이 먼저');
  for(const fn of ['presence_admin_state','presence_admin_apply']){
    assert.match(sql,new RegExp('revoke all on function public\\.'+fn+'\\([^)]*\\) from public,anon,authenticated'));
    assert.match(sql,new RegExp('grant execute on function public\\.'+fn+'\\([^)]*\\) to service_role'));
  }
  assert.match(apply,/'superadmin_'\|\|p_op/);
  assert.match(apply,/p_op='session_delete'[\s\S]*'attendees'[\s\S]*qr_unsync_church[\s\S]*delete from presence_private\.sessions/,'삭제 전 명단을 기록에 남긴다');
  assert.doesNotMatch(sql,/create table|drop |delete from church/i);
});
test('API: 정해진 세 동작과 값만 전달하고, 관리 화면에는 최고관리자에게만 보인다',async()=>{
  assert.match(edge,/admin_session_save:'session_save',admin_session_delete:'session_delete',admin_attendance_save:'attendance_save'/);
  assert.match(edge,/Object\.hasOwn\(ADMIN_OPS,String\(body\.action\)\)/);
  const html=manageHtml();
  assert.match(html,/id="ckEdit" class="ck-admin" hidden/);assert.match(html,/id="ckAddAtt" class="ck-row" hidden/);
  assert.match(CHECKIN_MANAGE_JS,/superadmin=r\.status===200&&r\.data\.superadmin===true/);
  assert.match(CHECKIN_MANAGE_JS,/\$\('ckDelete'\)\.onclick=async\(\)=>\{[^\n]*confirm\(/);
  const r=await routeCheckin(new Request('https://ekodi.kr/checkin/api?tenant=mnubiz&admin=1',{headers:{authorization:'Bearer '+'x'.repeat(30)}}),async u=>{assert.match(u,/admin=1/);return new Response('{}')});
  assert.equal(r.status,200);
});
