import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {activityApplicants} from '../activity-applicants-core.js';
import {routeVolunteer} from '../volunteer-module.js';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');
const MIGRATION='supabase/migrations/20261225120000_activity_public_applicants.sql';

test('ACTIVITY-APPLICANTS-001: every activity application page shows the status list and says so in its privacy notice',async()=>{
  for(const page of ['activity','open-table-apply','autumn-trip-apply'].map(n=>`space/ekodimission-${n}.page`)){
    const html=await read(page);assert.match(html,/assets\/activity-applicants\.js/,page);assert.match(html,/신청현황에는 이름과 연락처 일부를 가려/,page);
  }
  assert.match(await read('space/ekodimission.js'),/attachTabs\(form,`\/ekodimission\/api\/activities\//);
  const trip=await read('space/ekodimission-mission-trip.js');
  assert.match(trip,/'apply','applicants','prep'/);assert.equal(trip.split("applicants:'").length,4,'three languages');assert.match(trip,/신청현황에는 성명과 연락처 일부를 가려/);
  const volunteer=await read('volunteer-module.js');
  assert.match(volunteer,/data-activity-applicants=/);assert.match(volunteer,/신청현황에는 이름과 연락처 일부를 가려/);
  const worker=await read('space-worker.js');assert.match(worker,/MISSION_ACTIVITY_APPLICANTS_RE/);
  assert.doesNotMatch(await read('space/activity-applicants.js'),/innerHTML|insertAdjacentHTML/);
});
test('the shared projection never carries a raw value',()=>{
  const out=activityApplicants([{name:'홍길동',phone:'010-1234-5678',noticed:true},{name:'김철수',phone:'010-1111-2222',noticed:false},{name:'정민',phone:'+81 90 1234',noticed:true}]);
  assert.deepEqual(out,{total:3,unnamed:1,rows:[{no:1,name:'홍○동',phone:'010-****-***8'},{no:2,name:'정○',phone:'***-****-****'}]});
});
test('volunteer campaign relays only the masked database result',async()=>{
  const original=globalThis.fetch,calls=[];
  globalThis.fetch=async(url,init)=>{calls.push([String(url),JSON.parse(init.body)]);return Response.json({ok:true,total:3,unnamed:3,rows:[]})};
  try{
    const h={json:(env,data,status=200)=>Response.json(data,{status}),withHeaders:(env,r)=>r};
    const r=await routeVolunteer(new Request('https://ekodi.kr/volunteer/api/campaigns/2026-coal-delivery/applicants'),{DATA_ENABLED:'true',SUPABASE_URL:'https://x.supabase.co',SUPABASE_PUBLISHABLE_KEY:'k'},h);
    assert.equal(r.status,200);assert.equal((await r.json()).unnamed,3);
    assert.match(calls[0][0],/rpc\/activity_public_applicants$/);assert.deepEqual(calls[0][1],{p_workspace_slug:'ekodimission',p_activity_key:'261205-coal-delivery'});
  }finally{globalThis.fetch=original}
});
test('release lane carries the reviewed migration',async()=>{
  const wf=await read('.github/workflows/deploy-mission-trip-schema.yml');
  const pinned=/git hash-object supabase\/migrations\/20261225120000_activity_public_applicants\.sql\)" = '([0-9a-f]{40})'/.exec(wf)?.[1];
  assert.equal(pinned,execFileSync('git',['hash-object',MIGRATION],{encoding:'utf8'}).trim());
  assert.match(await read('scripts/deploy-mission-trip-schema.sh'),/cat "\$applicants"/);
  assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'),/20261225120000_activity_public_applicants\.sql/);
});
test('postgres: anonymous callers get masked values and counts only',{skip:!process.env.MISSION_TRIP_PG_URL},()=>{
  const url=process.env.MISSION_TRIP_PG_URL,psql=(...a)=>execFileSync('psql',[url,'-v','ON_ERROR_STOP=1','-q','-At',...a],{encoding:'utf8'}).trim(),q=s=>psql('-c',s);
  if(q("select count(*) from pg_namespace where nspname='private'")==='0'){psql('-f','test/fixtures/mission-trip-pg-stub.sql');psql('-f','supabase/migrations/20261213100000_mission_trip_module.sql')}
  q("create table if not exists public.person_contacts(id uuid primary key default gen_random_uuid(),person_id uuid not null,kind text not null,value text not null,is_primary boolean not null default true,created_at timestamptz not null default now())");
  psql('-f',MIGRATION);psql('-f',MIGRATION);
  q(`insert into public.activities(id,workspace_tenant_id,activity_key,title,status,visibility,registration_open) select '20000000-0000-0000-0000-000000000001',id,'270101-list-proof','목록 확인','published','public',true from public.tenants where slug='ekodimission' on conflict do nothing;
   insert into public.people(id,display_name) values ('30000000-0000-0000-0000-000000000001','홍길동'),('30000000-0000-0000-0000-000000000002','김철수'),('30000000-0000-0000-0000-000000000003','이취소') on conflict do nothing;
   insert into public.person_contacts(person_id,kind,value) values ('30000000-0000-0000-0000-000000000001','phone','+82 10-9876-4321'),('30000000-0000-0000-0000-000000000001','email','hong@example.org');
   insert into public.activity_participations(activity_id,person_id,submitted_at,status,support_notes) values
    ('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','2027-01-02','applied','비밀 메모'),
    ('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002','2026-12-20','applied',''),
    ('20000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003','2027-01-03','cancelled','') on conflict do nothing`);
  assert.deepEqual(JSON.parse(q("set role anon; select public.activity_public_applicants('ekodimission','270101-list-proof')")),{ok:true,total:2,unnamed:1,rows:[{no:1,name:'홍○동',phone:'010-****-4321'}]});
  q("update public.activities set metadata='{\"publicApplicants\":false}' where activity_key='270101-list-proof'");
  assert.equal(JSON.parse(q("set role anon; select public.activity_public_applicants('ekodimission','270101-list-proof')")).ok,false);
  assert.throws(()=>q("set role anon; select public.activity_mask_phone('01012345678')"),/permission denied/);
});
