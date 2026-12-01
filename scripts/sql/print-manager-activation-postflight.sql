SELECT
 to_regprocedure('public.print_activate_manager()') IS NOT NULL AS rpc_present,
 (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid='public.print_operator_activation_audit'::regclass) AS audit_rls,
 NOT has_table_privilege('anon','public.print_operator_activation_audit','select') AS anon_audit_private,
 NOT has_table_privilege('authenticated','public.print_operator_activation_audit','insert') AS client_cannot_forge_audit,
 NOT has_table_privilege('authenticated','public.print_service_operators','insert') AS client_cannot_grant,
 NOT has_function_privilege('anon','public.print_activate_manager()','execute') AS anon_cannot_activate,
 has_function_privilege('authenticated','public.print_activate_manager()','execute') AS signed_in_may_request_activation,
 position('public.is_platform_admin()' in pg_get_functiondef('public.print_activate_manager()'::regprocedure))>0 AS verified_platform_authority,
 position('auth.uid()' in pg_get_functiondef('public.print_activate_manager()'::regprocedure))>0 AS user_scoped,
 position('auth.users' in pg_get_functiondef('public.print_activate_manager()'::regprocedure))>0 AS verified_identity_gate;
