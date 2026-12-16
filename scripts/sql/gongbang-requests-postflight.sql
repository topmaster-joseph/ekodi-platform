-- Read-only proof that the Gongbang phase-2 schema is live and closed to anonymous callers.
select jsonb_build_object(
  'requests_table', to_regclass('public.gongbang_requests') is not null,
  'requests_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.gongbang_requests')), false),
  'partners_table', to_regclass('public.gongbang_partner_applications') is not null,
  'partners_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.gongbang_partner_applications')), false),
  'anon_no_select_requests', not has_table_privilege('anon', 'public.gongbang_requests', 'select'),
  'anon_no_select_partners', not has_table_privilege('anon', 'public.gongbang_partner_applications', 'select'),
  'auth_no_delete', not has_table_privilege('authenticated', 'public.gongbang_requests', 'delete'),
  'policies', (select count(*) = 6 from pg_policies where schemaname = 'public' and tablename in ('gongbang_requests', 'gongbang_partner_applications')),
  'guard_trigger', exists(select 1 from pg_trigger where tgname = 'gongbang_requests_guard' and not tgisinternal),
  'admin_rpc', to_regprocedure('public.gongbang_admin_requests(integer)') is not null,
  'admin_rpc_anon_denied', not has_function_privilege('anon', 'public.gongbang_admin_requests(integer)', 'execute'),
  'partner_rpc_anon_denied', not has_function_privilege('anon', 'public.gongbang_admin_partners(integer)', 'execute'),
  'admin_helper', to_regprocedure('public.is_platform_admin()') is not null,
  'staff_table_rls', coalesce((select relrowsecurity from pg_class where oid = to_regclass('public.gongbang_staff')), false),
  'staff_table_closed', not has_table_privilege('authenticated', 'public.gongbang_staff', 'insert') and not has_table_privilege('anon', 'public.gongbang_staff', 'select'),
  'staff_helper', to_regprocedure('public.is_gongbang_staff()') is not null,
  'staff_set_anon_denied', not has_function_privilege('anon', 'public.gongbang_staff_set(text,boolean)', 'execute'),
  'review_uses_staff', exists(select 1 from pg_policies where schemaname='public' and tablename='gongbang_requests' and qual like '%is_gongbang_staff%')
) as result;
