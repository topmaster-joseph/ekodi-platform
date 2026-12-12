-- MISSION-TRIP-MODULE-001 read-only postflight: objects exist, RLS on, grants least-privilege, seed published.
select jsonb_build_object(
  'tables',(select count(*)=5 from pg_tables where schemaname='public' and tablename in ('mission_trip_posts','mission_trip_votes','mission_trip_interests','mission_trip_application_details','mission_trip_audit') and rowsecurity),
  'anon_no_table_access',not exists(select 1 from information_schema.role_table_grants where grantee in ('anon','authenticated') and table_schema='public' and table_name like 'mission_trip_%'),
  'public_rpcs',has_function_privilege('anon','public.mission_trip_public_snapshot(text,text)','execute') and has_function_privilege('anon','public.mission_trip_public_list(text)','execute'),
  'member_rpcs_not_anon',not has_function_privilege('anon','public.mission_trip_apply(text,jsonb,boolean,text)','execute') and not has_function_privilege('anon','public.mission_trip_admin_state(text,text)','execute'),
  'member_rpcs_authenticated',has_function_privilege('authenticated','public.mission_trip_apply(text,jsonb,boolean,text)','execute'),
  'seed_published',(select coalesce((public.mission_trip_public_snapshot('2027-fukuoka')->>'ok')::boolean,false))
) as result;
