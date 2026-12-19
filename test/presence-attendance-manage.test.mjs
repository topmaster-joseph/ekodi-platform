import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeCheckin, CHECKIN_MY_JS, CHECKIN_MANAGE_JS, CHECKIN_APP_JS } from '../checkin-route.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261220090000_presence_attendance_manage.sql');
const edge=read('supabase/functions/presence-attendance-api/index.ts');
const workflow=read('.github/workflows/deploy-presence.yml');

test('EKODI-PRESENCE-MANAGE-001: worship check-in accepted 00:01–23:59 KST that Sunday',()=>{
  assert.match(sql,/now\(\)<\(p_date::timestamp\+time '00:01'\) at time zone 'Asia\/Seoul'/);
  assert.match(sql,/now\(\)>=\(\(p_date\+1\)::timestamp\) at time zone 'Asia\/Seoul'/);
  assert.doesNotMatch(sql,/interval '3 hours'/);
  assert.match(CHECKIN_APP_JS,/출석 체크는 주일 00시 01분부터 23시 59분까지 가능합니다\./);
  assert.doesNotMatch(CHECKIN_APP_JS,/오전 8시/);
  assert.doesNotMatch(sql,/create table/i);
});

test('managers can uncheck, check and delete; staff-only, service-role, audited, church 출결 kept in step',()=>{
  for(const fn of ['presence_session_attendees','presence_attendance_manage']){
    assert.match(sql,new RegExp('revoke all on function public\\.'+fn+'\\([^)]*\\) from public,anon,authenticated'));
    assert.match(sql,new RegExp('grant execute on function public\\.'+fn+'\\([^)]*\\) to service_role'));
  }
  assert.equal((sql.match(/presence_staff_allowed\(v_tenant,p_actor\)/g)||[]).length,2);
  assert.match(sql,/v_op='uncheck'[\s\S]*status='retracted'[\s\S]*qr_unsync_church/);
  assert.match(sql,/v_op='check'[\s\S]*qr_sync_church\(/);
  assert.match(sql,/v_op='delete'[\s\S]*delete from presence_private\.attendances/);
  assert.match(sql,/'attendance_manage'/);
  assert.match(edge,/name='presence_attendance_manage'/);
  assert.match(edge,/\['uncheck','check','delete'\]\.includes\(it\.op\)/);
  assert.match(edge,/name='presence_session_attendees'/);
  assert.match(workflow,/20261220090000_presence_attendance_manage\.sql/);
  assert.match(CHECKIN_MANAGE_JS,/action:'attendance_manage'/);
  assert.match(CHECKIN_MANAGE_JS,/op:box\.checked\?'check':'uncheck'/);
  assert.match(CHECKIN_MANAGE_JS,/op:'delete'/);
});

test('/checkin/my shows only the chosen site: its 헌금 (church) and 출석/참여 현황',async()=>{
  const html=await (await routeCheckin(new Request('https://ekodi.kr/checkin/my?site=church'))).text();
  assert.doesNotMatch(html,/ckSites/,'no other-site tabs');
  assert.match(html,/id="ckGiving" hidden/);
  assert.match(CHECKIN_MY_JS,/church-member-giving-api\?year=/);
  assert.match(CHECKIN_MY_JS,/const giving=!!site\.worship/);
  assert.doesNotMatch(CHECKIN_MY_JS,/Object\.entries\(SITES\)/);
  const relay=await routeCheckin(new Request('https://ekodi.kr/checkin/api?tenant=ekodi-church&attendees=1&session_id=00000000-0000-4000-8000-000000000000',{headers:{authorization:'Bearer '+'x'.repeat(30)}}),async u=>{assert.match(u,/attendees=1/);return new Response('{}')});
  assert.equal(relay.status,200);
});
