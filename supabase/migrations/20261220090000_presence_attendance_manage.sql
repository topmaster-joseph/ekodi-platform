-- EKODI Presence: 주일 출석 가능 시간 확대 + 관리자 출석 체크해제·체크선택·삭제 (EKODI-PRESENCE-MANAGE-001, 2026-12-20).
-- Owner instruction (2026-12-20):
--  * 주보 QR 출석 체크는 그 주일 00시 01분부터 23시 59분까지(KST) 가능하다 (기존 08:00–23:00 대체).
--  * 관리자는 모임별 출석자를 체크해제(retracted)·체크선택(present 복원)·삭제할 수 있다.
--    교회 교적과 연결된 출석은 교회 출결(church_private.attendance_records)도 같이 지우거나 다시 반영한다.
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

  -- That bulletin's Sunday only: 11:00 KST worship, accepted 00:01–23:59 KST that day.
  v_starts:=(p_date::timestamp+time '11:00') at time zone 'Asia/Seoul';
  if now()<(p_date::timestamp+time '00:01') at time zone 'Asia/Seoul'
     or now()>=((p_date+1)::timestamp) at time zone 'Asia/Seoul' then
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


-- Remove the mirrored church 출결 row for a person in a session (no-op without the church schema).
create or replace function presence_private.qr_unsync_church(p_tenant uuid,p_session uuid,p_person uuid)
returns text language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_member uuid; v_service uuid;
begin
  if to_regclass('church_private.attendance_records') is null then return 'no_church_roster'; end if;
  select p.member_ref into v_member from presence_private.people p where p.tenant_id=p_tenant and p.id=p_person;
  select s.church_service_id into v_service from presence_private.sessions s where s.tenant_id=p_tenant and s.id=p_session;
  if v_member is null or v_service is null then return 'not_on_church_roster'; end if;
  execute 'delete from church_private.attendance_records where tenant_id=$1 and service_id=$2 and member_id=$3'
    using p_tenant,v_service,v_member;
  return 'church_removed';
end;
$$;
revoke all on function presence_private.qr_unsync_church(uuid,uuid,uuid) from public,anon,authenticated;

-- Staff: every attendance row of one session, checked and unchecked, with its id.
create or replace function public.presence_session_attendees(p_tenant_slug text,p_actor uuid,p_session uuid)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid; s presence_private.sessions%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if not public.presence_staff_allowed(v_tenant,p_actor) then
    raise exception 'tenant_staff_required' using errcode='42501';
  end if;
  select * into s from presence_private.sessions where tenant_id=v_tenant and id=p_session;
  if s.id is null then raise exception 'session_not_found' using errcode='22023'; end if;
  return jsonb_build_object('session_id',s.id,'title',s.title,'starts_at',s.starts_at,
    'attendees',coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'name',p.display_name,'status',a.status,
        'channel',a.channel,'method',a.verification_method,'at',a.recorded_at) order by p.display_name,a.recorded_at)
      from presence_private.attendances a join presence_private.people p on p.id=a.person_id and p.tenant_id=a.tenant_id
      where a.tenant_id=v_tenant and a.session_id=s.id),'[]'::jsonb));
end;
$$;

-- Staff: 체크해제(uncheck) · 체크선택(check) · 삭제(delete), bulk-safe, each item its own subtransaction, audited.
create or replace function public.presence_attendance_manage(p_tenant_slug text,p_actor uuid,p_items jsonb)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid; it jsonb; a presence_private.attendances%rowtype; v_op text; v_sync text; v_done text;
  v_results jsonb:='[]'::jsonb;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if not public.presence_staff_allowed(v_tenant,p_actor) then
    raise exception 'tenant_staff_required' using errcode='42501';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'invalid_items' using errcode='22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    begin
      v_op:=it->>'op'; v_sync:=null;
      select * into a from presence_private.attendances
       where tenant_id=v_tenant and id=nullif(it->>'attendance_id','')::uuid for update;
      if a.id is null then raise exception 'attendance_not_found'; end if;
      if v_op='uncheck' then
        update presence_private.attendances set status='retracted',recorded_at=now(),recorded_by=p_actor where id=a.id;
        v_sync:=presence_private.qr_unsync_church(v_tenant,a.session_id,a.person_id);
        v_done:='unchecked';
      elsif v_op='check' then
        update presence_private.attendances
           set status=case when a.status='retracted' then 'present' else a.status end,recorded_at=now(),recorded_by=p_actor
         where id=a.id;
        v_sync:=presence_private.qr_sync_church(v_tenant,a.session_id,a.person_id,null,'present',now(),p_actor);
        v_done:='checked';
      elsif v_op='delete' then
        v_sync:=presence_private.qr_unsync_church(v_tenant,a.session_id,a.person_id);
        delete from presence_private.attendances where id=a.id;
        if a.observation_id is not null then
          update presence_private.observations set state='discarded',person_id=null,resolved_at=now(),resolved_by=p_actor
           where tenant_id=v_tenant and id=a.observation_id;
        end if;
        v_done:='deleted';
      else
        raise exception 'invalid_op';
      end if;
      insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
      values(v_tenant,p_actor,'attendance_manage',a.session_id,jsonb_build_object('attendance_id',a.id,'person_id',a.person_id,
        'op',v_op,'before',a.status,'result',v_done,'sync',v_sync));
      v_results:=v_results||jsonb_build_array(jsonb_build_object('attendance_id',a.id,'result',v_done,'sync',v_sync));
    exception when others then
      v_results:=v_results||jsonb_build_array(jsonb_build_object('attendance_id',it->>'attendance_id','error',
        case when sqlerrm in ('attendance_not_found','invalid_op') then sqlerrm else 'manage_failed' end));
    end;
  end loop;
  return jsonb_build_object('results',v_results);
end;
$$;
revoke all on function public.presence_session_attendees(text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.presence_attendance_manage(text,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.presence_session_attendees(text,uuid,uuid) to service_role;
grant execute on function public.presence_attendance_manage(text,uuid,jsonb) to service_role;
