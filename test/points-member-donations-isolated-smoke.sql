-- Isolated development database only (활동포인트 회원 기부 전환, 2026-12-11).
-- Apply all point migrations first, then execute INSIDE BEGIN ... ROLLBACK.
DO $give$
DECLARE
  v_auth uuid; v_other_auth uuid; v_member uuid; v_other uuid; v_campaign uuid; v_off uuid; v jsonb; v_err text; v_bal bigint;
BEGIN
  INSERT INTO auth.users(id,created_at,email_confirmed_at) VALUES(gen_random_uuid(),now(),now()) RETURNING id INTO v_auth;
  INSERT INTO auth.users(id,created_at,email_confirmed_at) VALUES(gen_random_uuid(),now(),now()) RETURNING id INTO v_other_auth;
  INSERT INTO public.people(ekodi_id,display_name) VALUES('give-'||replace(gen_random_uuid()::text,'-',''),'Give A') RETURNING id INTO v_member;
  INSERT INTO public.people(ekodi_id,display_name) VALUES('give-'||replace(gen_random_uuid()::text,'-',''),'Give B') RETURNING id INTO v_other;
  INSERT INTO public.login_identities(person_id,auth_user_id,provider,provider_subject,email)
    VALUES(v_member,v_auth,'qa-give',gen_random_uuid()::text,'give-a@example.invalid'),
          (v_other,v_other_auth,'qa-give',gen_random_uuid()::text,'give-b@example.invalid');
  INSERT INTO public.ekodi_point_wallets(site_id,user_id,balance,updated_at) VALUES('ekodi',v_member,300,now()),('ekodi',v_other,900,now());
  INSERT INTO public.ekodi_point_donation_campaigns(site_id,title,recipient_name,enabled) VALUES('ekodi','성탄 이웃사랑','에코디교회',true) RETURNING campaign_id INTO v_campaign;
  INSERT INTO public.ekodi_point_donation_campaigns(site_id,title,recipient_name,enabled) VALUES('ekodi','종료 캠페인','에코디교회',false) RETURNING campaign_id INTO v_off;

  -- Anonymous callers are refused.
  PERFORM set_config('request.jwt.claim.sub','',true);
  BEGIN PERFORM public.ekodi_points_my_donate(v_campaign,1,'donate:anonymous01'); RAISE EXCEPTION 'anon donated';
  EXCEPTION WHEN others THEN GET STACKED DIAGNOSTICS v_err=MESSAGE_TEXT; IF v_err<>'POINTS_AUTH_REQUIRED' THEN RAISE; END IF; END;

  PERFORM set_config('request.jwt.claim.sub',v_auth::text,true);
  IF jsonb_array_length(public.ekodi_points_open_donation_campaigns('ekodi'))<>1 THEN RAISE EXCEPTION 'open list must hide disabled campaigns'; END IF;

  v := public.ekodi_points_my_donate(v_campaign,100,'donate:member000001');
  IF (v->>'donated')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'donation failed: %',v; END IF;
  SELECT balance INTO v_bal FROM public.ekodi_point_wallets WHERE site_id='ekodi' AND user_id=v_member;
  IF v_bal<>200 THEN RAISE EXCEPTION 'own balance: %',v_bal; END IF;
  SELECT balance INTO v_bal FROM public.ekodi_point_wallets WHERE site_id='ekodi' AND user_id=v_other;
  IF v_bal<>900 THEN RAISE EXCEPTION 'other wallet touched: %',v_bal; END IF;

  v := public.ekodi_points_my_donate(v_campaign,100,'donate:member000001');
  IF v->>'reason'<>'DUPLICATE' THEN RAISE EXCEPTION 'duplicate not refused: %',v; END IF;
  v := public.ekodi_points_my_donate(v_campaign,250,'donate:member000002');
  IF v->>'reason'<>'INSUFFICIENT_BALANCE' THEN RAISE EXCEPTION 'overdraw not refused: %',v; END IF;
  BEGIN PERFORM public.ekodi_points_my_donate(v_off,1,'donate:member000003'); RAISE EXCEPTION 'inactive accepted';
  EXCEPTION WHEN others THEN GET STACKED DIAGNOSTICS v_err=MESSAGE_TEXT; IF v_err<>'DONATION_CAMPAIGN_INACTIVE' THEN RAISE; END IF; END;
  BEGIN PERFORM public.ekodi_points_my_donate(v_campaign,5001,'donate:member000004'); RAISE EXCEPTION 'per-call cap ignored';
  EXCEPTION WHEN others THEN GET STACKED DIAGNOSTICS v_err=MESSAGE_TEXT; IF v_err<>'INVALID_POINT_DONATION' THEN RAISE; END IF; END;

  -- 30-day limit: 20,000 P per member.
  UPDATE public.ekodi_point_wallets SET balance=30000 WHERE site_id='ekodi' AND user_id=v_member;
  v := public.ekodi_points_my_donate(v_campaign,5000,'donate:member000005');
  v := public.ekodi_points_my_donate(v_campaign,5000,'donate:member000006');
  v := public.ekodi_points_my_donate(v_campaign,5000,'donate:member000007');
  v := public.ekodi_points_my_donate(v_campaign,5000,'donate:member000008');
  IF v->>'reason'<>'MONTHLY_LIMIT' THEN RAISE EXCEPTION 'monthly limit ignored: %',v; END IF;

  IF (public.ekodi_points_open_donation_campaigns('ekodi')->0->>'donor_count')::int<>1 THEN RAISE EXCEPTION 'donor count'; END IF;
  IF public.ekodi_points_open_donation_campaigns('ekodi')::text ~ v_member::text THEN RAISE EXCEPTION 'donor identity leaked'; END IF;
  RAISE NOTICE 'POINT_MEMBER_DONATIONS_SMOKE_PASS';
END $give$;
select 'POINT_MEMBER_DONATIONS_SMOKE_PASS';
