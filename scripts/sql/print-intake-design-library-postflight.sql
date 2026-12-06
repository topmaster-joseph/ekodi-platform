SELECT
  EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname='print_design_library' AND c.relrowsecurity) AS row_security,
  NOT has_table_privilege('anon','public.print_design_library','SELECT') AND NOT has_table_privilege('anon','public.print_design_library','INSERT') AS anon_denied,
  has_table_privilege('authenticated','public.print_design_library','SELECT') AND has_table_privilege('authenticated','public.print_design_library','INSERT') AND NOT has_table_privilege('authenticated','public.print_design_library','UPDATE') AND NOT has_table_privilege('authenticated','public.print_design_library','DELETE') AS bounded_grants,
  EXISTS(SELECT 1 FROM storage.buckets WHERE id='ekodi-print-designs' AND NOT public AND file_size_limit=20971520 AND allowed_mime_types @> ARRAY['application/pdf','image/png','image/jpeg']) AS private_bucket,
  (SELECT count(*) FROM pg_policies WHERE policyname IN ('print_design_library_owner_read','print_design_library_owner_insert','print_design_storage_owner_read','print_design_storage_owner_insert') AND coalesce(qual,with_check,'') LIKE '%is_platform_admin%' AND coalesce(qual,with_check,'') LIKE '%uid%')=4 AS scoped_policies,
  EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='public.print_design_library'::regclass AND contype='u') AS duplicate_guard;
