-- EKODI-PRESENCE-WINDOW-001 (2026-12-25 소유자 지시): 모임 출석 QR은 모임 시작 6시간 전부터 시작 6시간 후까지 받는다
-- (이전: 3시간 전 ~ 12시간 후). 주보의 날짜별 주일예배 QR(그 주일 00:01~23:59)은 바뀌지 않는다.
-- 두 함수는 20261213120000_presence_qr_approval.sql 과 시간 범위만 다르다(test/presence-checkin-window.test.mjs 가 확인).
-- 되돌리기: 이 파일을 배포 목록에서 빼고 이전 파일의 두 함수를 다시 적용한다. 자료 변경 없음.

create or replace function public.presence_qr_check_in(p_tenant_slug text,p_actor uuid,p_session uuid,p_token text)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare
  v_tenant uuid; s presence_private.sessions%rowtype;
  v_email text; v_confirmed timestamptz; v_name text; v_central uuid;
  m record; v_obs presence_private.observations%rowtype; v_att text; v_channel text; v_label text; v_display text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null or p_session is null or (p_token is not null and p_token !~ '^[0-9a-f]{40}$') then
    raise exception 'qr_invalid' using errcode='22023';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if v_tenant is null then raise exception 'qr_invalid' using errcode='22023'; end if;
  select * into s from presence_private.sessions where tenant_id=v_tenant and id=p_session;
  if s.id is null or (p_token is not null and (s.qr_token is null or s.qr_token<>p_token)) then
    raise exception 'qr_invalid' using errcode='22023';
  end if;
  if s.status<>'open' then raise exception 'qr_session_not_open' using errcode='22023'; end if;
  if now()<s.starts_at-interval '6 hours' or now()>s.starts_at+interval '6 hours' then
    raise exception 'qr_outside_window' using errcode='22023';
  end if;
  v_channel:=case when p_token is null then 'bulletin' else 'live' end;

  select u.email,u.email_confirmed_at,
         nullif(trim(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'nickname')),'')
    into v_email,v_confirmed,v_name
  from auth.users u where u.id=p_actor;
  if v_email is null or v_confirmed is null then
    raise exception 'identity_required' using errcode='42501';
  end if;
  select li.person_id into v_central from public.login_identities li
   where li.auth_user_id=p_actor and li.status='active' limit 1;

  perform pg_advisory_xact_lock(hashtextextended('presence-qr:'||v_tenant::text||':'||p_actor::text,0));
  select * into m from presence_private.qr_roster_match(v_tenant,p_actor,v_email,v_central);
  v_display:=left(coalesce(m.roster_name,v_name,split_part(v_email,'@',1)),120);

  -- Already counted (approved earlier or recorded by staff)?
  if m.person_id is not null then
    select a.status into v_att from presence_private.attendances a
     where a.tenant_id=v_tenant and a.session_id=s.id and a.person_id=m.person_id and a.status<>'retracted' limit 1;
    if v_att is not null then
      return jsonb_build_object('result','already','status',v_att,'title',s.title,'starts_at',s.starts_at,'name',v_display);
    end if;
  end if;
  select * into v_obs from presence_private.observations o
   where o.tenant_id=v_tenant and o.session_id=s.id and o.claimant_id=p_actor;
  if v_obs.id is not null then
    return jsonb_build_object('result',case v_obs.state when 'linked' then 'already' when 'discarded' then 'rejected' else 'pending' end,
      'title',s.title,'starts_at',s.starts_at,'name',v_display,'requested_at',v_obs.observed_at);
  end if;

  v_label:=left('QR · '||v_display||' · '||left(split_part(v_email,'@',1),3)||'***@'||split_part(v_email,'@',2),100);
  insert into presence_private.observations(tenant_id,session_id,origin,provisional_label,claimant_id,qr_channel,
      requested_status,roster_source,roster_member_ref,suggested_person_id,claimant_name)
  values(v_tenant,s.id,'qr',v_label,p_actor,v_channel,
      case when now()>s.starts_at+interval '30 minutes' then 'late' else 'present' end,
      nullif(m.source,'withdrawn'),m.member_ref,m.person_id,v_display)
  returning * into v_obs;
  insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
  values(v_tenant,p_actor,'qr_request',s.id,jsonb_build_object('observation_id',v_obs.id,'channel',v_channel,'roster_source',m.source));
  return jsonb_build_object('result','pending','title',s.title,'starts_at',s.starts_at,'name',v_display,
    'requested_at',v_obs.observed_at,'roster_matched',m.source is not null and m.source<>'withdrawn');
end;
$$;
revoke all on function public.presence_qr_check_in(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.presence_qr_check_in(text,uuid,uuid,text) to service_role;

create or replace function public.presence_open_sessions(p_tenant_slug text,p_actor uuid)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null then raise exception 'identity_required' using errcode='42501'; end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  return jsonb_build_object('sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at) order by s.starts_at)
    from presence_private.sessions s where s.tenant_id=v_tenant and s.status='open'
     and now() between s.starts_at-interval '6 hours' and s.starts_at+interval '6 hours'),'[]'::jsonb));
end;
$$;
revoke all on function public.presence_open_sessions(text,uuid) from public,anon,authenticated;
grant execute on function public.presence_open_sessions(text,uuid) to service_role;
