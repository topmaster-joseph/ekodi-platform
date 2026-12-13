-- EKODI Travel org codes (#12047 step 1 fix).
-- The hub and site paths use short org codes (ekodichurch, ekodimission) while the workspace
-- tenant slug for the church is 'ekodi-church'. The first travel migration joined on the code
-- and therefore never seeded the church as co-host. Map code <-> tenant explicitly. Additive, idempotent.

create or replace function public.travel_org_code(p_tenant_slug text)
returns text language sql immutable set search_path=public,pg_temp as $$
  select case p_tenant_slug when 'ekodi-church' then 'ekodichurch' else p_tenant_slug end;
$$;
revoke all on function public.travel_org_code(text) from public;

create or replace function public.travel_org_tenant(p_code text)
returns uuid language sql stable security definer set search_path=public,pg_temp as $$
  select id from public.tenants
  where slug = case p_code when 'ekodichurch' then 'ekodi-church' else p_code end
     or (p_code = 'ekodichurch' and slug = 'ekodichurch')
  order by (slug = case p_code when 'ekodichurch' then 'ekodi-church' else p_code end) desc
  limit 1;
$$;
revoke all on function public.travel_org_tenant(text) from public, anon, authenticated;

-- Public hub list now speaks org codes for host and co-hosts, and filters by code.
create or replace function public.travel_public_list(p_org text default null)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  with trips as (
    select a.*,public.travel_org_code(t.slug) as host_code,
      coalesce((select jsonb_agg(jsonb_build_object('org',public.travel_org_code(ct.slug),'role',c.role) order by ct.slug)
        from public.mission_trip_cohosts c join public.tenants ct on ct.id=c.tenant_id where c.activity_id=a.id),'[]'::jsonb) as cohosts
    from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
    where a.metadata->>'series_key'='mission-trip' and a.visibility='public' and a.status in ('published','closed','archived')
  )
  select jsonb_build_object('ok',true,'trips',coalesce(jsonb_agg(jsonb_build_object(
    'slug',x.metadata->>'trip_slug','host',x.host_code,'cohosts',x.cohosts,'status',x.status,
    'title',x.metadata->'plan'->'basic'->'title','theme',x.metadata->'plan'->'basic'->'theme',
    'dateLabel',x.metadata->'plan'->'basic'->'dateLabel','startDate',x.metadata->'plan'->'basic'->>'startDate',
    'endDate',x.metadata->'plan'->'basic'->>'endDate','city',x.metadata->'plan'->'basic'->'city',
    'country',x.metadata->'plan'->'basic'->>'country','scope',x.metadata->'plan'->'basic'->>'scope',
    'kind',coalesce(x.metadata->'plan'->'basic'->>'kind','mission'),
    'stage',x.metadata->'plan'->'basic'->>'stage','stageLabel',x.metadata->'plan'->'basic'->'stageLabel')
    order by x.starts_at desc nulls last),'[]'::jsonb))
  from trips x
  where nullif(p_org,'') is null or x.host_code=p_org or x.cohosts @> jsonb_build_array(jsonb_build_object('org',p_org));
$$;
revoke all on function public.travel_public_list(text) from public;
grant execute on function public.travel_public_list(text) to anon,authenticated;

-- Host operators add or remove a co-host by org code. Listing only, never member data.
create or replace function public.mission_trip_admin_set_cohost(p_slug text,p_cohost text,p_active boolean,p_role text default 'cohost',p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_tenant uuid;
begin
  a:=public.mission_trip_require_operator(p_slug,p_workspace);
  if coalesce(p_role,'cohost') not in ('cohost','partner') then raise exception 'COHOST_ROLE_INVALID'; end if;
  v_tenant:=public.travel_org_tenant(p_cohost);
  if v_tenant is null then raise exception 'WORKSPACE_NOT_FOUND'; end if;
  if v_tenant=a.workspace_tenant_id then raise exception 'COHOST_IS_HOST'; end if;
  if coalesce(p_active,false) then
    insert into public.mission_trip_cohosts(activity_id,tenant_id,role,created_by) values(a.id,v_tenant,coalesce(p_role,'cohost'),auth.uid())
    on conflict(activity_id,tenant_id) do update set role=excluded.role;
  else
    delete from public.mission_trip_cohosts where activity_id=a.id and tenant_id=v_tenant;
  end if;
  perform public.mission_trip_log(a.id,'cohost',case when coalesce(p_active,false) then '공동주관 추가: ' else '공동주관 해제: ' end||p_cohost,null,jsonb_build_object('org',p_cohost,'active',coalesce(p_active,false),'role',p_role));
  return jsonb_build_object('ok',true,'org',p_cohost,'active',coalesce(p_active,false));
end; $$;
revoke all on function public.mission_trip_admin_set_cohost(text,text,boolean,text,text) from public,anon;
grant execute on function public.mission_trip_admin_set_cohost(text,text,boolean,text,text) to authenticated;

-- 2027 Fukuoka: EKODI Mission hosts with EKODI Church (seed basic.organizer).
insert into public.mission_trip_cohosts(activity_id,tenant_id,role)
select a.id,public.travel_org_tenant('ekodichurch'),'cohost' from public.activities a
join public.tenants h on h.id=a.workspace_tenant_id and h.slug='ekodimission'
where a.metadata->>'series_key'='mission-trip' and a.metadata->>'trip_slug'='2027-fukuoka'
  and public.travel_org_tenant('ekodichurch') is not null
on conflict do nothing;
