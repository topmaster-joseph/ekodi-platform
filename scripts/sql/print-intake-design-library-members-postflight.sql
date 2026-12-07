-- Read-only proof: members see and write only their own originals; caps and private storage hold.
SELECT
  EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='print_design_library' AND c.relrowsecurity) AS row_security,
  NOT has_table_privilege('anon','public.print_design_library','SELECT') AND NOT has_table_privilege('anon','public.print_design_library','INSERT') AS anon_denied,
  NOT has_table_privilege('authenticated','public.print_design_library','UPDATE') AND NOT has_table_privilege('authenticated','public.print_design_library','DELETE') AS no_update_delete,
  (SELECT count(*) FROM pg_policies WHERE policyname IN ('print_design_library_owner_read','print_design_storage_owner_read','print_design_storage_owner_insert')
     AND coalesce(qual,with_check,'') LIKE '%uid%' AND coalesce(qual,with_check,'') NOT LIKE '%is_platform_admin%')=3 AS owner_only_member_access,
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_design_library_owner_insert'
     AND with_check LIKE '%uid%' AND with_check LIKE '%print_design_member_quota_ok%') AS member_quota_enforced,
  EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname='print_design_member_quota_ok' AND p.prosecdef
     AND coalesce(array_to_string(p.proconfig,','),'') LIKE '%search_path=%')
    AND NOT has_function_privilege('anon','public.print_design_member_quota_ok(integer)','execute') AS quota_function_locked,
  EXISTS(SELECT 1 FROM storage.buckets WHERE id='ekodi-print-designs' AND NOT public AND file_size_limit=20971520) AS private_bucket;
