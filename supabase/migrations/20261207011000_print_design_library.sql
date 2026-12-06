-- Private, order-independent original artwork catalog. No quote or payment mutation.
BEGIN;
CREATE TABLE IF NOT EXISTS public.print_design_library (
  id uuid PRIMARY KEY,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  product_key text NOT NULL CHECK(product_key IN ('cards','banners','flyers','posters','stickers','booklets')),
  title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 80),
  format_label text NOT NULL CHECK(length(btrim(format_label)) BETWEEN 1 AND 120),
  file_name text NOT NULL CHECK(length(file_name) BETWEEN 1 AND 180),
  file_extension text NOT NULL CHECK(file_extension IN ('pdf','png','jpg')),
  sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
  byte_size integer NOT NULL CHECK(byte_size BETWEEN 1 AND 20971520),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(owner_id,product_key,title,format_label,sha256)
);
CREATE INDEX IF NOT EXISTS print_design_library_owner_idx ON public.print_design_library(owner_id,product_key,created_at DESC);
ALTER TABLE public.print_design_library ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_design_library FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.print_design_library TO authenticated;
CREATE POLICY print_design_library_owner_read ON public.print_design_library FOR SELECT TO authenticated
  USING(owner_id=(select auth.uid()) AND (select public.is_platform_admin()));
CREATE POLICY print_design_library_owner_insert ON public.print_design_library FOR INSERT TO authenticated
  WITH CHECK(owner_id=(select auth.uid()) AND (select public.is_platform_admin()));
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('ekodi-print-designs','ekodi-print-designs',false,20971520,ARRAY['image/jpeg','image/png','application/pdf'])
ON CONFLICT(id) DO NOTHING;
CREATE POLICY print_design_storage_owner_read ON storage.objects FOR SELECT TO authenticated
  USING(bucket_id='ekodi-print-designs' AND (select public.is_platform_admin())
    AND (storage.foldername(name))[1]=(select auth.uid())::text
    AND EXISTS(SELECT 1 FROM public.print_design_library d WHERE d.owner_id=(select auth.uid()) AND
      name=d.owner_id::text||'/'||d.id::text||'/original.'||d.file_extension));
CREATE POLICY print_design_storage_owner_insert ON storage.objects FOR INSERT TO authenticated
  WITH CHECK(bucket_id='ekodi-print-designs' AND (select public.is_platform_admin())
    AND (storage.foldername(name))[1]=(select auth.uid())::text
    AND EXISTS(SELECT 1 FROM public.print_design_library d WHERE d.owner_id=(select auth.uid()) AND
      name=d.owner_id::text||'/'||d.id::text||'/original.'||d.file_extension));
COMMIT;
