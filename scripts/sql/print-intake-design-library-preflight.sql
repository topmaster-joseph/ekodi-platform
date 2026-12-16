SELECT
  to_regclass('public.print_design_library') IS NULL
    AND NOT EXISTS(SELECT 1 FROM storage.buckets WHERE id='ekodi-print-designs')
    AND NOT EXISTS(SELECT 1 FROM pg_policies WHERE policyname IN ('print_design_storage_owner_read','print_design_storage_owner_insert')) AS fresh,
  to_regclass('public.print_design_library') IS NOT NULL
    AND EXISTS(SELECT 1 FROM storage.buckets WHERE id='ekodi-print-designs' AND NOT public)
    AND (SELECT count(*) FROM pg_policies WHERE policyname IN ('print_design_library_owner_read','print_design_library_owner_insert','print_design_storage_owner_read','print_design_storage_owner_insert'))=4 AS all_present;
