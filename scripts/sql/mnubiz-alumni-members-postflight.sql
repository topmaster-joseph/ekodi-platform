select jsonb_build_object(
  'table', to_regclass('public.mnubiz_alumni_members') is not null,
  'rls', coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.mnubiz_alumni_members')),false),
  'anon_closed', not has_table_privilege('anon','public.mnubiz_alumni_members','select'),
  'auth_closed', not has_table_privilege('authenticated','public.mnubiz_alumni_members','select'),
  'me', to_regprocedure('public.mnubiz_alumni_me()') is not null,
  'directory', to_regprocedure('public.mnubiz_alumni_directory()') is not null,
  'grade', to_regprocedure('public.mnubiz_alumni_admin_set_grade(uuid,text,text)') is not null,
  'system_column', exists(select 1 from information_schema.columns where table_schema='public' and table_name='mnubiz_alumni_members' and column_name='is_system'),
  'self_register', to_regprocedure('public.mnubiz_alumni_self_register(text,text)') is not null and not has_function_privilege('anon','public.mnubiz_alumni_self_register(text,text)','execute'),
  'birth_address', (select count(*) from information_schema.columns where table_schema='public' and table_name='mnubiz_alumni_members' and column_name in ('birth_date','address','show_birth_date','show_address'))=4,
  'shared_profile', to_regclass('public.ekodi_person_profiles') is not null and coalesce((select relrowsecurity from pg_class where oid=to_regclass('public.ekodi_person_profiles')),false) and not has_table_privilege('authenticated','public.ekodi_person_profiles','select'),
  'share_consent', to_regprocedure('public.ekodi_profile_consent(text,text[],text)') is not null and not has_function_privilege('anon','public.ekodi_profile_consent(text,text[],text)','execute') and exists(select 1 from public.ekodi_profile_share_sites where site_key='mnubiz' and enabled),
  'sync_closed', not has_function_privilege('authenticated','public.ekodi_profile_sync_site(uuid,text)','execute'),
  'anon_no_exec', not has_function_privilege('anon','public.mnubiz_alumni_directory()','execute')
) as result;
