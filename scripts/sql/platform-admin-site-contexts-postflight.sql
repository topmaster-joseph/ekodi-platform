select jsonb_build_object(
  'function', to_regprocedure('public.current_site_activity_contexts()') is not null,
  'platform_rows', position('platform_admin_active'', true' in pg_get_functiondef('public.current_site_activity_contexts()'::regprocedure)) > 0,
  'google_proof', position('g.provider = ''google''' in pg_get_functiondef('public.current_site_activity_contexts()'::regprocedure)) > 0,
  'anon_no_exec', not has_function_privilege('anon','public.current_site_activity_contexts()','execute'),
  'auth_exec', has_function_privilege('authenticated','public.current_site_activity_contexts()','execute')
) as result;
