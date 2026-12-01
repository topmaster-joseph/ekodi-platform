-- #10593: Exercise real canonical RPCs in disposable local Supabase.
-- Synthetic identities and all changes roll back. No production calls.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);
insert into auth.users(id,email) values
 ('c1059301-0000-4000-8000-000000000001','christmas-fixture-admin@example.invalid'),
 ('c1059301-0000-4000-8000-000000000002','christmas-fixture-a@example.invalid'),
 ('c1059301-0000-4000-8000-000000000003','christmas-fixture-b@example.invalid'),
 ('c1059301-0000-4000-8000-000000000004','christmas-fixture-c@example.invalid');
insert into public.people(id,display_name) values
 ('c1059302-0000-4000-8000-000000000001','Synthetic operator'),
 ('c1059302-0000-4000-8000-000000000002','Synthetic A'),
 ('c1059302-0000-4000-8000-000000000003','Synthetic B'),
 ('c1059302-0000-4000-8000-000000000004','Synthetic C');
insert into public.login_identities(person_id,auth_user_id,provider,provider_subject,email,is_primary)
select p.id,u.id,'google','christmas-fixture-'||u.id::text,u.email,true
from auth.users u join public.people p on right(p.id::text,12)=right(u.id::text,12)
where u.id::text like 'c1059301-%' and p.id::text like 'c1059302-%';
insert into public.person_contacts(person_id,kind,value,normalized_value,verified)
select p.id,'email',u.email,u.email,true
from auth.users u join public.people p on right(p.id::text,12)=right(u.id::text,12)
where u.id::text like 'c1059301-%' and p.id::text like 'c1059302-%';
insert into public.site_access_registry(email,site_key,tenant_id,role,status,plan)
select 'christmas-fixture-admin@example.invalid','ekodimission',id,'tenant_admin','active','standard'
from public.tenants where slug='ekodimission';
-- Make the synthetic E2E replayable after Christmas, without modifying canonical seed.
update public.activities a set starts_at=now()+interval '30 days',ends_at=now()+interval '31 days'
from public.tenants t where t.id=a.workspace_tenant_id and t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas';
select is(jsonb_array_length(public.mission_christmas_2026_public_catalog()->'activities'),0,'drafts are not public');
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000002","email":"christmas-fixture-a@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($q$select public.mission_christmas_2026_publish(true)$q$,'P0001','ACTIVITY_ADMIN_FORBIDDEN','participant cannot publish');
select throws_ok($q$select public.mission_christmas_2026_apply(array['261225-christmas-open-table'],20,'participant','',true)$q$,'P0001','APPLICATION_CLOSED','draft cannot accept application');
reset role;
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000001","email":"christmas-fixture-admin@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($q$select public.mission_christmas_2026_publish(false)$q$,'P0001','CHRISTMAS_CONFIRM_REQUIRED','explicit confirmation required');
select is((public.mission_christmas_2026_publish(true)->>'published')::integer,17,'authorized operator publishes exact series atomically');
select is(jsonb_array_length(public.mission_christmas_2026_public_catalog()->'activities'),17,'public catalog now exposes only series records');
reset role;
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000002","email":"christmas-fixture-a@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select throws_ok($q$select public.mission_christmas_2026_apply(array['261225-christmas-open-table'],20,'participant','',false)$q$,'P0001','PRIVACY_CONSENT_REQUIRED','explicit consent required');
select is(jsonb_array_length(public.mission_christmas_2026_apply(array['261225-christmas-open-table','261218-christmas-outreach-am','261218-christmas-outreach-pm'],20,'card','',true)->'applications'),3,'multi-session application succeeds');
select is((select (r->>'party_size')::integer from jsonb_array_elements(public.mission_christmas_2026_my_applications()->'applications') r where r->>'activity_key'='261218-christmas-outreach-am'),1,'outreach consumes one seat per identity');
select is((public.mission_christmas_2026_apply(array['261225-christmas-cooperation'],1,'support',E'기관·단체: Synthetic\n협력 내용: Test',true)->'applications'->0->>'status'),'applied','cooperation independent');
reset role;
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000003","email":"christmas-fixture-b@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select is(jsonb_array_length(public.mission_christmas_2026_my_applications()->'applications'),0,'other account cannot read A applications');
select is((public.mission_christmas_2026_apply(array['261225-christmas-open-table'],20,'participant','',true)->'applications'->0->>'status'),'applied','B reserves 20 places');
reset role;
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000004","email":"christmas-fixture-c@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select is((public.mission_christmas_2026_apply(array['261225-christmas-open-table'],11,'participant','',true)->'applications'->0->>'status'),'waitlist','C cannot exceed table capacity');
reset role;
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000002","email":"christmas-fixture-a@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select is((public.mission_christmas_2026_apply(array['261225-christmas-open-table'],1,'participant','',false,true)->'applications'->0->>'status'),'cancelled','self cancellation succeeds');
reset role;
select set_config('request.jwt.claim.sub','c1059301-0000-4000-8000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"c1059301-0000-4000-8000-000000000004","email":"christmas-fixture-c@example.invalid","role":"authenticated"}',true);
set local role authenticated;
select is((public.mission_christmas_2026_apply(array['261225-christmas-open-table'],11,'participant','',true)->'applications'->0->>'status'),'applied','freed seats can be reserved');
reset role;
select is((select count(*)::integer from public.activity_participations p join public.activities a on a.id=p.activity_id where a.metadata->>'series_key'='2026-christmas' and (p.payment_status<>'exempt' or p.fee_amount<>0 or p.paid_amount<>0)),0,'all synthetic applications remain free');
select is((select (r->>'remaining')::integer from jsonb_array_elements(public.mission_christmas_2026_public_catalog()->'activities') r where r->>'activity_key'='261225-christmas-open-table'),19,'public remaining seats reflect cancellation and waitlist resubmission');
select * from finish();
rollback;
