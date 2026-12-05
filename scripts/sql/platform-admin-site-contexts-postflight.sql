-- Re-release 2026-12-06: first dispatch hit a transient Supabase 502 at the development step.
select jsonb_build_object(
  'function', to_regprocedure('public.current_site_activity_contexts()') is not null,
  'single_rule', position('ekodi_platform_admin_for_auth_user(v_user_id)' in pg_get_functiondef('public.current_site_activity_contexts()'::regprocedure)) > 0,
  'platform_rows', position('platform_admin_active'', true' in pg_get_functiondef('public.current_site_activity_contexts()'::regprocedure)) > 0,
  'rule_function', to_regprocedure('public.ekodi_platform_admin_for_auth_user(uuid)') is not null,
  'google_proof', position('li.provider = ''google''' in pg_get_functiondef('public.ekodi_platform_admin_for_auth_user(uuid)'::regprocedure)) > 0,
  'rule_not_public', not has_function_privilege('authenticated','public.ekodi_platform_admin_for_auth_user(uuid)','execute'),
  'anon_no_exec', not has_function_privilege('anon','public.current_site_activity_contexts()','execute'),
  'auth_exec', has_function_privilege('authenticated','public.current_site_activity_contexts()','execute')
) as result;
