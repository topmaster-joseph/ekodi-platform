import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { routeCheckin, CHECKIN_MY_JS, CHECKIN_MANAGE_JS } from '../checkin-route.js';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261213120000_presence_qr_approval.sql');
const edge=read('supabase/functions/presence-attendance-api/index.ts');
const fn=name=>sql.slice(sql.indexOf('function '+name),sql.indexOf('$$;',sql.indexOf('function '+name)));

test('EKODI-PRESENCE-QR-002: a scan never records attendance by itself',()=>{
  const checkIn=fn('public.presence_qr_check_in');
  assert.doesNotMatch(checkIn,/insert into presence_private\.attendances/);
  assert.doesNotMatch(checkIn,/insert into presence_private\.people/);
  assert.match(checkIn,/insert into presence_private\.observations\(tenant_id,session_id,origin,provisional_label,claimant_id,qr_channel,/);
  assert.match(checkIn,/'result','pending'/);
  assert.match(checkIn,/case when p_token is null then 'bulletin' else 'live' end/);
  assert.match(checkIn,/p_token is not null and \(s\.qr_token is null or s\.qr_token<>p_token\)/,'a live token, when given, must still match');
  assert.match(checkIn,/s\.status<>'open'/);
  assert.match(checkIn,/v_confirmed is null/);
});

test('only staff approve; approval records attendance tied to the request and mirrors church roster',()=>{
  const review=fn('public.presence_qr_review');
  assert.match(review,/presence_staff_allowed\(v_tenant,p_actor\)/);
  assert.match(review,/jsonb_array_length\(p_items\) not between 1 and 200/);
  assert.match(review,/'qr',p_actor,o\.id\)/,'attendance recorded_by staff with observation_id for unlink');
  assert.match(review,/o\.roster_source is null and coalesce\(\(it->>'confirm_new'\)::boolean,false\) is not true/,'unmatched people need explicit confirmation');
  assert.match(review,/state='discarded'/);
  assert.match(review,/request_already_reviewed/);
  assert.match(review,/qr_sync_church\(/);
  const sync=fn('presence_private.qr_sync_church');
  assert.match(sync,/on conflict \(tenant_id,service_id,member_id\) do nothing/,'never overwrites a manual church record');
  assert.match(sync,/''checkin'',''QR 출석 · 관리자 승인''/);
});

test('members only ever see their own records; every RPC is service-role only',()=>{
  const mine=fn('public.presence_my_attendance');
  assert.match(mine,/o\.claimant_id=p_actor/);
  assert.doesNotMatch(mine,/display_name|provisional_label|claimant_name/,'no names of anyone else');
  for(const sig of ['presence_qr_check_in(text,uuid,uuid,text)','presence_qr_admin(text,uuid,uuid,boolean)','presence_qr_review(text,uuid,jsonb)','presence_open_sessions(text,uuid)','presence_my_attendance(text,uuid)'])
    assert.ok(sql.includes(`revoke all on function public.${sig} from public,anon,authenticated`),sig);
  assert.equal((sql.match(/coalesce\(auth\.jwt\(\)->>'role',''\) <> 'service_role'/g)||[]).length,5);
  assert.doesNotMatch(sql,/create table/i);
});

test('edge function validates review items and allows the token-less 주보 QR',()=>{
  assert.match(edge,/name='presence_qr_review'/);
  assert.match(edge,/items\.length>200/);
  assert.match(edge,/it\.decision==='approve'\|\|it\.decision==='reject'/);
  assert.match(edge,/const token=data\.token==null\|\|data\.token===''\?null:String\(data\.token\)/);
  assert.match(edge,/name='presence_my_attendance'/);
  assert.match(edge,/name='presence_open_sessions'/);
});

test('/checkin/my and the manager approval list are served',async()=>{
  const res=await routeCheckin(new Request('https://ekodi.kr/checkin/my?site=church'));
  assert.equal(res.status,200);assert.match(await res.text(),/출석\/참여 현황/);
  assert.match(CHECKIN_MY_JS,/'&mine=1'/);
  assert.match(CHECKIN_MY_JS,/textContent=text/,'records rendered as text');
  assert.match(CHECKIN_MANAGE_JS,/명단 일치 모두 승인|ckApproveMatched/);
  assert.match(CHECKIN_MANAGE_JS,/const siteUrl=location\.origin\+'\/checkin\?site='\+key/,'주보 QR is the stable site URL');
});
