-- Read-only. fresh: the library is still platform-admin gated. all_present: member access already applied.
SELECT
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_design_library_owner_read' AND qual LIKE '%is_platform_admin%')
    AND to_regprocedure('public.print_design_member_quota_ok(integer)') IS NULL AS fresh,
  EXISTS(SELECT 1 FROM pg_policies WHERE schemaname='public' AND policyname='print_design_library_owner_read' AND qual NOT LIKE '%is_platform_admin%' AND qual LIKE '%uid%')
    AND to_regprocedure('public.print_design_member_quota_ok(integer)') IS NOT NULL AS all_present;
