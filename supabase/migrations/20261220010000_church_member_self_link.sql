-- 에코디교회 교인정보 연결·예배위원 명부 (CHURCH-MEMBER-LINK-001, 2026-12-20)
-- 소유자 지시(2026-12-19 23:58):
--  * 교인정보가 연결되지 않은 사람은 마이페이지에서 「교인정보 연결하기」로 에코디 통합인증 후 직접 등록·연결한다.
--    이름·이메일(인증된 계정 이메일)·휴대폰을 모두 입력하면 즉시 연결한다.
--  * 교인이 직접 등록·수정하는 항목: 이름·휴대폰(필수), 생년월일·성별·주소, 세례 여부·세례일·세례교회·이전 교회.
--    교적 상태·직분·등록일·비고는 관리자만 바꾼다.
--  * 관리자는 나중에 교인정보를 합치거나(중복 정리) 수정·삭제할 수 있다.
--  * 교인명부와 예배위원 명부는 사이트 관리자 메뉴에서 등록·관리한다.
-- 원칙: 주민등록번호·계좌·건강·상담 내용은 저장하지 않는다. 모든 RPC는 service_role(church-pastor-api) 경유로만 호출된다.

-- 1) 교인 본인 연결 ------------------------------------------------------------
create or replace function church_private.member_self_row(m church_private.members)
returns jsonb language sql stable
set search_path = pg_catalog, church_private as $$
  select jsonb_build_object(
    'id',m.id,'full_name',m.full_name,'phone',m.phone,'email',m.email,'status',m.status,
    'gender',m.gender,'birth_date',m.birth_date,'birth_calendar',m.birth_calendar,'address',m.address,
    'baptism_status',m.baptism_status,'baptism_date',m.baptism_date,'baptism_church',m.baptism_church,
    'previous_church',m.previous_church,'church_office',m.church_office,'joined_on',m.joined_on);
$$;
revoke all on function church_private.member_self_row(church_private.members) from public, anon, authenticated;

create or replace function public.church_member_self_get(p_church_slug text, p_user_id uuid, p_email text)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, church_private as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_member church_private.members%rowtype;
begin
  if p_user_id is null then raise exception 'identity_required' using errcode='42501'; end if;
  select * into v_member from church_private.members
   where tenant_id=v_tenant and auth_user_id=p_user_id and status<>'inactive'
   order by (status='active') desc, created_at limit 1;
  if v_member.id is null then
    return jsonb_build_object('linked',false,'email',nullif(lower(trim(coalesce(p_email,''))),''));
  end if;
  return jsonb_build_object('linked',true,'member',church_private.member_self_row(v_member));
end;
$$;

create or replace function public.church_member_self_link(p_church_slug text, p_user_id uuid, p_email text, p_payload jsonb)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog, public, church_private as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_email text := nullif(lower(trim(coalesce(p_email,''))),'');
  v_name text := nullif(trim(coalesce(p_payload->>'full_name','')),'');
  v_phone text := nullif(regexp_replace(trim(coalesce(p_payload->>'phone','')),'\s+','','g'),'');
  v_gender text := nullif(trim(coalesce(p_payload->>'gender','')),'');
  v_baptism text := coalesce(nullif(trim(coalesce(p_payload->>'baptism_status','')),''),'none');
  v_birth date; v_bdate date;
  v_id uuid; v_mode text; v_row church_private.members%rowtype;
begin
  if p_user_id is null or v_email is null then raise exception 'identity_required' using errcode='42501'; end if;
  if v_name is null or char_length(v_name)>60 then raise exception 'name_required' using errcode='22023'; end if;
  if v_phone is null or v_phone !~ '^\+?[0-9][0-9-]{7,18}$' then raise exception 'phone_required' using errcode='22023'; end if;
  if v_gender is not null and v_gender not in ('male','female') then raise exception 'invalid_gender' using errcode='22023'; end if;
  if v_baptism not in ('none','infant','catechumen','confirmed','baptized') then raise exception 'invalid_baptism' using errcode='22023'; end if;
  begin
    v_birth := nullif(trim(coalesce(p_payload->>'birth_date','')),'')::date;
    v_bdate := nullif(trim(coalesce(p_payload->>'baptism_date','')),'')::date;
  exception when others then raise exception 'invalid_date' using errcode='22023';
  end;
  if char_length(coalesce(p_payload->>'address',''))>300 or char_length(coalesce(p_payload->>'baptism_church',''))>120
     or char_length(coalesce(p_payload->>'previous_church',''))>120 then
    raise exception 'too_long' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('church-member-self:'||v_tenant::text||':'||p_user_id::text,0));
  -- 이미 연결된 본인 → 수정. 교인명부에 같은 인증 이메일이 있고 아직 연결 전 → 그 교적에 연결. 둘 다 아니면 새가족으로 등록.
  select id into v_id from church_private.members
   where tenant_id=v_tenant and auth_user_id=p_user_id and status<>'inactive'
   order by (status='active') desc, created_at limit 1;
  if v_id is not null then
    v_mode := 'updated';
  else
    select id into v_id from church_private.members
     where tenant_id=v_tenant and auth_user_id is null and lower(email)=v_email and status<>'inactive'
     order by (status='active') desc, created_at limit 1 for update;
    if v_id is not null then
      v_mode := 'linked_existing';
    else
      insert into church_private.members(tenant_id,church_slug,full_name,status,created_by,joined_on)
      values (v_tenant,p_church_slug,v_name,'newcomer',p_user_id,(now() at time zone 'Asia/Seoul')::date)
      returning id into v_id;
      v_mode := 'created';
    end if;
  end if;

  update church_private.members set
    auth_user_id=p_user_id,
    email=coalesce(email,v_email),
    full_name=v_name,
    phone=v_phone,
    gender=v_gender,
    birth_date=v_birth,
    address=nullif(trim(coalesce(p_payload->>'address','')),''),
    baptism_status=v_baptism,
    baptism_date=v_bdate,
    baptism_church=nullif(trim(coalesce(p_payload->>'baptism_church','')),''),
    previous_church=nullif(trim(coalesce(p_payload->>'previous_church','')),''),
    updated_at=now()
  where id=v_id and tenant_id=v_tenant
  returning * into v_row;

  if v_mode<>'updated' then
    insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,event_date,summary,created_by)
    values (v_tenant,p_church_slug,v_id,case when v_mode='created' then 'newcomer' else 'info_update' end,
      (now() at time zone 'Asia/Seoul')::date,
      case when v_mode='created' then '교인정보 연결 · 본인 등록(새가족)' else '교인정보 연결 · 기존 교적과 계정 연결' end,p_user_id);
  end if;
  insert into church_private.audit_logs(tenant_id,church_slug,actor_user_id,action,entity_type,entity_id,detail)
  values (v_tenant,p_church_slug,p_user_id,'registry.self_'||v_mode,'member',v_id::text,'{}'::jsonb);
  return jsonb_build_object('linked',true,'mode',v_mode,'member',church_private.member_self_row(v_row));
end;
$$;

-- 2) 관리자: 교인정보 합치기·삭제 -----------------------------------------------
-- 교인 id를 참조하는 모든 외래키(헌금·출결·돌봄·모임·변동이력 …)를 원본 → 대상으로 옮긴다.
-- 같은 예배의 출결처럼 대상에 이미 같은 기록이 있으면 원본 쪽 중복 행은 지운다.
create or replace function public.church_registry_merge(p_church_slug text, p_source uuid, p_target uuid, p_actor uuid)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog, public, church_private as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  s church_private.members%rowtype; t church_private.members%rowtype;
  fk record; r record; v_moved int := 0; v_dropped int := 0;
begin
  if p_source is null or p_target is null or p_source=p_target then raise exception 'merge_pair_invalid' using errcode='22023'; end if;
  select * into s from church_private.members where id=p_source and tenant_id=v_tenant for update;
  select * into t from church_private.members where id=p_target and tenant_id=v_tenant for update;
  if s.id is null or t.id is null then raise exception 'member not found' using errcode='P0002'; end if;
  if s.auth_user_id is not null and t.auth_user_id is not null and s.auth_user_id<>t.auth_user_id then
    raise exception 'merge_two_accounts' using errcode='22023';
  end if;

  for fk in
    select n.nspname as sch, c.relname as tbl, a.attname as col
      from pg_constraint con
      join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace
      join pg_attribute a on a.attrelid=con.conrelid and a.attnum=con.conkey[1]
     where con.contype='f' and con.confrelid='church_private.members'::regclass and array_length(con.conkey,1)=1
  loop
    for r in execute format('select ctid from %I.%I where %I=$1',fk.sch,fk.tbl,fk.col) using p_source loop
      begin
        execute format('update %I.%I set %I=$1 where ctid=$2',fk.sch,fk.tbl,fk.col) using p_target, r.ctid;
        v_moved := v_moved+1;
      exception when unique_violation then
        execute format('delete from %I.%I where ctid=$1',fk.sch,fk.tbl) using r.ctid;
        v_dropped := v_dropped+1;
      end;
    end loop;
  end loop;
  -- 외래키 없이 교적을 가리키는 EKODI Presence 연결도 옮긴다.
  if to_regclass('presence_private.people') is not null then
    update presence_private.people set member_ref=p_target,updated_at=now() where tenant_id=v_tenant and member_ref=p_source;
    update presence_private.observations set roster_member_ref=p_target where tenant_id=v_tenant and roster_member_ref=p_source;
  end if;

  update church_private.members set auth_user_id=null where id=p_source;
  -- 대상에 비어 있는 항목만 원본 값으로 채운다(대상 값 우선).
  update church_private.members set
    auth_user_id=coalesce(t.auth_user_id,s.auth_user_id), email=coalesce(t.email,s.email), phone=coalesce(t.phone,s.phone),
    gender=coalesce(t.gender,s.gender), birth_date=coalesce(t.birth_date,s.birth_date), address=coalesce(t.address,s.address),
    household_name=coalesce(t.household_name,s.household_name), household_role=coalesce(t.household_role,s.household_role),
    church_office=coalesce(t.church_office,s.church_office),
    baptism_status=case when t.baptism_status='none' then s.baptism_status else t.baptism_status end,
    baptism_date=coalesce(t.baptism_date,s.baptism_date), baptism_church=coalesce(t.baptism_church,s.baptism_church),
    previous_church=coalesce(t.previous_church,s.previous_church), joined_on=least(t.joined_on,s.joined_on),
    updated_at=now()
  where id=p_target;
  delete from church_private.members where id=p_source and tenant_id=v_tenant;

  insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,summary,created_by)
  values (v_tenant,p_church_slug,p_target,'info_update','교적 합치기 · 중복 교적 1건을 이 교적으로 정리',p_actor);
  insert into church_private.audit_logs(tenant_id,church_slug,actor_user_id,action,entity_type,entity_id,detail)
  values (v_tenant,p_church_slug,p_actor,'registry.merge','member',p_target::text,
    jsonb_build_object('source',p_source,'moved',v_moved,'dropped_duplicates',v_dropped));
  return jsonb_build_object('ok',true,'target',p_target,'moved',v_moved,'dropped_duplicates',v_dropped);
end;
$$;

-- 헌금·출결 등 기록이 남아 있는 교적은 지우지 않는다(합치기로 정리). 기록 없는 교적만 삭제한다.
create or replace function public.church_registry_delete(p_church_slug text, p_id uuid, p_actor uuid)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog, public, church_private as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  m church_private.members%rowtype; fk record; v_n bigint; v_used text[] := array[]::text[];
begin
  select * into m from church_private.members where id=p_id and tenant_id=v_tenant for update;
  if m.id is null then raise exception 'member not found' using errcode='P0002'; end if;
  for fk in
    select n.nspname as sch, c.relname as tbl, a.attname as col
      from pg_constraint con
      join pg_class c on c.oid=con.conrelid join pg_namespace n on n.oid=c.relnamespace
      join pg_attribute a on a.attrelid=con.conrelid and a.attnum=con.conkey[1]
     where con.contype='f' and con.confrelid='church_private.members'::regclass and array_length(con.conkey,1)=1
       and not (n.nspname='church_private' and c.relname in ('member_registry_events','worship_committee'))
  loop
    execute format('select count(*) from %I.%I where %I=$1',fk.sch,fk.tbl,fk.col) into v_n using p_id;
    if v_n>0 then v_used := v_used || (fk.tbl||':'||v_n); end if;
  end loop;
  if array_length(v_used,1) is not null then
    raise exception 'member_has_records' using errcode='22023', detail=array_to_string(v_used,', ');
  end if;
  delete from church_private.member_registry_events where tenant_id=v_tenant and member_id=p_id;
  update church_private.worship_committee set member_id=null where tenant_id=v_tenant and member_id=p_id;
  delete from church_private.members where id=p_id and tenant_id=v_tenant;
  insert into church_private.audit_logs(tenant_id,church_slug,actor_user_id,action,entity_type,entity_id,detail)
  values (v_tenant,p_church_slug,p_actor,'registry.delete','member',p_id::text,'{}'::jsonb);
  return jsonb_build_object('ok',true,'id',p_id);
end;
$$;

-- 3) 예배위원 명부 --------------------------------------------------------------
create table if not exists church_private.worship_committee (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  church_slug text not null,
  service_date date not null,
  role text not null,
  person_name text not null,
  member_id uuid references church_private.members(id) on delete set null,
  sort_order integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (tenant_id, service_date, role),
  constraint church_worship_committee_lengths check (char_length(role) between 1 and 20 and char_length(person_name) between 1 and 60)
);
alter table church_private.worship_committee enable row level security;
revoke all on church_private.worship_committee from public, anon, authenticated;

create or replace function public.church_worship_committee_list(p_church_slug text, p_from date, p_to date)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public, church_private as $$
declare v_tenant uuid := church_private.registry_tenant(p_church_slug);
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'service_date',w.service_date,'role',w.role,
      'person_name',w.person_name,'member_id',w.member_id,'sort_order',w.sort_order) order by w.service_date,w.sort_order,w.role)
    from church_private.worship_committee w
    where w.tenant_id=v_tenant and w.service_date between coalesce(p_from,current_date-35) and coalesce(p_to,current_date+63)),'[]'::jsonb);
end;
$$;

-- 이름을 비우면 그 날짜·역할의 배정을 지운다.
create or replace function public.church_worship_committee_set(p_church_slug text, p_payload jsonb, p_actor uuid)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog, public, church_private as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_date date; v_role text := nullif(trim(coalesce(p_payload->>'role','')),'');
  v_name text := nullif(trim(coalesce(p_payload->>'person_name','')),'');
  v_member uuid := nullif(trim(coalesce(p_payload->>'member_id','')),'')::uuid;
  v_order int := coalesce(nullif(p_payload->>'sort_order','')::int,0);
  v_row church_private.worship_committee%rowtype;
begin
  begin v_date := (p_payload->>'service_date')::date; exception when others then raise exception 'invalid_date' using errcode='22023'; end;
  if v_date is null or v_role is null then raise exception 'committee_required' using errcode='22023'; end if;
  if v_member is not null and not exists(select 1 from church_private.members where id=v_member and tenant_id=v_tenant) then
    raise exception 'member not found' using errcode='P0002';
  end if;
  if v_name is null then
    delete from church_private.worship_committee where tenant_id=v_tenant and service_date=v_date and role=v_role;
    return jsonb_build_object('ok',true,'removed',true,'service_date',v_date,'role',v_role);
  end if;
  insert into church_private.worship_committee(tenant_id,church_slug,service_date,role,person_name,member_id,sort_order,created_by)
  values (v_tenant,p_church_slug,v_date,v_role,v_name,v_member,v_order,p_actor)
  on conflict (tenant_id,service_date,role) do update
    set person_name=excluded.person_name,member_id=excluded.member_id,sort_order=excluded.sort_order,updated_at=now(),created_by=p_actor
  returning * into v_row;
  return jsonb_build_object('ok',true,'id',v_row.id,'service_date',v_row.service_date,'role',v_row.role,'person_name',v_row.person_name,'member_id',v_row.member_id);
end;
$$;

revoke all on function public.church_member_self_get(text,uuid,text) from public, anon, authenticated;
grant execute on function public.church_member_self_get(text,uuid,text) to service_role;
revoke all on function public.church_member_self_link(text,uuid,text,jsonb) from public, anon, authenticated;
grant execute on function public.church_member_self_link(text,uuid,text,jsonb) to service_role;
revoke all on function public.church_registry_merge(text,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.church_registry_merge(text,uuid,uuid,uuid) to service_role;
revoke all on function public.church_registry_delete(text,uuid,uuid) from public, anon, authenticated;
grant execute on function public.church_registry_delete(text,uuid,uuid) to service_role;
revoke all on function public.church_worship_committee_list(text,date,date) from public, anon, authenticated;
grant execute on function public.church_worship_committee_list(text,date,date) to service_role;
revoke all on function public.church_worship_committee_set(text,jsonb,uuid) from public, anon, authenticated;
grant execute on function public.church_worship_committee_set(text,jsonb,uuid) to service_role;
