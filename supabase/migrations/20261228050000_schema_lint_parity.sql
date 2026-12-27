-- SUPABASE-LOCAL-CI-PARITY-001 (2026-12-28): 저장소 기준 스키마를 운영과 맞춰 함수 검사(db lint)를 되살린다.
-- 1) 주보 자료 표의 세 칸은 운영에 이미 있으나 저장소 마이그레이션에 빠져 있었다(운영에서는 변화 없음).
alter table public.church_worship_materials
  add column if not exists bulletin jsonb,
  add column if not exists photo_url text,
  add column if not exists sermon jsonb;

-- 2) 교적 합치기: 동작은 그대로 두고, 검사 도구가 읽지 못하던 동적 record 를 tid 변수로 바꿨다.
create or replace function public.church_registry_merge(p_church_slug text, p_source uuid, p_target uuid, p_actor uuid)
returns jsonb language plpgsql volatile security definer
set search_path = pg_catalog, public, church_private as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug);
  s church_private.members%rowtype; t church_private.members%rowtype;
  fk record; v_ctid tid; v_moved int := 0; v_dropped int := 0;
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
    for v_ctid in execute format('select ctid from %I.%I where %I=$1',fk.sch,fk.tbl,fk.col) using p_source loop
      begin
        execute format('update %I.%I set %I=$1 where ctid=$2',fk.sch,fk.tbl,fk.col) using p_target, v_ctid;
        v_moved := v_moved+1;
      exception when unique_violation then
        execute format('delete from %I.%I where ctid=$1',fk.sch,fk.tbl) using v_ctid;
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
revoke all on function public.church_registry_merge(text,uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function public.church_registry_merge(text,uuid,uuid,uuid) to service_role;
