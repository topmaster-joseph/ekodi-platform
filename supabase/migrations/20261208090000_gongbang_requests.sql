-- EKODI GONGBANG phase 2 (#11160): member production requests and maker-partner applications.
-- Additive and idempotent. No payment, no price confirmation, no contact data beyond the
-- signed-in EKODI account (staff reach the member through the account on record).
-- Members read/insert only their own rows; platform admins review and set status.

CREATE TABLE IF NOT EXISTS public.gongbang_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  module_key text NOT NULL CHECK (module_key IN ('craft','digital','goods','food','class','ai','startup')),
  item text NOT NULL CHECK (length(item) BETWEEN 1 AND 60),
  quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 10000),
  finish_level text NOT NULL CHECK (finish_level IN ('basic','standard','premium')),
  idea text NOT NULL DEFAULT '' CHECK (length(idea) <= 1000),
  reference_min_krw integer CHECK (reference_min_krw IS NULL OR reference_min_krw BETWEEN 0 AND 1000000000),
  reference_max_krw integer CHECK (reference_max_krw IS NULL OR reference_max_krw BETWEEN 0 AND 1000000000),
  status text NOT NULL DEFAULT 'received' CHECK (status IN ('received','reviewing','answered','closed','cancelled')),
  staff_note text NOT NULL DEFAULT '' CHECK (length(staff_note) <= 1000),
  terms_version text NOT NULL CHECK (terms_version = 'gongbang-request-2026-12'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (reference_min_krw IS NULL OR reference_max_krw IS NULL OR reference_min_krw <= reference_max_krw)
);
CREATE INDEX IF NOT EXISTS gongbang_requests_owner_recent_idx ON public.gongbang_requests(owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gongbang_requests_status_recent_idx ON public.gongbang_requests(status, created_at DESC);
ALTER TABLE public.gongbang_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gongbang_requests FROM anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.gongbang_requests TO authenticated;
GRANT UPDATE (status, staff_note, updated_at) ON public.gongbang_requests TO authenticated;
GRANT ALL ON public.gongbang_requests TO service_role;

DROP POLICY IF EXISTS "gongbang_request_owner_or_admin_view" ON public.gongbang_requests;
CREATE POLICY "gongbang_request_owner_or_admin_view" ON public.gongbang_requests
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) OR (select public.is_platform_admin()));
DROP POLICY IF EXISTS "gongbang_request_owner_submit" ON public.gongbang_requests;
CREATE POLICY "gongbang_request_owner_submit" ON public.gongbang_requests
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND status = 'received' AND staff_note = ''
    AND terms_version = 'gongbang-request-2026-12');
-- Owners may only cancel their own request while it is still 'received'; admins set any status.
DROP POLICY IF EXISTS "gongbang_request_owner_cancel_or_admin" ON public.gongbang_requests;
CREATE POLICY "gongbang_request_owner_cancel_or_admin" ON public.gongbang_requests
  FOR UPDATE TO authenticated
  USING ((select public.is_platform_admin()) OR (owner_id = (select auth.uid()) AND status = 'received'))
  WITH CHECK ((select public.is_platform_admin()) OR (owner_id = (select auth.uid()) AND status = 'cancelled'));

CREATE TABLE IF NOT EXISTS public.gongbang_partner_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL DEFAULT auth.uid() UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  partner_type text NOT NULL CHECK (partner_type IN ('studio','artist','fabricator','instructor')),
  display_name text NOT NULL CHECK (length(display_name) BETWEEN 2 AND 60),
  region text NOT NULL CHECK (length(region) BETWEEN 2 AND 60),
  crafts text NOT NULL CHECK (length(crafts) BETWEEN 2 AND 200),
  intro text NOT NULL DEFAULT '' CHECK (length(intro) <= 1000),
  portfolio_url text NOT NULL DEFAULT '' CHECK (portfolio_url = '' OR (length(portfolio_url) <= 300 AND portfolio_url ~ '^https://[^\s<>"'']{3,}$')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','withdrawn')),
  staff_note text NOT NULL DEFAULT '' CHECK (length(staff_note) <= 1000),
  terms_version text NOT NULL CHECK (terms_version = 'gongbang-partner-2026-12'),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS gongbang_partner_status_recent_idx ON public.gongbang_partner_applications(status, created_at DESC);
ALTER TABLE public.gongbang_partner_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.gongbang_partner_applications FROM anon, authenticated, service_role;
GRANT SELECT, INSERT ON public.gongbang_partner_applications TO authenticated;
GRANT UPDATE (status, staff_note, updated_at) ON public.gongbang_partner_applications TO authenticated;
GRANT ALL ON public.gongbang_partner_applications TO service_role;

DROP POLICY IF EXISTS "gongbang_partner_owner_or_admin_view" ON public.gongbang_partner_applications;
CREATE POLICY "gongbang_partner_owner_or_admin_view" ON public.gongbang_partner_applications
  FOR SELECT TO authenticated
  USING (owner_id = (select auth.uid()) OR (select public.is_platform_admin()));
DROP POLICY IF EXISTS "gongbang_partner_owner_apply" ON public.gongbang_partner_applications;
CREATE POLICY "gongbang_partner_owner_apply" ON public.gongbang_partner_applications
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = (select auth.uid()) AND status = 'pending' AND staff_note = ''
    AND terms_version = 'gongbang-partner-2026-12');
DROP POLICY IF EXISTS "gongbang_partner_owner_withdraw_or_admin" ON public.gongbang_partner_applications;
CREATE POLICY "gongbang_partner_owner_withdraw_or_admin" ON public.gongbang_partner_applications
  FOR UPDATE TO authenticated
  USING ((select public.is_platform_admin()) OR (owner_id = (select auth.uid()) AND status = 'pending'))
  WITH CHECK ((select public.is_platform_admin()) OR (owner_id = (select auth.uid()) AND status = 'withdrawn'));

-- Abuse guard: at most 20 requests per member per rolling day; owners cannot rewrite staff notes.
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
    IF NOT coalesce((SELECT public.is_platform_admin()), false) AND NEW.staff_note IS DISTINCT FROM OLD.staff_note THEN
      RAISE EXCEPTION 'EKODI_GONGBANG_STAFF_ONLY' USING ERRCODE = '42501';
    END IF;
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.gongbang_guard_write() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gongbang_guard_write() TO service_role;

DROP TRIGGER IF EXISTS gongbang_requests_guard ON public.gongbang_requests;
CREATE TRIGGER gongbang_requests_guard BEFORE INSERT OR UPDATE ON public.gongbang_requests
  FOR EACH ROW EXECUTE FUNCTION public.gongbang_guard_write();
DROP TRIGGER IF EXISTS gongbang_partner_guard ON public.gongbang_partner_applications;
CREATE TRIGGER gongbang_partner_guard BEFORE UPDATE ON public.gongbang_partner_applications
  FOR EACH ROW EXECUTE FUNCTION public.gongbang_guard_write();

-- Staff view with the member's account e-mail, for platform admins only.
CREATE OR REPLACE FUNCTION public.gongbang_admin_requests(p_limit integer DEFAULT 100)
RETURNS TABLE (id uuid, created_at timestamptz, status text, module_key text, item text, quantity integer,
  finish_level text, idea text, reference_min_krw integer, reference_max_krw integer, staff_note text, member_email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce((SELECT public.is_platform_admin()), false) THEN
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
REVOKE ALL ON FUNCTION public.gongbang_admin_requests(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gongbang_admin_requests(integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.gongbang_admin_partners(p_limit integer DEFAULT 100)
RETURNS TABLE (id uuid, created_at timestamptz, status text, partner_type text, display_name text, region text,
  crafts text, intro text, portfolio_url text, staff_note text, member_email text)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce((SELECT public.is_platform_admin()), false) THEN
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
REVOKE ALL ON FUNCTION public.gongbang_admin_partners(integer) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.gongbang_admin_partners(integer) TO authenticated;
