-- Isolated development database only (개선 아이디어 반영 보상, 2026-12-11).
-- Apply all point migrations first, then execute INSIDE BEGIN ... ROLLBACK.
DO $idea$
DECLARE
  a1 text := 'ekodi-admin:owner@example.invalid';
  v_auth uuid; v_member uuid; v_stranger uuid; v jsonb; v_err text; v_bal bigint; i integer;
BEGIN
  INSERT INTO auth.users(id,created_at,email_confirmed_at) VALUES(gen_random_uuid(),now(),now()) RETURNING id INTO v_auth;
  INSERT INTO auth.users(id,created_at,email_confirmed_at) VALUES(gen_random_uuid(),now(),now()) RETURNING id INTO v_stranger;
  INSERT INTO public.people(ekodi_id,display_name) VALUES('idea-'||replace(gen_random_uuid()::text,'-',''),'Idea A') RETURNING id INTO v_member;
  INSERT INTO public.login_identities(person_id,auth_user_id,provider,provider_subject,email)
    VALUES(v_member,v_auth,'qa-idea',gen_random_uuid()::text,'idea@example.invalid');

  -- The migration seeds the common site that receives idea rewards.
  IF NOT EXISTS(SELECT 1 FROM public.ekodi_point_sites WHERE site_id='ekodi' AND enabled) THEN RAISE EXCEPTION 'ekodi site missing'; END IF;

  -- One super-admin confirmation pays the tier amount (owner decision 2026-12-11).
  v := public.ekodi_points_admin_award_idea(a1,v_auth,'fb_abcdef123456','medium','반영 완료');
  IF (v->>'awarded')::boolean IS NOT TRUE OR (v->>'points')::int<>300 THEN RAISE EXCEPTION 'medium award: %',v; END IF;
  SELECT balance INTO v_bal FROM public.ekodi_point_wallets WHERE site_id='ekodi' AND user_id=v_member;
  IF v_bal<>300 THEN RAISE EXCEPTION 'balance after medium: %',v_bal; END IF;

  -- The same idea is never paid twice.
  v := public.ekodi_points_admin_award_idea(a1,v_auth,'fb_abcdef123456','large',NULL);
  IF (v->>'awarded')::boolean OR v->>'reason'<>'DUPLICATE' THEN RAISE EXCEPTION 'duplicate paid: %',v; END IF;
  SELECT balance INTO v_bal FROM public.ekodi_point_wallets WHERE site_id='ekodi' AND user_id=v_member;
  IF v_bal<>300 THEN RAISE EXCEPTION 'balance after duplicate: %',v_bal; END IF;

  -- An unlinked login, bad tier, bad id or non-admin actor is refused.
  v_err := NULL; BEGIN PERFORM public.ekodi_points_admin_award_idea(a1,v_stranger,'fb_zzzzzz999999','small',NULL);
  EXCEPTION WHEN raise_exception THEN v_err := SQLERRM; END;
  IF v_err IS DISTINCT FROM 'POINT_IDENTITY_NOT_LINKED' THEN RAISE EXCEPTION 'unlinked identity: %',v_err; END IF;
  v_err := NULL; BEGIN PERFORM public.ekodi_points_admin_award_idea(a1,v_auth,'fb_zzzzzz999999','huge',NULL);
  EXCEPTION WHEN raise_exception THEN v_err := SQLERRM; END;
  IF v_err IS DISTINCT FROM 'INVALID_ADMIN_IDEA' THEN RAISE EXCEPTION 'bad tier: %',v_err; END IF;
  v_err := NULL; BEGIN PERFORM public.ekodi_points_admin_award_idea(a1,v_auth,'x; drop','small',NULL);
  EXCEPTION WHEN raise_exception THEN v_err := SQLERRM; END;
  IF v_err IS DISTINCT FROM 'INVALID_ADMIN_IDEA' THEN RAISE EXCEPTION 'bad id: %',v_err; END IF;
  v_err := NULL; BEGIN PERFORM public.ekodi_points_admin_award_idea('someone',v_auth,'fb_zzzzzz999999','small',NULL);
  EXCEPTION WHEN raise_exception THEN v_err := SQLERRM; END;
  IF v_err IS DISTINCT FROM 'ADMIN_ACTOR_REQUIRED' THEN RAISE EXCEPTION 'non-admin actor: %',v_err; END IF;

  -- At most 10 idea rewards per person per 30 days.
  FOR i IN 1..9 LOOP PERFORM public.ekodi_points_admin_award_idea(a1,v_auth,'fb_loop'||lpad(i::text,6,'0'),'small',NULL); END LOOP;
  v_err := NULL; BEGIN PERFORM public.ekodi_points_admin_award_idea(a1,v_auth,'fb_loop000010','small',NULL);
  EXCEPTION WHEN raise_exception THEN v_err := SQLERRM; END;
  IF v_err IS DISTINCT FROM 'POINT_IDEA_REWARD_LIMIT' THEN RAISE EXCEPTION 'monthly limit: %',v_err; END IF;
  SELECT balance INTO v_bal FROM public.ekodi_point_wallets WHERE site_id='ekodi' AND user_id=v_member;
  IF v_bal<>1200 THEN RAISE EXCEPTION 'final balance: %',v_bal; END IF;

  -- Every payout is on the tamper-evident admin audit chain; reconciliation stays clean.
  IF (SELECT count(*) FROM ekodi_points_private.admin_audit WHERE action='idea_reward')<>10 THEN RAISE EXCEPTION 'audit rows missing'; END IF;
  IF EXISTS(SELECT 1 FROM ekodi_points_private.wallet_reconciliation()) THEN RAISE EXCEPTION 'ledger drift'; END IF;
  -- Browser roles cannot call it.
  IF has_function_privilege('authenticated','public.ekodi_points_admin_award_idea(text,uuid,text,text,text)','execute')
     OR has_function_privilege('anon','public.ekodi_points_admin_award_idea(text,uuid,text,text,text)','execute')
  THEN RAISE EXCEPTION 'browser role can award ideas'; END IF;
END $idea$;
SELECT 'POINT_IDEA_REWARDS_SMOKE_PASS' AS result;
