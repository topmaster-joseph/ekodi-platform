-- Draft source for #11269. Deploy only through dedicated guarded migration.
-- Owner-private, immutable design registration before any quote or order.
CREATE OR REPLACE FUNCTION public.print_design_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.profiles p JOIN auth.users u ON u.id=p.user_id
  WHERE p.user_id=(select auth.uid()) AND p.platform_admin=true
    AND u.email_confirmed_at IS NOT NULL AND coalesce(u.is_anonymous,false)=false
    AND u.deleted_at IS NULL
 );
$$;
REVOKE ALL ON FUNCTION public.print_design_admin() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.print_design_admin() TO authenticated;

CREATE TABLE IF NOT EXISTS public.print_saved_designs (
 id uuid PRIMARY KEY,
 owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
 product_key text NOT NULL CHECK (product_key IN ('cards','banners','flyers','posters','stickers','booklets')),
 title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 80),
 format_label text NOT NULL CHECK (char_length(btrim(format_label)) BETWEEN 1 AND 120),
 mime_type text NOT NULL CHECK (mime_type IN ('application/pdf','image/png','image/jpeg')),
 byte_size integer NOT NULL CHECK (byte_size BETWEEN 1 AND 20971520),
 sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(owner_id,product_key,title,format_label,sha256)
);
ALTER TABLE public.print_saved_designs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_saved_designs FROM anon,authenticated;
GRANT SELECT,INSERT ON public.print_saved_designs TO authenticated;
CREATE INDEX IF NOT EXISTS print_saved_designs_owner_recent ON public.print_saved_designs(owner_id,created_at DESC);
CREATE POLICY print_saved_design_owner_read ON public.print_saved_designs FOR SELECT TO authenticated
 USING(owner_id=(select auth.uid()) AND (select public.print_design_admin()));
CREATE POLICY print_saved_design_owner_insert ON public.print_saved_designs FOR INSERT TO authenticated
 WITH CHECK(owner_id=(select auth.uid()) AND (select public.print_design_admin()));

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 VALUES('ekodi-print-designs','ekodi-print-designs',false,20971520,ARRAY['image/jpeg','image/png','application/pdf'])
 ON CONFLICT(id) DO NOTHING;
CREATE POLICY print_saved_design_file_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='ekodi-print-designs' AND (select public.print_design_admin())
 AND EXISTS(SELECT 1 FROM public.print_saved_designs d
 WHERE d.owner_id=(select auth.uid()) AND name=d.owner_id::text||'/'||d.id::text||'.'||CASE d.mime_type WHEN 'image/png' THEN 'png' WHEN 'image/jpeg' THEN 'jpg' ELSE 'pdf' END));
CREATE POLICY print_saved_design_file_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='ekodi-print-designs' AND (select public.print_design_admin())
 AND EXISTS(SELECT 1 FROM public.print_saved_designs d
 WHERE d.owner_id=(select auth.uid()) AND name=d.owner_id::text||'/'||d.id::text||'.'||CASE d.mime_type WHEN 'image/png' THEN 'png' WHEN 'image/jpeg' THEN 'jpg' ELSE 'pdf' END));
COMMENT ON TABLE public.print_saved_designs IS 'Private owner-only immutable design metadata. A row alone is not proof of file registration. Client must verify authenticated original hash. No order or payment.';
