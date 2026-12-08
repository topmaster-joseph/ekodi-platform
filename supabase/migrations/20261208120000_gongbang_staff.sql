-- EKODI GONGBANG staff role (owner decision 2026-12-08, option 1): a narrow '공방 담당자' role that can
-- read every Gongbang request/partner application and set their status and reply — nothing else.
-- Platform admins keep full rights and are the only ones who appoint or remove staff.
-- Additive and idempotent; depends on 20261208090000_gongbang_requests.sql.

CREATE TABLE IF NOT EXISTS public.gongbang_staff (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  source text NOT NULL DEFAULT 'owner' CHECK (source IN ('owner','ekodi-auth-browser-ephemeral')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.gongbang_staff ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gongbang_staff FROM anon, authenticated, service_role;
GRANT ALL ON public.gongbang_staff TO service_role;
-- No direct table access for members: appointment goes through the admin-only functions below.

CREATE OR REPLACE FUNCTION public.is_gongbang_staff()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT coalesce((SELECT public.is_platform_admin()), false)
      OR EXISTS (SELECT 1 FROM public.gongbang_staff s WHERE s.user_id = (SELECT auth.uid()));
$$;
REVOKE ALL ON FUNCTION public.is_gongbang_staff() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_gongbang_staff() TO authenticated, service_role;

-- Re-point the review policies from platform admin to Gongbang staff (which includes platform admins).
DROP POLICY IF EXISTS "gongbang_request_owner_or_admin_view" ON public.gongbang_requests;
CREATE POLICY "gongbang_request_owner_or_admin_view" ON public.gongbang_requests
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) OR (select public.is_gongbang_staff()));
DROP POLICY IF EXISTS "gongbang_request_owner_cancel_or_admin" ON public.gongbang_requests;
CREATE POLICY "gongbang_request_owner_cancel_or_admin" ON public.gongbang_requests
  FOR UPDATE TO authenticated
  USING ((select public.is_gongbang_staff()) OR (owner_id = (select auth.uid()) AND status = 'received'))
  WITH CHECK ((select public.is_gongbang_staff()) OR (owner_id = (select auth.uid()) AND status = 'cancelled'));
DROP POLICY IF EXISTS "gongbang_partner_owner_or_admin_view" ON public.gongbang_partner_applications;
CREATE POLICY "gongbang_partner_owner_or_admin_view" ON public.gongbang_partner_applications
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) OR (select public.is_gongbang_staff()));
DROP POLICY IF EXISTS "gongbang_partner_owner_withdraw_or_admin" ON public.gongbang_partner_applications;
CREATE POLICY "gongbang_partner_owner_withdraw_or_admin" ON public.gongbang_partner_applications
  FOR UPDATE TO authenticated
  USING ((select public.is_gongbang_staff()) OR (owner_id = (select auth.uid()) AND status = 'pending'))
  WITH CHECK ((select public.is_gongbang_staff()) OR (owner_id = (select auth.uid()) AND status = 'withdrawn'));

CREATE OR REPLACE FUNCTION public.gongbang_guard_write()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' AND TG_TABLE_NAME = 'gongbang_requests' THEN
    IF (SELECT count(*) FROM public.gongbang_requests r
        WHERE r.owner_id = NEW.owner_id AND r.created_at > now() - interval '1 day') >= 20 THEN
      RAISE EXCEPTION 'EKODI_GONGBANG_DAILY_LIMIT' USING ERRCODE = '54000';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    IF NOT coalesce((SELECT public.is_gongbang_staff()), false) AND NEW.staff_note IS DISTINCT FROM OLD.staff_note THEN
      RAISE EXCEPTION 'EKODI_GONGBANG_STAFF_ONLY' USING ERRCODE = '42501';
    END IF;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.gongbang_admin_requests(p_limit integer DEFAULT 100)
RETURNS TABLE (id uuid, created_at timestamptz, status text, module_key text, item text, quantity integer,
  finish_level text, idea text, reference_min_krw integer, reference_max_krw integer, staff_note text, member_email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce((SELECT public.is_gongbang_staff()), false) THEN
    RAISE EXCEPTION 'EKODI_GONGBANG_ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.id, r.created_at, r.status, r.module_key, r.item, r.quantity, r.finish_level, r.idea,
           r.reference_min_krw, r.reference_max_krw, r.staff_note, u.email::text
    FROM public.gongbang_requests r JOIN auth.users u ON u.id = r.owner_id
    ORDER BY r.created_at DESC
    LIMIT least(greatest(coalesce(p_limit, 100), 1), 500);
END;
$$;

CREATE OR REPLACE FUNCTION public.gongbang_admin_partners(p_limit integer DEFAULT 100)
RETURNS TABLE (id uuid, created_at timestamptz, status text, partner_type text, display_name text, region text,
  crafts text, intro text, portfolio_url text, staff_note text, member_email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce((SELECT public.is_gongbang_staff()), false) THEN
    RAISE EXCEPTION 'EKODI_GONGBANG_ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT p.id, p.created_at, p.status, p.partner_type, p.display_name, p.region, p.crafts, p.intro,
           p.portfolio_url, p.staff_note, u.email::text
    FROM public.gongbang_partner_applications p JOIN auth.users u ON u.id = p.owner_id
    ORDER BY p.created_at DESC
    LIMIT least(greatest(coalesce(p_limit, 100), 1), 500);
END;
$$;

-- Re-created functions restate their Data API privileges (same decisions as the phase-2 migration).
REVOKE ALL ON FUNCTION public.gongbang_guard_write() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gongbang_guard_write() TO service_role;
REVOKE ALL ON FUNCTION public.gongbang_admin_requests(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gongbang_admin_requests(integer) TO authenticated;
REVOKE ALL ON FUNCTION public.gongbang_admin_partners(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gongbang_admin_partners(integer) TO authenticated;

-- Appointment (platform admins only). Staff are listed by account e-mail; only verified accounts qualify.
CREATE OR REPLACE FUNCTION public.gongbang_staff_list()
RETURNS TABLE (user_id uuid, member_email text, source text, created_at timestamptz)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce((SELECT public.is_platform_admin()), false) THEN
    RAISE EXCEPTION 'EKODI_GONGBANG_PLATFORM_ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY SELECT s.user_id, u.email::text, s.source, s.created_at
    FROM public.gongbang_staff s JOIN auth.users u ON u.id = s.user_id ORDER BY s.created_at;
END;
$$;

CREATE OR REPLACE FUNCTION public.gongbang_staff_set(p_email text, p_active boolean)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE target uuid; affected integer := 0;
BEGIN
  IF NOT coalesce((SELECT public.is_platform_admin()), false) THEN
    RAISE EXCEPTION 'EKODI_GONGBANG_PLATFORM_ADMIN_REQUIRED' USING ERRCODE = '42501';
  END IF;
  SELECT u.id INTO target FROM auth.users u
   WHERE lower(u.email) = lower(trim(coalesce(p_email, ''))) AND u.email_confirmed_at IS NOT NULL
     AND u.deleted_at IS NULL AND coalesce(u.is_anonymous, false) = false
   LIMIT 1;
  IF target IS NULL THEN
    RAISE EXCEPTION 'EKODI_GONGBANG_STAFF_ACCOUNT_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;
  IF p_active THEN
    INSERT INTO public.gongbang_staff(user_id, source, granted_by) VALUES (target, 'owner', (SELECT auth.uid()))
      ON CONFLICT (user_id) DO NOTHING;
  ELSE
    DELETE FROM public.gongbang_staff WHERE user_id = target;
  END IF;
  GET DIAGNOSTICS affected = ROW_COUNT;
  RETURN affected;
END;
$$;
REVOKE ALL ON FUNCTION public.gongbang_staff_list() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gongbang_staff_list() TO authenticated;
REVOKE ALL ON FUNCTION public.gongbang_staff_set(text, boolean) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gongbang_staff_set(text, boolean) TO authenticated;
