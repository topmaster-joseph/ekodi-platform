-- CHURCH-STAFF-MANAGE-001 (2027-01-03 소유자 지시): 에코디교회 「사용자 · 권한」 목록의 수정·삭제.
-- 담임목회자만 쓸 수 있다. 본인 권한을 스스로 낮추거나 지울 수 없고, 사이트AI 점검자(시스템)는 바꾸지 않으며,
-- 이 화면에서 담임목회자를 새로 지정하지 않는다. 모든 변경은 감사기록에 남는다(바꾸기 전 값 포함, 되살릴 수 있게).
create or replace function public.church_staff_manage(p_church_slug text, p_id uuid, p_action text, p_payload jsonb, p_actor uuid)
returns jsonb language plpgsql security definer
set search_path to 'pg_catalog', 'public', 'church', 'church_private' as $$
declare
  v_tenant uuid := church_private.registry_tenant(p_church_slug); -- service_role 확인 포함
  v_old church.staff%rowtype; v_new church.staff%rowtype;
  v_role text; v_active boolean; v_name text;
begin
  perform pg_advisory_xact_lock(hashtextextended(v_tenant::text, 20270103));
  if not exists (select 1 from church.staff where tenant_id = v_tenant and user_id = p_actor and active and role = 'senior_pastor') then
    raise exception 'staff_senior_required' using errcode = '42501';
  end if;
  select * into v_old from church.staff where tenant_id = v_tenant and id = p_id for update;
  if not found then raise exception 'staff_not_found' using errcode = 'P0002'; end if;
  if v_old.role = 'site_ai_auditor' then raise exception 'staff_system' using errcode = '42501'; end if;

  if p_action = 'delete' then
    if v_old.user_id = p_actor then raise exception 'staff_self' using errcode = '42501'; end if;
    delete from church.staff where id = v_old.id;
  elsif p_action = 'update' then
    v_name := case when p_payload ? 'display_name' then nullif(btrim(p_payload->>'display_name'), '') else v_old.display_name end;
    v_role := coalesce(nullif(p_payload->>'role', ''), v_old.role);
    v_active := case when jsonb_typeof(p_payload->'active') = 'boolean' then (p_payload->>'active')::boolean else v_old.active end;
    if length(coalesce(v_name, '')) > 60 then raise exception 'staff_invalid' using errcode = '22023'; end if;
    if v_old.user_id = p_actor and (v_role <> v_old.role or v_active <> v_old.active) then
      raise exception 'staff_self' using errcode = '42501';
    end if;
    if v_role <> v_old.role and v_role not in ('pastor','church_treasurer','church_finance','care_staff','staff','viewer','church_media','church_education','church_mission') then
      raise exception 'staff_invalid' using errcode = '22023';
    end if;
    update church.staff set display_name = v_name, role = v_role, active = v_active where id = v_old.id returning * into v_new;
  else
    raise exception 'staff_invalid' using errcode = '22023';
  end if;

  insert into church_private.audit_logs(tenant_id, church_slug, actor_user_id, action, entity_type, entity_id, detail)
  values (v_tenant, p_church_slug, p_actor, p_action, 'church_staff', v_old.id::text,
    jsonb_build_object('source', 'church-pastor-api', 'before', to_jsonb(v_old),
      'after', case when p_action = 'update' then to_jsonb(v_new) end));
  return case when p_action = 'update' then to_jsonb(v_new) - 'tenant_id' - 'user_id'
    else jsonb_build_object('id', v_old.id, 'deleted', true) end;
end $$;
revoke all on function public.church_staff_manage(text, uuid, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.church_staff_manage(text, uuid, text, jsonb, uuid) to service_role;
