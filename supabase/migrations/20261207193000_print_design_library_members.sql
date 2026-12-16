-- EKODI Print '내 시안' library: open to every signed-in EKODI member (owner approved 2026-12-07).
-- Owner-only rows and files for everyone; platform admins keep their own rows only (no cross-owner read).
-- Non-admin members are capped (30 originals, 150 MB declared) to protect free-plan storage.
-- Policy names are kept so existing pre/postflight probes and the storage path contract stay valid.
-- No table/column drop, no UPDATE/DELETE grant, no change to bucket privacy or per-file 20 MB limit.
BEGIN;

CREATE OR REPLACE FUNCTION public.print_design_member_quota_ok(p_new_bytes integer)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (SELECT auth.uid()) IS NOT NULL
     AND p_new_bytes BETWEEN 1 AND 20971520
     AND (SELECT count(*) FROM public.print_design_library d WHERE d.owner_id = (SELECT auth.uid())) < 30
     AND (SELECT coalesce(sum(d.byte_size), 0) FROM public.print_design_library d WHERE d.owner_id = (SELECT auth.uid()))
         + p_new_bytes <= 157286400;
$$;
REVOKE ALL ON FUNCTION public.print_design_member_quota_ok(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.print_design_member_quota_ok(integer) TO authenticated;

DROP POLICY IF EXISTS print_design_library_owner_read ON public.print_design_library;
CREATE POLICY print_design_library_owner_read ON public.print_design_library FOR SELECT TO authenticated
  USING (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS print_design_library_owner_insert ON public.print_design_library;
CREATE POLICY print_design_library_owner_insert ON public.print_design_library FOR INSERT TO authenticated
  WITH CHECK (owner_id = (SELECT auth.uid())
    AND ((SELECT public.is_platform_admin()) OR public.print_design_member_quota_ok(byte_size)));

DROP POLICY IF EXISTS print_design_storage_owner_read ON storage.objects;
CREATE POLICY print_design_storage_owner_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'ekodi-print-designs'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.print_design_library d WHERE d.owner_id = (SELECT auth.uid()) AND
      name = d.owner_id::text || '/' || d.id::text || '/original.' || d.file_extension));

DROP POLICY IF EXISTS print_design_storage_owner_insert ON storage.objects;
CREATE POLICY print_design_storage_owner_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'ekodi-print-designs'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.print_design_library d WHERE d.owner_id = (SELECT auth.uid()) AND
      name = d.owner_id::text || '/' || d.id::text || '/original.' || d.file_extension));

COMMIT;
