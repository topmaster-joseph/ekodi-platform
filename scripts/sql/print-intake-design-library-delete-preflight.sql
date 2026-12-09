-- Read-only. fresh: owners cannot delete yet. all_present: owner delete already applied.
SELECT
  NOT EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_design_library_owner_delete')
    AND NOT has_table_privilege('authenticated','public.print_design_library','DELETE') AS fresh,
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_design_library_owner_delete')
    AND EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='storage' AND policyname='print_design_storage_owner_delete')
    AND has_table_privilege('authenticated','public.print_design_library','DELETE') AS all_present;
