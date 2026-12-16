-- EKODI 참여현황·참여관리 (EKODI-PARTICIPATION-001, 2026-12-13).
-- Owner instruction: every site's 마이페이지 shows members their 참여현황 and, to managers, a
-- 참여관리 menu for QR check-ins; 최고관리자 sees the same in each site's 마이페이지 and, on the
-- 최고관리자 전용 페이지, picks a site from a select box to see and manage its QR requests.
--
--  * presence_staff_allowed also admits platform administrators (profiles.platform_admin),
--    following the standing rule that the two 최고관리자 hold every permission on every site.
--  * presence_qr_overview: one site's participation summary for its managers (open meetings,
--    pending requests, recent meetings). Names of members are not included.
-- No new tables.

create or replace function public.presence_staff_allowed(p_tenant uuid,p_actor uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select p_tenant is not null and p_actor is not null and (
    exists (select 1 from public.tenant_members tm
      where tm.tenant_id=p_tenant and tm.user_id=p_actor and tm.status='active'
      and tm.role::text in ('tenant_admin','store_owner'))
    or exists(select 1 from public.site_access_registry sar
      join auth.users u on lower(u.email)=lower(sar.email)
      where sar.tenant_id=p_tenant and u.id=p_actor
      and sar.status='active' and sar.role::text='tenant_admin')
    or exists(select 1 from public.profiles p where p.user_id=p_actor and p.platform_admin is true)
  );
$$;
revoke all on function public.presence_staff_allowed(uuid,uuid) from public,anon,authenticated;
grant execute on function public.presence_staff_allowed(uuid,uuid) to service_role;

create or replace function public.presence_qr_overview(p_tenant_slug text,p_actor uuid)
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
  return jsonb_build_object(
    'tenant',lower(trim(p_tenant_slug)),
    'pending_total',(select count(*) from presence_private.observations o
       where o.tenant_id=v_tenant and o.origin='qr' and o.state='pending'),
    'open',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at,
        'pending',(select count(*) from presence_private.observations o where o.tenant_id=v_tenant and o.session_id=s.id and o.origin='qr' and o.state='pending'),
        'attended',(select count(distinct a.person_id) from presence_private.attendances a where a.tenant_id=v_tenant and a.session_id=s.id and a.status<>'retracted'))
        order by s.starts_at desc)
      from presence_private.sessions s where s.tenant_id=v_tenant and s.status='open'),'[]'::jsonb),
    'recent',coalesce((select jsonb_agg(x order by x->>'starts_at' desc) from (
        select jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at,'status',s.status,
          'pending',(select count(*) from presence_private.observations o where o.tenant_id=v_tenant and o.session_id=s.id and o.origin='qr' and o.state='pending'),
          'attended',(select count(distinct a.person_id) from presence_private.attendances a where a.tenant_id=v_tenant and a.session_id=s.id and a.status<>'retracted')) x
        from presence_private.sessions s where s.tenant_id=v_tenant and s.starts_at>now()-interval '60 days'
        order by s.starts_at desc limit 10) q),'[]'::jsonb)
  );
end;
$$;
revoke all on function public.presence_qr_overview(text,uuid) from public,anon,authenticated;
grant execute on function public.presence_qr_overview(text,uuid) to service_role;
