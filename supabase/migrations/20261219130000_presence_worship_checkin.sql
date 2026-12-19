-- EKODI Presence: 주보 주일예배 QR (EKODI-PRESENCE-WORSHIP-QR-001, 2026-12-19).
-- Owner instruction: scanning the QR printed in a given week's 주보 checks, through EKODI sign-in,
-- whether the person is an 에코디교회 member. Non-members are guided to the church introduction and
-- registration; members are recorded at once, and only for that bulletin date's Sunday worship.
--
--  * The QR carries the bulletin date (ekodi.kr/checkin?site=church&w=YYYY-MM-DD).
--  * Membership = church roster (church_private.members), a person a manager already verified in
--    EKODI Presence, or an active 교회 등록회원 confirmed by the church board for this caller's
--    own token (passed in by the Edge Function, never by the browser).
--  * Non-members get result 'not_member' and nothing is recorded.
--  * Members are recorded directly (verification_method='qr') into that Sunday's worship session,
--    which is found (external_meeting_ref 'sunday-worship:<date>' or a 주일 session a manager opened
--    that day) or created. Accepted only on that Sunday, 08:00–23:00 KST.
--  * The generic QR flow (presence_qr_check_in → manager approval) is unchanged for every other meeting.
-- No new tables (staging proof expects exactly 7 presence_private tables).

create or replace function public.presence_worship_check_in(p_tenant_slug text,p_actor uuid,p_date date,p_board_member boolean default false)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare
  v_tenant uuid; v_email text; v_confirmed timestamptz; v_name text; v_central uuid;
  m record; v_member boolean; v_person uuid; v_starts timestamptz; v_ref text;
  s presence_private.sessions%rowtype; v_obs uuid; v_status text; v_att text; v_display text; v_sync text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null or p_date is null or extract(isodow from p_date)<>7 then
    raise exception 'worship_date_invalid' using errcode='22023';
  end if;
  if lower(trim(coalesce(p_tenant_slug,'')))<>'ekodi-church' then
    raise exception 'worship_date_invalid' using errcode='22023';
  end if;
  select id into v_tenant from public.tenants where slug='ekodi-church' and status='active';
  if v_tenant is null then raise exception 'worship_date_invalid' using errcode='22023'; end if;

  select u.email,u.email_confirmed_at,
         nullif(trim(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'nickname')),'')
    into v_email,v_confirmed,v_name
  from auth.users u where u.id=p_actor;
  if v_email is null or v_confirmed is null then
    raise exception 'identity_required' using errcode='42501';
  end if;
  select li.person_id into v_central from public.login_identities li
   where li.auth_user_id=p_actor and li.status='active' limit 1;

  perform pg_advisory_xact_lock(hashtextextended('presence-worship:'||v_tenant::text||':'||p_actor::text,0));
  select * into m from presence_private.qr_roster_match(v_tenant,p_actor,v_email,v_central);
  if m.source='withdrawn' then
    return jsonb_build_object('result','not_member','reason','withdrawn');
  end if;
  v_member:=coalesce(p_board_member,false) or coalesce(m.source in ('church_roster','presence_registry'),false);
  v_display:=left(coalesce(m.roster_name,v_name,split_part(v_email,'@',1)),120);
  if not v_member then
    return jsonb_build_object('result','not_member','name',v_display);
  end if;

  -- That bulletin's Sunday only: 11:00 KST worship, accepted 08:00–23:00 KST that day.
  v_starts:=(p_date::timestamp+time '11:00') at time zone 'Asia/Seoul';
  if now()<v_starts-interval '3 hours' or now()>v_starts+interval '12 hours' then
    raise exception 'worship_not_today' using errcode='22023';
  end if;

  v_ref:='sunday-worship:'||p_date::text;
  select * into s from presence_private.sessions
   where tenant_id=v_tenant and status in ('open','scheduled')
     and (external_meeting_ref=v_ref
          or ((starts_at at time zone 'Asia/Seoul')::date=p_date and (title like '%주일%' or title ilike '%sunday%')))
   order by (external_meeting_ref=v_ref) desc nulls last,starts_at limit 1;
  if s.id is null then
    insert into presence_private.sessions(tenant_id,external_meeting_ref,title,starts_at,status)
    values(v_tenant,v_ref,'주일예배',v_starts,'open')
    on conflict (tenant_id,external_meeting_ref) where external_meeting_ref is not null do nothing;
    select * into s from presence_private.sessions where tenant_id=v_tenant and external_meeting_ref=v_ref;
  end if;
  if s.id is null or s.status not in ('open','scheduled') then
    raise exception 'qr_session_not_open' using errcode='22023';
  end if;

  -- The member's own EKODI Presence person (verified); create it from the roster when missing.
  v_person:=m.person_id;
  if v_person is null and v_central is not null then
    select id into v_person from presence_private.people
     where tenant_id=v_tenant and central_person_id=v_central and identity_status='verified';
  end if;
  if v_person is null then
    insert into presence_private.people(tenant_id,display_name,member_ref,central_person_id,identity_status)
    values(v_tenant,v_display,m.member_ref,v_central,'verified')
    on conflict do nothing returning id into v_person;
    if v_person is null and v_central is not null then
      select id into v_person from presence_private.people
       where tenant_id=v_tenant and central_person_id=v_central and identity_status='verified';
    end if;
    if v_person is null then raise exception 'person_required' using errcode='22023'; end if;
  end if;

  select a.status into v_att from presence_private.attendances a
   where a.tenant_id=v_tenant and a.session_id=s.id and a.person_id=v_person and a.status<>'retracted' limit 1;
  if v_att is not null then
    return jsonb_build_object('result','already','status',v_att,'title',s.title,'starts_at',s.starts_at,'name',v_display,'date',p_date);
  end if;

  v_status:=case when now()>s.starts_at+interval '30 minutes' then 'late' else 'present' end;
  insert into presence_private.observations(tenant_id,session_id,origin,provisional_label,claimant_id,qr_channel,
      requested_status,roster_source,roster_member_ref,suggested_person_id,claimant_name,state,person_id,resolved_at,resolved_by)
  values(v_tenant,s.id,'qr',left('주보 QR · '||v_display,100),p_actor,'bulletin',v_status,
      coalesce(m.source,'church_board'),m.member_ref,v_person,v_display,'linked',v_person,now(),p_actor)
  on conflict (tenant_id,session_id,claimant_id) where claimant_id is not null do update
    set state='linked',person_id=excluded.person_id,resolved_at=now(),resolved_by=p_actor,qr_channel='bulletin',
        requested_status=excluded.requested_status,roster_source=excluded.roster_source,suggested_person_id=excluded.person_id
  returning id into v_obs;
  insert into presence_private.attendances(tenant_id,session_id,person_id,channel,status,verification_method,recorded_by,observation_id)
  values(v_tenant,s.id,v_person,'onsite',v_status,'qr',p_actor,v_obs)
  on conflict (tenant_id,session_id,person_id,channel) do update
    set status=excluded.status,verification_method='qr',observation_id=excluded.observation_id,recorded_at=now(),recorded_by=p_actor
    where attendances.status='retracted';
  v_sync:=presence_private.qr_sync_church(v_tenant,s.id,v_person,p_actor,v_status,now(),p_actor);
  if v_sync='church_synced' then
    execute 'update church_private.attendance_records r set note=''주보 QR 출석 · 교회 회원 확인''
              from presence_private.sessions s where s.id=$2 and r.tenant_id=$1 and r.service_id=s.church_service_id
               and r.recorded_by=$3 and r.note=''QR 출석 · 관리자 승인'''
      using v_tenant,s.id,p_actor;
  end if;
  insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
  values(v_tenant,p_actor,'worship_qr_check_in',s.id,jsonb_build_object('observation_id',v_obs,'person_id',v_person,
    'date',p_date,'membership',case when m.source in ('church_roster','presence_registry') then m.source else 'church_board' end,'sync',v_sync));
  return jsonb_build_object('result','checked_in','status',v_status,'title',s.title,'starts_at',s.starts_at,'name',v_display,'date',p_date);
end;
$$;
revoke all on function public.presence_worship_check_in(text,uuid,date,boolean) from public,anon,authenticated;
grant execute on function public.presence_worship_check_in(text,uuid,date,boolean) to service_role;
