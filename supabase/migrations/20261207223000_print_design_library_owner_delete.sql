-- EKODI Print '내 시안': owners may delete their own originals (owner request 2026-12-07).
-- Row and file are owner-only. Platform admins get no cross-owner delete. Submitted print orders
-- keep their own artwork copies (separate bucket), so deleting a library design never touches an order.
-- The file policy requires the catalogue row to still exist, so the client deletes the file first.
BEGIN;

GRANT DELETE ON public.print_design_library TO authenticated;

DROP POLICY IF EXISTS print_design_library_owner_delete ON public.print_design_library;
CREATE POLICY print_design_library_owner_delete ON public.print_design_library FOR DELETE TO authenticated
  USING (owner_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS print_design_storage_owner_delete ON storage.objects;
CREATE POLICY print_design_storage_owner_delete ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'ekodi-print-designs'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (SELECT 1 FROM public.print_design_library d WHERE d.owner_id = (SELECT auth.uid()) AND
      name = d.owner_id::text || '/' || d.id::text || '/original.' || d.file_extension));

COMMIT;
