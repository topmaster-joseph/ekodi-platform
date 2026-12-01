-- Disposable local Supabase CI, no real user data.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);
select is(jsonb_array_length(public.mission_christmas_2026_public_catalog()->'activities'),0,'all draft Christmas rows excluded');
update public.activities a set status='published',visibility='public'
from public.tenants t where t.id=a.workspace_tenant_id and t.slug='ekodimission' and a.activity_key='261225-christmas-open-table';
select is(jsonb_array_length(public.mission_christmas_2026_public_catalog()->'activities'),1,'only published canonical activity is projected');
select is((public.mission_christmas_2026_public_catalog()->'activities'->0->>'remaining')::int,50,'real remaining seats');
select ok(not ((public.mission_christmas_2026_public_catalog()->'activities'->0) ?| array['person_id','phone','email','participants','metadata']),'public projection contains no participant data or private metadata');
select * from finish();
rollback;
