-- EKODI-PRESENCE-SUPERADMIN-001 (2026-12-26 소유자 지시): 최고관리자는 모든 사이트의 참여관리를 언제든지 등록·수정·삭제할 수 있다.
--  * 모임: 지난 모임 등록, 이름·시각 수정, 마감/다시 열기, 삭제
--  * 출석자: 시간·마감과 상관없이 등록, 상태(출석·지각·공결) 수정 (체크해제·삭제는 기존 presence_attendance_manage)
-- 최고관리자는 소유자가 정한 두 계정(platform_admin 이면서 아래 이메일)만이다. 사이트 관리자 권한은 바뀌지 않는다.
-- 삭제한 모임은 이름·시각·출석자 명단을 audit_events 에 남긴다. 새 테이블 없음.
-- 교회 교적과 연결된 출석은 교회 출결(church_private.attendance_records)도 같이 고친다.

create or replace function presence_private.superadmin_allowed(p_actor uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select exists(select 1 from public.profiles p join auth.users u on u.id=p.user_id
    where p.user_id=p_actor and p.platform_admin is true and u.email_confirmed_at is not null
      and lower(u.email) in ('topmaster.joseph@gmail.com','joseph@ekodi.kr'));
$$;
revoke all on function presence_private.superadmin_allowed(uuid) from public,anon,authenticated;

create or replace function public.presence_admin_state(p_tenant_slug text,p_actor uuid)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if not public.presence_staff_allowed(v_tenant,p_actor) then
    raise exception 'tenant_staff_required' using errcode='42501';
  end if;
  if not presence_private.superadmin_allowed(p_actor) then
    return jsonb_build_object('superadmin',false);
  end if;
  return jsonb_build_object('superadmin',true,
    'sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at,'status',s.status) order by s.starts_at desc)
       from (select * from presence_private.sessions where tenant_id=v_tenant order by starts_at desc limit 500) s),'[]'::jsonb),
    'people',coalesce((select jsonb_agg(n order by n) from (select distinct display_name n from presence_private.people
       where tenant_id=v_tenant and identity_status='verified' and display_name is not null order by 1 limit 500) q),'[]'::jsonb));
end;
$$;

create or replace function public.presence_admin_apply(p_tenant_slug text,p_actor uuid,p_op text,p_data jsonb)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare
  v_tenant uuid; v_slug text; s presence_private.sessions%rowtype; a presence_private.attendances%rowtype;
  v_title text; v_starts timestamptz; v_state text; v_status text; v_name text; v_person uuid; v_member uuid; v_sync text;
  v_ids uuid[]; v_left integer; v_out jsonb; v_before jsonb; r record;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if not presence_private.superadmin_allowed(p_actor) then
    raise exception 'superadmin_required' using errcode='42501';
  end if;
  v_slug:=lower(trim(p_tenant_slug));
  select id into v_tenant from public.tenants where slug=v_slug and status='active';
  if v_tenant is null then raise exception 'tenant_not_found' using errcode='22023'; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'invalid_request' using errcode='22023'; end if;

  if nullif(p_data->>'session_id','') is not null then
    select * into s from presence_private.sessions where tenant_id=v_tenant and id=(p_data->>'session_id')::uuid for update;
    if s.id is null then raise exception 'session_not_found' using errcode='22023'; end if;
    v_before:=jsonb_build_object('title',s.title,'starts_at',s.starts_at,'status',s.status);
  end if;

  if p_op='session_save' then
    v_title:=coalesce(nullif(trim(p_data->>'title'),''),s.title);
    v_starts:=coalesce(nullif(p_data->>'starts_at','')::timestamptz,s.starts_at);
    v_state:=coalesce(nullif(p_data->>'status',''),s.status,'open');
    if v_title is null or char_length(v_title)>160 or v_starts is null or v_state not in ('open','closed') then
      raise exception 'invalid_session' using errcode='22023';
    end if;
    if s.id is null then
      insert into presence_private.sessions(tenant_id,title,starts_at,status) values(v_tenant,v_title,v_starts,v_state) returning * into s;
    else
      -- 날짜를 옮긴 주일예배는 이전 날짜의 주보 QR과 더 이상 묶이지 않는다.
      update presence_private.sessions set title=v_title,starts_at=v_starts,status=v_state,
        external_meeting_ref=case when external_meeting_ref like 'sunday-worship:%'
          and (v_starts at time zone 'Asia/Seoul')::date<>(s.starts_at at time zone 'Asia/Seoul')::date then null else external_meeting_ref end
       where id=s.id;
      if s.church_service_id is not null and to_regclass('church.services') is not null then
        execute 'update church.services set title=$3,service_date=($4 at time zone ''Asia/Seoul'')::date,updated_at=now() where tenant_id=$1 and id=$2'
          using v_tenant,s.church_service_id,v_title,v_starts;
      end if;
    end if;
    v_out:=jsonb_build_object('result','saved','session_id',s.id);

  elsif p_op='session_delete' then
    if s.id is null then raise exception 'session_not_found' using errcode='22023'; end if;
    v_before:=v_before||jsonb_build_object('attendees',coalesce((select jsonb_agg(jsonb_build_object('person_id',x.person_id,'name',p.display_name,'status',x.status,'channel',x.channel,'at',x.recorded_at))
      from presence_private.attendances x join presence_private.people p on p.id=x.person_id where x.tenant_id=v_tenant and x.session_id=s.id),'[]'::jsonb));
    for r in select distinct person_id from presence_private.attendances where tenant_id=v_tenant and session_id=s.id loop
      perform presence_private.qr_unsync_church(v_tenant,s.id,r.person_id);
    end loop;
    if s.church_service_id is not null and to_regclass('church.services') is not null and to_regclass('church_private.attendance_records') is not null then
      -- 이 모임 때문에 만들어진 교회 예배 줄은 다른 출결·예배 내용이 없을 때만 취소로 표시한다(삭제하지 않음).
      execute 'update church.services v set status=''cancelled'',updated_at=now() where v.tenant_id=$1 and v.id=$2
                 and v.scripture is null and v.sermon_title is null and v.preacher is null
                 and not exists(select 1 from church_private.attendance_records r where r.tenant_id=$1 and r.service_id=$2)'
        using v_tenant,s.church_service_id;
    end if;
    delete from presence_private.attendances where tenant_id=v_tenant and session_id=s.id;
    delete from presence_private.sessions where tenant_id=v_tenant and id=s.id;
    v_out:=jsonb_build_object('result','deleted','session_id',s.id);

  elsif p_op='attendance_save' then
    v_status:=coalesce(nullif(p_data->>'status',''),'present');
    if v_status not in ('present','late','excused') then raise exception 'invalid_status' using errcode='22023'; end if;
    if nullif(p_data->>'attendance_id','') is not null then
      select * into a from presence_private.attendances where tenant_id=v_tenant and id=(p_data->>'attendance_id')::uuid for update;
      if a.id is null then raise exception 'attendance_not_found' using errcode='22023'; end if;
      select * into s from presence_private.sessions where tenant_id=v_tenant and id=a.session_id;
      v_before:=jsonb_build_object('status',a.status);
      update presence_private.attendances set status=v_status,recorded_at=now(),recorded_by=p_actor where id=a.id;
      v_person:=a.person_id;
    else
      if s.id is null then raise exception 'session_not_found' using errcode='22023'; end if;
      v_name:=nullif(regexp_replace(trim(p_data->>'name'),'\s+',' ','g'),'');
      if v_name is null or char_length(v_name)>120 then raise exception 'name_required' using errcode='22023'; end if;
      select array_agg(id) into v_ids from presence_private.people where tenant_id=v_tenant and identity_status='verified' and display_name=v_name;
      if cardinality(v_ids)>1 then raise exception 'name_ambiguous' using errcode='22023'; end if;
      v_person:=v_ids[1];
      if v_person is null then
        if to_regclass('church_private.members') is not null then
          execute 'select array_agg(id) from church_private.members where tenant_id=$1 and full_name=$2 and coalesce(status,'''')<>''inactive''' into v_ids using v_tenant,v_name;
          if cardinality(v_ids)>1 then raise exception 'name_ambiguous' using errcode='22023'; end if;
          v_member:=v_ids[1];
        end if;
        -- 교적의 같은 분이 다른 표시 이름으로 이미 등록되어 있으면 그 사람을 쓴다.
        if v_member is not null then
          select id into v_person from presence_private.people where tenant_id=v_tenant and member_ref=v_member and identity_status='verified' order by created_at limit 1;
        end if;
        if v_person is null then
          insert into presence_private.people(tenant_id,display_name,member_ref,identity_status) values(v_tenant,v_name,v_member,'verified') returning id into v_person;
        end if;
      end if;
      insert into presence_private.attendances(tenant_id,session_id,person_id,channel,status,verification_method,recorded_by)
      values(v_tenant,s.id,v_person,'onsite',v_status,'staff_verified',p_actor)
      on conflict (tenant_id,session_id,person_id,channel) do update
        set status=excluded.status,verification_method='staff_verified',recorded_at=now(),recorded_by=p_actor
      returning * into a;
    end if;
    perform presence_private.qr_unsync_church(v_tenant,s.id,v_person);
    v_sync:=presence_private.qr_sync_church(v_tenant,s.id,v_person,null,v_status,now(),p_actor);
    if v_sync='church_synced' then
      execute 'update church_private.attendance_records r set source=''manual'',note=''최고관리자 직접 등록·수정''
                from presence_private.sessions x where x.id=$2 and r.tenant_id=$1 and r.service_id=x.church_service_id
                 and r.member_id=(select member_ref from presence_private.people where id=$3)'
        using v_tenant,s.id,v_person;
    end if;
    v_out:=jsonb_build_object('result','saved','attendance_id',a.id,'sync',v_sync);
  else
    raise exception 'invalid_op' using errcode='22023';
  end if;

  insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
  values(v_tenant,p_actor,'superadmin_'||p_op,s.id,jsonb_build_object('before',v_before,'data',p_data,'result',v_out));
  return v_out;
end;
$$;
revoke all on function public.presence_admin_state(text,uuid) from public,anon,authenticated;
revoke all on function public.presence_admin_apply(text,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.presence_admin_state(text,uuid) to service_role;
grant execute on function public.presence_admin_apply(text,uuid,text,jsonb) to service_role;
