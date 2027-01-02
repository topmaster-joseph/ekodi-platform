select jsonb_build_object(
  'registry_columns', (select count(*) from information_schema.columns where table_schema='church_private' and table_name='members'
     and column_name in ('gender','birth_date','birth_calendar','address','occupation','church_office','baptism_status','baptism_date','baptism_church','previous_church','referrer','household_role','registry_note','left_on'))=14,
  'events_table', to_regclass('church_private.member_registry_events') is not null,
  'events_rls', coalesce((select relrowsecurity from pg_class where oid=to_regclass('church_private.member_registry_events')),false),
  'events_auth_closed', not has_table_privilege('authenticated','church_private.member_registry_events','select'),
  'list', to_regprocedure('public.church_registry_list(text,text,text,integer)') is not null,
  'get', to_regprocedure('public.church_registry_get(text,uuid,uuid)') is not null,
  'upsert', to_regprocedure('public.church_registry_upsert(text,jsonb,uuid)') is not null,
  'event_add', to_regprocedure('public.church_registry_event_add(text,jsonb,uuid)') is not null,
  'anon_no_exec', not has_function_privilege('anon','public.church_registry_list(text,text,text,integer)','execute'),
  'auth_no_exec', not has_function_privilege('authenticated','public.church_registry_upsert(text,jsonb,uuid)','execute'),
  'auditor_role', exists(select 1 from pg_constraint where conname='staff_role_check' and pg_get_constraintdef(oid) like '%site_ai_auditor%'),
  'ministry_roles', exists(select 1 from pg_constraint where conname='staff_role_check' and pg_get_constraintdef(oid) like '%church_media%' and pg_get_constraintdef(oid) like '%church_education%' and pg_get_constraintdef(oid) like '%church_mission%'),
  'self_link', to_regprocedure('public.church_member_self_link(text,uuid,text,jsonb)') is not null
     and not has_function_privilege('authenticated','public.church_member_self_link(text,uuid,text,jsonb)','execute'),
  'staff_manage', to_regprocedure('public.church_staff_manage(text,uuid,text,jsonb,uuid)') is not null
     and not has_function_privilege('authenticated','public.church_staff_manage(text,uuid,text,jsonb,uuid)','execute')
     and not has_function_privilege('anon','public.church_staff_manage(text,uuid,text,jsonb,uuid)','execute'),
  'merge_delete', to_regprocedure('public.church_registry_merge(text,uuid,uuid,uuid)') is not null and to_regprocedure('public.church_registry_delete(text,uuid,uuid)') is not null,
  'committee', to_regclass('church_private.worship_committee') is not null
     and coalesce((select relrowsecurity from pg_class where oid=to_regclass('church_private.worship_committee')),false)
     and not has_table_privilege('authenticated','church_private.worship_committee','select')
) as result;
