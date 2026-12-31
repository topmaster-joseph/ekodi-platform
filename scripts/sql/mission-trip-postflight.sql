-- MISSION-TRIP-MODULE-001 read-only postflight: objects exist, RLS on, grants least-privilege, seed published.
select jsonb_build_object(
  'tables',(select count(*)=5 from pg_tables where schemaname='public' and tablename in ('mission_trip_posts','mission_trip_votes','mission_trip_interests','mission_trip_application_details','mission_trip_audit') and rowsecurity),
  'anon_no_table_access',not exists(select 1 from information_schema.role_table_grants where grantee in ('anon','authenticated') and table_schema='public' and table_name like 'mission_trip_%'),
  'public_rpcs',has_function_privilege('anon','public.mission_trip_public_snapshot(text,text)','execute') and has_function_privilege('anon','public.mission_trip_public_list(text)','execute'),
  'member_rpcs_not_anon',not has_function_privilege('anon','public.mission_trip_apply(text,jsonb,boolean,text)','execute') and not has_function_privilege('anon','public.mission_trip_admin_state(text,text)','execute'),
  'member_rpcs_authenticated',has_function_privilege('authenticated','public.mission_trip_apply(text,jsonb,boolean,text)','execute'),
  'travel_cohosts',(select rowsecurity from pg_tables where schemaname='public' and tablename='mission_trip_cohosts') and has_function_privilege('anon','public.travel_public_list(text)','execute') and not has_function_privilege('anon','public.mission_trip_admin_set_cohost(text,text,boolean,text,text)','execute'),
  -- Org codes map to workspace tenants (church tenant slug is ekodi-church). Which orgs co-host is operator data, not checked here.
  'travel_org_codes',to_regprocedure('public.travel_org_tenant(text)') is not null and to_regprocedure('public.travel_org_code(text)') is not null,
  'masked_applicants',has_function_privilege('anon','public.activity_public_applicants(text,text)','execute') and not has_function_privilege('anon','public.activity_mask_phone(text)','execute'),
  'guest_apply_anon_only',has_function_privilege('anon','public.mission_trip_guest_apply(text,jsonb,text)','execute') and not has_function_privilege('authenticated','public.mission_trip_guest_apply(text,jsonb,text)','execute'),
  'seed_text_clean',not exists(select 1 from public.activities a where a.metadata->>'series_key'='mission-trip' and position(chr(65533) in (a.metadata->'plan')::text)>0),
  'fukuoka_dates_budget',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='2' and a.metadata->'plan'->'basic'->>'startDate' is distinct from '2027-01-17'),
  'fukuoka_new_year_sea',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='3' and a.metadata->'plan'->'basic'->>'startDate' is distinct from '2027-01-17'),
  'fukuoka_train_saver',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='4' and a.metadata->'plan'->'budget'->>'subsidyPerPerson' is distinct from '52000'),
  'fukuoka_ferry_subsidy10',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='5' and a.metadata->'plan'->'budget'->>'subsidyPerPerson' is distinct from '52000'),
  'fukuoka_dates_0117',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='6' and a.metadata->'plan'->'basic'->>'startDate' is distinct from '2027-01-17'),
  'fukuoka_saver',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='7' and a.metadata->'plan'->'budget'->>'subsidyPerPerson' is distinct from '52000'),
  'fukuoka_seven',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and a.metadata->>'revision'='8' and a.metadata->'plan'->'budget'->>'subsidyPerPerson' is distinct from '52000'),
  'fukuoka_ferry_onsen',not exists(select 1 from public.activities a where a.metadata->>'trip_slug'='2027-fukuoka' and coalesce(a.metadata->>'revision','1')='1' and not (a.metadata->'plan'->'polls' @> '[{"key":"onsen"}]'::jsonb)),
  -- Read-only postflight role cannot execute RPCs; inspect the seed row directly.
  'seed_published',exists(select 1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='mission-trip' and a.metadata->>'trip_slug'='2027-fukuoka' and a.status='published' and a.visibility='public' and a.registration_open)
) as result;
