-- EKODI-PARTICIPATION-SUPERADMIN-002 (2026-12-26 소유자 지시): 최고관리자는 총회 출석을 포함해 모든 사이트의 참여를 등록·수정·삭제할 수 있다.
-- 공통 출석(presence)은 20261226010000 에서 끝났다. 여기서는 따로 저장되는 참여 기록의 빠진 동작만 채운다.
--  * 상인회 정기총회(cgma_assembly_2026): 참석 신청 삭제 (등록·수정·출석 체크는 기존 임원 기능)
--  * 함무시찰회·목포노회·선교부(organization_*): 모임·출석 수정과 삭제
--  * 경영동문회 여수 세미나(mnubiz_event_rsvp): 마감 뒤에도 회원 응답 등록·수정·삭제
--  * 활동 참가자(activity_participations): 잘못 들어온 신청 삭제 (입금 기록이 있으면 거절 — 취소로 처리)
-- 권한은 presence_private.superadmin_allowed 하나로 판단한다. 사이트 관리자·회원 권한은 바뀌지 않는다. 새 테이블 없음.

create or replace function public.superadmin_participation_me()
returns boolean language sql stable security definer set search_path=pg_catalog as $$
  select coalesce(presence_private.superadmin_allowed(auth.uid()),false);
$$;
revoke all on function public.superadmin_participation_me() from public,anon;
grant execute on function public.superadmin_participation_me() to authenticated;

create or replace function public.cgma_assembly_2026_attendance_delete(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare s record; target text; rec jsonb;
begin
  if not coalesce(presence_private.superadmin_allowed(auth.uid()),false) then raise exception 'superadmin_required' using errcode='42501'; end if;
  if p is null or jsonb_typeof(p)<>'object' or octet_length(p::text)>1000 then raise exception 'invalid_payload'; end if;
  target:=p->>'person';
  select * into strict s from public.cgma_assembly_2026 where id=1 for update;
  if p->'revision' is distinct from to_jsonb(s.revision) then raise exception 'stale_revision'; end if;
  rec:=s.attendance->target;
  if target is null or rec is null then raise exception 'attendance_unavailable'; end if;
  update public.cgma_assembly_2026 set revision=s.revision+1,attendance=s.attendance-target where id=1;
  -- 참석자 상호·이름은 감사 기록에 남기지 않는다(기존 원칙).
  insert into public.cgma_admin_audit(actor,actor_kind,subject,subject_id,action,changes)
  values (auth.uid(),'site_admin','cgma_assembly_2026','1','attendance_delete',
    jsonb_build_object('revision',s.revision+1,'role',rec->>'role','present',rec->'present','paid',rec->'paid'));
  return public.cgma_assembly_2026_read();
end $$;
revoke all on function public.cgma_assembly_2026_attendance_delete(jsonb) from public,anon;
grant execute on function public.cgma_assembly_2026_attendance_delete(jsonb) to authenticated;

create or replace function public.organization_participation_superadmin(p_slug text,p_op text,p_data jsonb)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare v_tenant uuid; v_id uuid; v_before jsonb; v_name text; v_church text; m record; a record;
begin
  if not coalesce(presence_private.superadmin_allowed(auth.uid()),false) then raise exception 'superadmin_required' using errcode='42501'; end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_slug)) and status='active';
  if v_tenant is null then raise exception 'tenant_not_found' using errcode='22023'; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'invalid_request' using errcode='22023'; end if;
  v_id:=nullif(p_data->>'id','')::uuid;

  if p_op in ('meeting_save','meeting_delete') then
    select * into m from public.organization_meetings where tenant_id=v_tenant and id=v_id for update;
    if not found then raise exception 'meeting_not_found' using errcode='22023'; end if;
    v_before:=jsonb_build_object('title',m.title,'heldAt',m.held_at,'venue',m.venue,'attendancePublic',m.attendance_public);
    if p_op='meeting_save' then
      v_name:=coalesce(nullif(trim(p_data->>'title'),''),m.title);
      if char_length(v_name)>160 then raise exception 'invalid_meeting' using errcode='22023'; end if;
      update public.organization_meetings set title=v_name,
        held_at=coalesce(nullif(p_data->>'heldAt','')::timestamptz,m.held_at),
        venue=case when p_data ? 'venue' then left(trim(coalesce(p_data->>'venue','')),160) else m.venue end,
        attendance_public=coalesce((p_data->>'attendancePublic')::boolean,m.attendance_public)
       where id=m.id;
    else
      -- 모임을 지우면 출석도 함께 지워지므로 명단을 이력에 남긴다.
      v_before:=v_before||jsonb_build_object('attendance',coalesce((select jsonb_agg(jsonb_build_object('name',x.attendee_name,'church',x.church_name,'state',x.attendance_state))
        from public.organization_attendance x where x.tenant_id=v_tenant and x.meeting_id=m.id),'[]'::jsonb));
      delete from public.organization_meetings where id=m.id;
    end if;
  elsif p_op in ('attendance_save','attendance_delete') then
    select * into a from public.organization_attendance where tenant_id=v_tenant and id=v_id for update;
    if not found then raise exception 'attendance_not_found' using errcode='22023'; end if;
    v_before:=jsonb_build_object('meetingId',a.meeting_id,'name',a.attendee_name,'church',a.church_name,'state',a.attendance_state);
    if p_op='attendance_save' then
      v_name:=coalesce(nullif(trim(p_data->>'attendeeName'),''),a.attendee_name);
      v_church:=case when p_data ? 'churchName' then trim(coalesce(p_data->>'churchName','')) else a.church_name end;
      if char_length(v_name)>120 or char_length(v_church)>120 or coalesce(p_data->>'attendanceState',a.attendance_state) not in ('present','late','absent','excused') then
        raise exception 'invalid_attendance' using errcode='22023';
      end if;
      begin
        update public.organization_attendance set attendee_name=v_name,church_name=v_church,
          attendance_state=coalesce(p_data->>'attendanceState',a.attendance_state),
          attendee_key=case when a.attendee_key like 'manual:%' then 'manual:'||v_church||':'||v_name else a.attendee_key end
         where id=a.id;
      exception when unique_violation then raise exception 'attendee_exists' using errcode='22023';
      end;
    else
      delete from public.organization_attendance where id=a.id;
    end if;
  else raise exception 'unsupported_operation' using errcode='22023';
  end if;
  insert into public.organization_audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,detail)
  values(v_tenant,auth.uid(),'superadmin_'||p_op,split_part(p_op,'_',1),v_id::text,jsonb_build_object('before',v_before,'data',p_data));
  return public.organization_admin_snapshot(p_slug);
end $$;
revoke all on function public.organization_participation_superadmin(text,text,jsonb) from public,anon;
grant execute on function public.organization_participation_superadmin(text,text,jsonb) to authenticated;

-- 임원 현황표는 그대로, 최고관리자에게만 수정에 쓸 회원 번호를 더한다.
create or replace function public.mnubiz_yeosu_rsvp_superadmin(p_member uuid default null,p_choice text default null,p_days integer default null)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare v_before jsonb;
begin
  if not coalesce(presence_private.superadmin_allowed(auth.uid()),false) then raise exception 'superadmin_required' using errcode='42501'; end if;
  if p_member is not null then
    perform 1 from public.mnubiz_alumni_members where id=p_member and not is_system;
    if not found then raise exception 'MEMBER_REQUIRED' using errcode='22023'; end if;
    select jsonb_build_object('choice',choice,'days',days) into v_before from public.mnubiz_event_rsvp where event_key='yeosu-2027' and member_id=p_member;
    if p_choice='pending' then
      delete from public.mnubiz_event_rsvp where event_key='yeosu-2027' and member_id=p_member;
    elsif (p_choice='full' and p_days=7) or (p_choice='partial' and p_days between 1 and 7) or (p_choice='declined' and p_days=0) then
      insert into public.mnubiz_event_rsvp(event_key,member_id,choice,days) values('yeosu-2027',p_member,p_choice,p_days)
      on conflict(event_key,member_id) do update set choice=excluded.choice,days=excluded.days,updated_at=now();
    else raise exception 'INVALID_RESPONSE' using errcode='22023';
    end if;
    insert into public.audit_logs(actor_user_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'superadmin.mnubiz_rsvp','mnubiz_event_rsvp','yeosu-2027:'||p_member,jsonb_build_object('before',v_before,'choice',p_choice,'days',p_days));
  end if;
  return jsonb_build_object('members',coalesce((
    select jsonb_agg(jsonb_build_object('id',m.id,'name',m.name,'linked',m.user_id is not null,'choice',coalesce(r.choice,'pending'),'days',coalesce(r.days,0)) order by m.name,m.id)
    from public.mnubiz_alumni_members m left join public.mnubiz_event_rsvp r on r.member_id=m.id and r.event_key='yeosu-2027'
    where not m.is_system),'[]'::jsonb));
end $$;
revoke all on function public.mnubiz_yeosu_rsvp_superadmin(uuid,text,integer) from public,anon;
grant execute on function public.mnubiz_yeosu_rsvp_superadmin(uuid,text,integer) to authenticated;

create or replace function public.activity_superadmin_delete_participation(p_participation_id uuid)
returns jsonb language plpgsql volatile security definer set search_path=pg_catalog as $$
declare b record;
begin
  if not coalesce(presence_private.superadmin_allowed(auth.uid()),false) then raise exception 'superadmin_required' using errcode='42501'; end if;
  select * into b from public.activity_participations where id=p_participation_id for update;
  if not found then raise exception 'PARTICIPATION_NOT_FOUND' using errcode='22023'; end if;
  if coalesce(b.paid_amount,0)>0 or b.paid_at is not null then raise exception 'PAYMENT_RECORDED' using errcode='22023'; end if;
  perform public.activity_record_participation_audit(b.activity_id,b.id,'superadmin_delete',to_jsonb(b),null,'admin');
  delete from public.activity_participations where id=b.id;
  return jsonb_build_object('ok',true,'deleted',b.id);
end $$;
revoke all on function public.activity_superadmin_delete_participation(uuid) from public,anon;
grant execute on function public.activity_superadmin_delete_participation(uuid) to authenticated;
