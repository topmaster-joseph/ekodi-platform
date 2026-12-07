-- Records public.is_platform_admin() in migration history so the print design
-- library (20261207011000) replays on a fresh database and on DEV.
-- The body is the production definition read on 2026-12-07. It is created only
-- when absent, so an existing (production) definition is never replaced.
DO $helper$
BEGIN
  IF to_regprocedure('public.is_platform_admin()') IS NULL THEN
    EXECUTE $def$
      CREATE FUNCTION public.is_platform_admin()
       RETURNS boolean
       LANGUAGE sql
       STABLE SECURITY DEFINER
       SET search_path TO 'public'
      AS $fn$
        select exists(
          select 1
          from public.profiles p
          where p.user_id = auth.uid()
            and p.platform_admin = true
        )
      $fn$
    $def$;
    REVOKE ALL ON FUNCTION public.is_platform_admin() FROM PUBLIC;
    REVOKE ALL ON FUNCTION public.is_platform_admin() FROM anon;
    GRANT EXECUTE ON FUNCTION public.is_platform_admin() TO authenticated, service_role;
  END IF;
END
$helper$;
