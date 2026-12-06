-- 에코디교회 교적부(Member Registry)
-- 기존 교인 기본명부(church_private.members)를 교적 항목으로 확장하고,
-- 교적 변동이력과 열람·수정 감사기록을 남긴다.
-- 원칙: 주민등록번호·계좌·건강·상담 내용은 교적에 저장하지 않는다.
--       모든 RPC는 service_role(church-pastor-api) 경유로만 호출된다.

-- 1) 교적 항목 확장 -----------------------------------------------------------
alter table church_private.members
  add column if not exists gender text,
  add column if not exists birth_date date,
  add column if not exists birth_calendar text not null default 'solar',
  add column if not exists address text,
  add column if not exists occupation text,
  add column if not exists church_office text,
  add column if not exists baptism_status text not null default 'none',
  add column if not exists baptism_date date,
  add column if not exists baptism_church text,
  add column if not exists previous_church text,
  add column if not exists referrer text,
  add column if not exists household_role text,
  add column if not exists registry_note text,
  add column if not exists left_on date;

do $$
declare c record;
begin
  for c in
    select con.conname from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace ns on ns.oid = rel.relnamespace
    where ns.nspname = 'church_private' and rel.relname = 'members'
      and con.contype = 'c'
      and (
        con.conname = any(array['church_members_registry_status_check','church_members_gender_check',
          'church_members_birth_calendar_check','church_members_baptism_status_check',
          'church_members_household_role_check','church_members_registry_lengths_check'])
        or (pg_get_constraintdef(con.oid) ilike '%status%' and pg_get_constraintdef(con.oid) not ilike '%baptism_status%')
      )
  loop
    execute format('alter table church_private.members drop constraint %I', c.conname);
  end loop;
end $$;

alter table church_private.members
  add constraint church_members_registry_status_check
    check (status in ('active','newcomer','inactive','transferred','deceased')),
  add constraint church_members_gender_check
    check (gender is null or gender in ('male','female')),
  add constraint church_members_birth_calendar_check
    check (birth_calendar in ('solar','lunar')),
  add constraint church_members_baptism_status_check
    check (baptism_status in ('none','infant','catechumen','confirmed','baptized')),
  add constraint church_members_household_role_check
    check (household_role is null or household_role in ('head','spouse','child','parent','sibling','other')),
  add constraint church_members_registry_lengths_check
    check (
      char_length(coalesce(address,'')) <= 300 and char_length(coalesce(occupation,'')) <= 80
      and char_length(coalesce(church_office,'')) <= 40 and char_length(coalesce(baptism_church,'')) <= 120
      and char_length(coalesce(previous_church,'')) <= 120 and char_length(coalesce(referrer,'')) <= 80
      and char_length(coalesce(registry_note,'')) <= 1000
    );

create index if not exists church_members_household_idx
  on church_private.members(tenant_id, household_name);

-- 2) 교적 변동이력 -------------------------------------------------------------
create table if not exists church_private.member_registry_events (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  church_slug text not null,
  member_id uuid not null references church_private.members(id) on delete cascade,
  event_type text not null check (event_type in (
    'registered','newcomer','baptism','office','transfer_in','transfer_out',
    'deceased','status_change','info_update','other'
  )),
  event_date date not null default (now() at time zone 'Asia/Seoul')::date,
  summary text check (char_length(coalesce(summary,'')) <= 300),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists church_member_registry_events_member_idx
  on church_private.member_registry_events(tenant_id, member_id, event_date desc, created_at desc);

alter table church_private.member_registry_events enable row level security;
revoke all privileges on church_private.member_registry_events from anon, authenticated;
grant all privileges on church_private.member_registry_events to service_role;

-- 3) 공통 직렬화 -------------------------------------------------------------
create or replace function church_private.registry_row(m church_private.members)
returns jsonb
language sql
stable
set search_path = pg_catalog, church_private
as $$
  select jsonb_build_object(
    'id',m.id,'full_name',m.full_name,'preferred_name',m.preferred_name,
    'phone',m.phone,'email',m.email,'status',m.status,
    'household_name',m.household_name,'household_role',m.household_role,
    'joined_on',m.joined_on,'left_on',m.left_on,
    'gender',m.gender,'birth_date',m.birth_date,'birth_calendar',m.birth_calendar,
    'address',m.address,'occupation',m.occupation,'church_office',m.church_office,
    'baptism_status',m.baptism_status,'baptism_date',m.baptism_date,'baptism_church',m.baptism_church,
    'previous_church',m.previous_church,'referrer',m.referrer,'registry_note',m.registry_note,
    'created_at',m.created_at,'updated_at',m.updated_at
  );
$$;
revoke all on function church_private.registry_row(church_private.members) from public, anon, authenticated;

create or replace function church_private.registry_tenant(p_church_slug text)
returns uuid
language plpgsql
stable
security definer
set search_path = pg_catalog, public
as $$
declare v_id uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service role required' using errcode='42501';
  end if;
  select id into v_id from public.tenants where slug=p_church_slug and status='active' limit 1;
  if v_id is null then raise exception 'church tenant not found' using errcode='P0002'; end if;
  return v_id;
end;
$$;
revoke all on function church_private.registry_tenant(text) from public, anon, authenticated;

-- 4) 교적 목록 ---------------------------------------------------------------
create or replace function public.church_registry_list(
  p_church_slug text,
  p_query text default null,
  p_status text default null,
  p_limit integer default 500
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, church_private
as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_q text := nullif(trim(coalesce(p_query,'')),'');
  v_limit integer := greatest(1, least(coalesce(p_limit,500), 1000));
begin
  return coalesce((
    select jsonb_agg(church_private.registry_row(x.m) order by x.sort_key)
    from (
      select m, lower(m.full_name) as sort_key from church_private.members m
      where m.tenant_id=v_tenant
        and (p_status is null or p_status='' or m.status=p_status)
        and (v_q is null or m.full_name ilike '%'||v_q||'%' or coalesce(m.preferred_name,'') ilike '%'||v_q||'%'
             or coalesce(m.household_name,'') ilike '%'||v_q||'%' or coalesce(m.phone,'') ilike '%'||v_q||'%'
             or coalesce(m.church_office,'') ilike '%'||v_q||'%')
      order by lower(m.full_name)
      limit v_limit
    ) x
  ), '[]'::jsonb);
end;
$$;

-- 5) 교적카드 상세(열람 감사기록 포함) -----------------------------------------
create or replace function public.church_registry_get(
  p_church_slug text,
  p_id uuid,
  p_actor uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, church_private
as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_member church_private.members%rowtype;
begin
  select * into v_member from church_private.members where id=p_id and tenant_id=v_tenant;
  if v_member.id is null then raise exception 'member not found' using errcode='P0002'; end if;

  insert into church_private.audit_logs(tenant_id,church_slug,actor_user_id,action,entity_type,entity_id,detail)
  values (v_tenant,p_church_slug,p_actor,'registry.view','member',v_member.id::text,'{}'::jsonb);

  return jsonb_build_object(
    'member', church_private.registry_row(v_member),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object('id',e.id,'event_type',e.event_type,'event_date',e.event_date,
        'summary',e.summary,'created_at',e.created_at) order by e.event_date desc, e.created_at desc)
      from church_private.member_registry_events e
      where e.tenant_id=v_tenant and e.member_id=v_member.id
    ), '[]'::jsonb),
    'household', coalesce((
      select jsonb_agg(jsonb_build_object('id',h.id,'full_name',h.full_name,'household_role',h.household_role,
        'status',h.status,'birth_date',h.birth_date) order by h.birth_date nulls last, h.full_name)
      from church_private.members h
      where h.tenant_id=v_tenant and v_member.household_name is not null
        and h.household_name=v_member.household_name and h.id<>v_member.id
    ), '[]'::jsonb)
  );
end;
$$;

-- 6) 교적 등록·수정(변동이력 자동 기록) ---------------------------------------
create or replace function public.church_registry_upsert(
  p_church_slug text,
  p_payload jsonb,
  p_actor uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, church_private
as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_id uuid := nullif(trim(coalesce(p_payload->>'id','')),'')::uuid;
  v_old church_private.members%rowtype;
  v_new church_private.members%rowtype;
  v_name text := nullif(trim(coalesce(p_payload->>'full_name','')),'');
  v_status text := coalesce(nullif(trim(coalesce(p_payload->>'status','')),''),'active');
  v_label jsonb := '{"active":"등록","newcomer":"새가족","inactive":"비활동","transferred":"이명(전출)","deceased":"별세"}'::jsonb;
  v_baptism jsonb := '{"none":"없음","infant":"유아세례","catechumen":"학습","confirmed":"입교","baptized":"세례"}'::jsonb;
  v_changed text[];
  f text;
  fields text[] := array['full_name','preferred_name','phone','email','household_name','household_role','gender',
    'birth_date','birth_calendar','address','occupation','church_office','baptism_status','baptism_date',
    'baptism_church','previous_church','referrer','registry_note','joined_on','left_on','status'];
begin
  if v_name is null then raise exception 'name required' using errcode='22023'; end if;

  if v_id is not null then
    select * into v_old from church_private.members where id=v_id and tenant_id=v_tenant for update;
    if v_old.id is null then raise exception 'member not found' using errcode='P0002'; end if;
  end if;

  if v_id is null then
    insert into church_private.members(tenant_id,church_slug,full_name,status,created_by)
    values (v_tenant,p_church_slug,v_name,v_status,p_actor) returning id into v_id;
  end if;

  update church_private.members set
    full_name=v_name,
    preferred_name=nullif(trim(coalesce(p_payload->>'preferred_name','')),''),
    phone=nullif(trim(coalesce(p_payload->>'phone','')),''),
    email=nullif(lower(trim(coalesce(p_payload->>'email',''))),''),
    household_name=nullif(trim(coalesce(p_payload->>'household_name','')),''),
    household_role=nullif(trim(coalesce(p_payload->>'household_role','')),''),
    gender=nullif(trim(coalesce(p_payload->>'gender','')),''),
    birth_date=nullif(trim(coalesce(p_payload->>'birth_date','')),'')::date,
    birth_calendar=coalesce(nullif(trim(coalesce(p_payload->>'birth_calendar','')),''),'solar'),
    address=nullif(trim(coalesce(p_payload->>'address','')),''),
    occupation=nullif(trim(coalesce(p_payload->>'occupation','')),''),
    church_office=nullif(trim(coalesce(p_payload->>'church_office','')),''),
    baptism_status=coalesce(nullif(trim(coalesce(p_payload->>'baptism_status','')),''),'none'),
    baptism_date=nullif(trim(coalesce(p_payload->>'baptism_date','')),'')::date,
    baptism_church=nullif(trim(coalesce(p_payload->>'baptism_church','')),''),
    previous_church=nullif(trim(coalesce(p_payload->>'previous_church','')),''),
    referrer=nullif(trim(coalesce(p_payload->>'referrer','')),''),
    registry_note=nullif(trim(coalesce(p_payload->>'registry_note','')),''),
    joined_on=nullif(trim(coalesce(p_payload->>'joined_on','')),'')::date,
    left_on=nullif(trim(coalesce(p_payload->>'left_on','')),'')::date,
    status=v_status,
    updated_at=now()
  where id=v_id and tenant_id=v_tenant
  returning * into v_new;

  if v_old.id is null then
    insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,event_date,summary,created_by)
    values (v_tenant,p_church_slug,v_id,
      case when v_status='newcomer' then 'newcomer' else 'registered' end,
      coalesce(v_new.joined_on,(now() at time zone 'Asia/Seoul')::date),
      '교적 등록 ('||coalesce(v_label->>v_status,v_status)||')',p_actor);
  else
    if v_old.status is distinct from v_new.status then
      insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,event_date,summary,created_by)
      values (v_tenant,p_church_slug,v_id,
        case v_new.status when 'transferred' then 'transfer_out' when 'deceased' then 'deceased' else 'status_change' end,
        coalesce(case when v_new.status in ('transferred','deceased','inactive') then v_new.left_on end,(now() at time zone 'Asia/Seoul')::date),
        coalesce(v_label->>v_old.status,v_old.status)||' → '||coalesce(v_label->>v_new.status,v_new.status),p_actor);
    end if;
    if v_old.church_office is distinct from v_new.church_office and v_new.church_office is not null then
      insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,summary,created_by)
      values (v_tenant,p_church_slug,v_id,'office','직분: '||coalesce(v_old.church_office,'없음')||' → '||v_new.church_office,p_actor);
    end if;
    if v_old.baptism_status is distinct from v_new.baptism_status and v_new.baptism_status<>'none' then
      insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,event_date,summary,created_by)
      values (v_tenant,p_church_slug,v_id,'baptism',coalesce(v_new.baptism_date,(now() at time zone 'Asia/Seoul')::date),
        '신급: '||coalesce(v_baptism->>v_old.baptism_status,'없음')||' → '||coalesce(v_baptism->>v_new.baptism_status,v_new.baptism_status),p_actor);
    end if;
  end if;

  -- 감사기록에는 바뀐 항목 이름만 남기고 값(개인정보)은 남기지 않는다.
  v_changed := array[]::text[];
  if v_old.id is not null then
    foreach f in array fields loop
      if (to_jsonb(v_old)->f) is distinct from (to_jsonb(v_new)->f) then v_changed := v_changed || f; end if;
    end loop;
  end if;
  insert into church_private.audit_logs(tenant_id,church_slug,actor_user_id,action,entity_type,entity_id,detail)
  values (v_tenant,p_church_slug,p_actor,case when v_old.id is null then 'registry.create' else 'registry.update' end,
    'member',v_id::text,jsonb_build_object('changed_fields',to_jsonb(v_changed)));

  return church_private.registry_row(v_new);
end;
$$;

-- 7) 변동이력 수동 추가 --------------------------------------------------------
create or replace function public.church_registry_event_add(
  p_church_slug text,
  p_payload jsonb,
  p_actor uuid
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = pg_catalog, public, church_private
as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  v_member uuid := nullif(trim(coalesce(p_payload->>'member_id','')),'')::uuid;
  v_row church_private.member_registry_events%rowtype;
begin
  if v_member is null or not exists(select 1 from church_private.members where id=v_member and tenant_id=v_tenant) then
    raise exception 'member not found' using errcode='P0002';
  end if;
  insert into church_private.member_registry_events(tenant_id,church_slug,member_id,event_type,event_date,summary,created_by)
  values (v_tenant,p_church_slug,v_member,
    coalesce(nullif(trim(coalesce(p_payload->>'event_type','')),''),'other'),
    coalesce(nullif(trim(coalesce(p_payload->>'event_date','')),'')::date,(now() at time zone 'Asia/Seoul')::date),
    nullif(trim(coalesce(p_payload->>'summary','')),''),p_actor)
  returning * into v_row;
  return jsonb_build_object('id',v_row.id,'member_id',v_row.member_id,'event_type',v_row.event_type,
    'event_date',v_row.event_date,'summary',v_row.summary,'created_at',v_row.created_at);
end;
$$;

revoke all on function public.church_registry_list(text,text,text,integer) from public,anon,authenticated;
revoke all on function public.church_registry_get(text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.church_registry_upsert(text,jsonb,uuid) from public,anon,authenticated;
revoke all on function public.church_registry_event_add(text,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.church_registry_list(text,text,text,integer) to service_role;
grant execute on function public.church_registry_get(text,uuid,uuid) to service_role;
grant execute on function public.church_registry_upsert(text,jsonb,uuid) to service_role;
grant execute on function public.church_registry_event_add(text,jsonb,uuid) to service_role;
grant execute on function church_private.registry_tenant(text) to service_role;
grant execute on function church_private.registry_row(church_private.members) to service_role;

comment on table church_private.member_registry_events is
  'EKODI Church 교적 변동이력(등록·새가족·세례·직분·이명·별세). 값이 아닌 사건만 기록.';
