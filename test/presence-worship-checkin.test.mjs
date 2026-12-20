import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeCheckin, CHECKIN_SITES, CHECKIN_APP_JS } from '../checkin-route.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261219130000_presence_worship_checkin.sql');
const edge=read('supabase/functions/presence-attendance-api/index.ts');
const workflow=read('.github/workflows/deploy-presence.yml');

test('EKODI-PRESENCE-WORSHIP-QR-001: non-members are told, never recorded',()=>{
  const notMember=sql.indexOf("'result','not_member','name'");
  assert.ok(notMember>0);
  assert.ok(notMember<sql.indexOf('insert into presence_private.attendances'),'membership is decided before any write');
  assert.ok(notMember<sql.indexOf('insert into presence_private.sessions'));
  assert.match(sql,/v_member:=coalesce\(p_board_member,false\) or coalesce\(m\.source in \('church_roster','presence_registry'\),false\)/,'NULL roster source must not count as member');
  assert.match(sql,/m\.source='withdrawn'/);
});

test('members are recorded only for that bulletin Sunday, 08:00–23:00 KST',()=>{
  assert.match(sql,/extract\(isodow from p_date\)<>7/,'only a Sunday');
  assert.match(sql,/\(p_date::timestamp\+time '11:00'\) at time zone 'Asia\/Seoul'/);
  assert.match(sql,/now\(\)<v_starts-interval '3 hours' or now\(\)>v_starts\+interval '12 hours'/);
  assert.match(sql,/raise exception 'worship_not_today'/);
  assert.match(sql,/v_ref:='sunday-worship:'\|\|p_date::text/);
  assert.match(sql,/lower\(trim\(coalesce\(p_tenant_slug,''\)\)\)<>'ekodi-church'/,'church tenant only');
  assert.match(sql,/'qr',p_actor,v_obs\)/,'attendance tied to its observation (unlink works)');
  assert.match(sql,/qr_sync_church\(/,'mirrors into the member\'s 출결');
  assert.doesNotMatch(sql,/create table/i);
});

test('service-role only RPC; the board check runs server-side with the caller token',()=>{
  assert.match(sql,/coalesce\(auth\.jwt\(\)->>'role',''\) <> 'service_role'/);
  assert.match(sql,/revoke all on function public\.presence_worship_check_in\(text,uuid,date,boolean\) from public,anon,authenticated/);
  assert.match(edge,/name='presence_worship_check_in'/);
  assert.match(edge,/p_board_member:await churchBoardMember\(req\)/,'board membership is never taken from the browser');
  assert.match(edge,/tenant!=='ekodi-church'\|\|!WORSHIP_DATE_RE\.test\(date\)/);
  assert.match(edge,/AbortSignal\.timeout\(5000\)/);
  assert.match(workflow,/20261219130000_presence_worship_checkin\.sql/);
});

test('/checkin?site=church&w=<date> routes members, guides non-members to intro and registration',async()=>{
  assert.equal(CHECKIN_SITES.church.worship,true);
  assert.equal(CHECKIN_SITES.church.join,'/ekodichurch/my/?tab=records&link=1');
  assert.match(CHECKIN_APP_JS,/action:'worship_check_in',data:\{date:w\}/);
  assert.match(CHECKIN_APP_JS,/d\.result==='not_member'/);
  assert.match(CHECKIN_APP_JS,/\$\('ckJoin'\)\.hidden=false/);
  assert.doesNotMatch(CHECKIN_APP_JS,/\\d/,'no backslash escapes inside the served template');
  // 2026-12-20: the church bulletin QR now opens 마이페이지 헌금/출결 (church-bulletin-qr-mypage-20261220.test.mjs);
  // this standalone screen still serves dated QRs of other worship sites and the fallback page.
  const moved=await routeCheckin(new Request('https://ekodi.kr/checkin?site=church&w=2026-12-20'));
  assert.equal(moved.status,302);
  const res=await routeCheckin(new Request('https://ekodi.kr/checkin?site=church&w=bad'));
  assert.equal(res.status,200);
  const html=await res.text();
  assert.match(html,/id="ckJoin" hidden/);
  assert.match(html,/교인 등록·연결하기/);
  assert.match(html,/에코디교회 소개 보기/);
});
