-- Read-only proof: owners delete only their own rows/files; anon cannot; no update grant.
SELECT
  has_table_privilege('authenticated','public.print_design_library','DELETE')
    AND NOT has_table_privilege('authenticated','public.print_design_library','UPDATE') AS owner_delete_grant,
  NOT has_table_privilege('anon','public.print_design_library','DELETE') AS anon_denied,
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_design_library_owner_delete'
     AND cmd='DELETE' AND qual LIKE '%uid%' AND qual NOT LIKE '%is_platform_admin%') AS row_owner_only,
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='storage' AND policyname='print_design_storage_owner_delete'
     AND cmd='DELETE' AND qual LIKE '%ekodi-print-designs%' AND qual LIKE '%uid%' AND qual NOT LIKE '%is_platform_admin%') AS file_owner_only,
  EXISTS(SELECT 1 FROM storage.buckets WHERE id='ekodi-print-designs' AND NOT public) AS private_bucket;
