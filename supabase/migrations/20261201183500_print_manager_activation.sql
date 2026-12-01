-- EKODI PRINT manager self-activation: existing verified platform administrators only.
-- Explicit click only; no email-based role grant, no vendor/payment side effects.
-- Public RPC is separately EXECUTE-granted and fails closed for all other users.

CREATE TABLE IF NOT EXISTS public.print_operator_activation_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  granted_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role='manager'),
  action text NOT NULL CHECK (action='self_activate'),
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.print_operator_activation_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.print_operator_activation_audit FROM anon,authenticated,service_role;
COMMENT ON TABLE public.print_operator_activation_audit IS
  'Service-role-only append-only proof of explicit platform-admin Print manager activation. No public/user DML access.';

CREATE OR REPLACE FUNCTION public.print_activate_manager()
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=''
AS $$
DECLARE
  caller uuid := (select auth.uid());
BEGIN
  -- Never authorize by client request fields, email, unverified JWT user metadata,
  -- or by membership in any Print-only table.
  IF caller IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.profiles p WHERE p.user_id=caller AND p.platform_admin=true
  ) THEN
    RAISE EXCEPTION 'EKODI_PRINT_PLATFORM_ADMIN_REQUIRED' USING ERRCODE='42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id=caller
      AND u.email_confirmed_at IS NOT NULL
      AND coalesce(u.is_anonymous,false)=false
      AND u.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION 'EKODI_PRINT_VERIFIED_ACCOUNT_REQUIRED' USING ERRCODE='42501';
  END IF;

  -- Do not update other people's grants. Explicit self-activation only.
  INSERT INTO public.print_service_operators(user_id,role,active,granted_by,granted_at)
  VALUES(caller,'manager',true,caller,now())
  ON CONFLICT(user_id) DO UPDATE
    SET role='manager',active=true,granted_by=EXCLUDED.granted_by,granted_at=now()
    WHERE print_service_operators.role<>'manager'
       OR print_service_operators.active=false;

  INSERT INTO public.print_operator_activation_audit
    (actor_user_id,granted_user_id,role,action)
  VALUES(caller,caller,'manager','self_activate');

  RETURN jsonb_build_object('active',true,'role','manager');
END;
$$;

REVOKE ALL ON FUNCTION public.print_activate_manager() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.print_activate_manager() TO authenticated;

COMMENT ON FUNCTION public.print_activate_manager() IS
  'Explicit one-click self-activation by previously verified central EKODI platform admins only. Never charges, grants another identity, or sends vendor orders.';
