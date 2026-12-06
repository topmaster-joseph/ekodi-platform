-- Disposable local Supabase CI only. All synthetic changes roll back.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);
select is((select count(*)::int from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas' and a.activity_key ~ '^2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm)
insert into public.people(id,display_name,status) values
 ('c1059300-0000-4000-8000-000000000001','Synthetic A','active'),
 ('c1059300-0000-4000-8000-000000000002','Synthetic B','active'),
 ('c1059300-0000-4000-8000-000000000003','Synthetic C','active'),
 ('c1059300-0000-4000-8000-000000000004','Synthetic D','active'),
 ('c1059300-0000-4000-8000-000000000005','Synthetic E','active');
select is((select count(*)::int from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas' and a.metadata->>'session_kind'<>'cooperation' and a.status='draft' and a.visibility='private' and not a.registration_open),16,'16 draft activities exist in the canonical ledger');
-- Synthetic registrations through the ledger, not live or real participant data.
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,'c1059300-0000-4000-8000-000000000001','admin','confirmed',1
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am';
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,'c1059300-0000-4000-8000-000000000002','admin','applied',1
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am';
select is((select sum(p.party_size)::int from public.activity_participations p join public.activities a on a.id=p.activity_id where a.activity_key='261218-christmas-outreach-am' and p.status in ('applied','confirmed','attended')),2,'two places can be reserved');
select throws_ok($q$update public.activity_participations set party_size=2 where person_id='c1059300-0000-4000-8000-000000000001'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','existing applicant cannot increase occupancy above two');
select throws_ok($q$insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size) select a.id,'c1059300-0000-4000-8000-000000000003','admin','confirmed',1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','manual confirmation cannot overbook');
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,'c1059300-0000-4000-8000-000000000003','admin','waitlist',1
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am';
select throws_ok($q$update public.activity_participations set status='confirmed' where person_id='c1059300-0000-4000-8000-000000000003'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','waitlist promotion cannot overbook');
update public.activity_participations set status='cancelled' where person_id='c1059300-0000-4000-8000-000000000002';
select lives_ok($q$update public.activity_participations set status='confirmed' where person_id='c1059300-0000-4000-8000-000000000003'$q$,'cancellation restores one place');
select lives_ok($q$insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size) select a.id,'c1059300-0000-4000-8000-000000000003','admin','confirmed',1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-pm'$q$,'afternoon capacity is independent');
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,p.id,'admin','confirmed',case when p.id='c1059300-0000-4000-8000-000000000004' then 10 else 20 end
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
cross join public.people p
where t.slug='ekodimission' and a.activity_key='261225-christmas-open-table'
and p.id in ('c1059300-0000-4000-8000-000000000001','c1059300-0000-4000-8000-000000000002','c1059300-0000-4000-8000-000000000004');
select is((select sum(p.party_size)::int from public.activity_participations p join public.activities a on a.id=p.activity_id where a.activity_key='261225-christmas-open-table' and p.status in ('applied','confirmed','attended')),50,'table allows exactly 50 seats');
select throws_ok($q$insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size) select a.id,'c1059300-0000-4000-8000-000000000005','admin','confirmed',1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261225-christmas-open-table'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','table rejects the 51st place');
select ok(not has_function_privilege('anon','public.activity_christmas_2026_capacity_guard()','EXECUTE'),'anonymous caller has no direct trigger function execution privilege');
select * from finish();
rollback;
 and capacity=2 and (starts_at at time zone 'Asia/Seoul')::time=case when a.activity_key like '%-am' then time '11:00' else time '14:00' end and ends_at=starts_at+interval '1 hour'),14,'fourteen one-hour sessions with two places each');
insert into public.people(id,display_name,status) values
 ('c1059300-0000-4000-8000-000000000001','Synthetic A','active'),
 ('c1059300-0000-4000-8000-000000000002','Synthetic B','active'),
 ('c1059300-0000-4000-8000-000000000003','Synthetic C','active'),
 ('c1059300-0000-4000-8000-000000000004','Synthetic D','active'),
 ('c1059300-0000-4000-8000-000000000005','Synthetic E','active');
select is((select count(*)::int from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas' and a.metadata->>'session_kind'<>'cooperation' and a.status='draft' and a.visibility='private' and not a.registration_open),16,'16 draft activities exist in the canonical ledger');
-- Synthetic registrations through the ledger, not live or real participant data.
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,'c1059300-0000-4000-8000-000000000001','admin','confirmed',4
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am';
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,'c1059300-0000-4000-8000-000000000002','admin','applied',1
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am';
select is((select sum(p.party_size)::int from public.activity_participations p join public.activities a on a.id=p.activity_id where a.activity_key='261218-christmas-outreach-am' and p.status in ('applied','confirmed','attended')),5,'five places can be reserved');
select throws_ok($q$update public.activity_participations set party_size=5 where person_id='c1059300-0000-4000-8000-000000000001'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','existing applicant cannot increase occupancy above five');
select throws_ok($q$insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size) select a.id,'c1059300-0000-4000-8000-000000000003','admin','confirmed',1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','manual confirmation cannot overbook');
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,'c1059300-0000-4000-8000-000000000003','admin','waitlist',1
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-am';
select throws_ok($q$update public.activity_participations set status='confirmed' where person_id='c1059300-0000-4000-8000-000000000003'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','waitlist promotion cannot overbook');
update public.activity_participations set status='cancelled' where person_id='c1059300-0000-4000-8000-000000000002';
select lives_ok($q$update public.activity_participations set status='confirmed' where person_id='c1059300-0000-4000-8000-000000000003'$q$,'cancellation restores one place');
select lives_ok($q$insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size) select a.id,'c1059300-0000-4000-8000-000000000003','admin','confirmed',1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261218-christmas-outreach-pm'$q$,'afternoon capacity is independent');
insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size)
select a.id,p.id,'admin','confirmed',case when p.id='c1059300-0000-4000-8000-000000000004' then 10 else 20 end
from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
cross join public.people p
where t.slug='ekodimission' and a.activity_key='261225-christmas-open-table'
and p.id in ('c1059300-0000-4000-8000-000000000001','c1059300-0000-4000-8000-000000000002','c1059300-0000-4000-8000-000000000004');
select is((select sum(p.party_size)::int from public.activity_participations p join public.activities a on a.id=p.activity_id where a.activity_key='261225-christmas-open-table' and p.status in ('applied','confirmed','attended')),50,'table allows exactly 50 seats');
select throws_ok($q$insert into public.activity_participations(activity_id,person_id,source_channel,status,party_size) select a.id,'c1059300-0000-4000-8000-000000000005','admin','confirmed',1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261225-christmas-open-table'$q$,'P0001','CHRISTMAS_CAPACITY_EXCEEDED','table rejects the 51st place');
select ok(not has_function_privilege('anon','public.activity_christmas_2026_capacity_guard()','EXECUTE'),'anonymous caller has no direct trigger function execution privilege');
select * from finish();
rollback;
