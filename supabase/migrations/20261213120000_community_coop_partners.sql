-- 우리 동네, 함께 만드는 성탄 — phase 2: partner (church · group · shop · person) management.
-- Reusable for any year-round programme (program_key), owned by the EKODI Mission workspace.
-- Tables live in `private` (not exposed by PostgREST). Only these functions reach them:
--   community_coop_public_partners(text)          anon/authenticated · confirmed + consented names only
--   community_coop_admin_partners(text)           workspace operator · full list + status counts
--   community_coop_admin_save_partner(...)        workspace operator · insert/update + audit
-- No participant personal data is stored here: contacts stay in the existing audited ledger.
create schema if not exists private;

create table if not exists private.community_coop_partners(
  id uuid primary key default gen_random_uuid(),
  workspace_tenant_id uuid not null references public.tenants(id),
  program_key text not null check (program_key ~ '^[a-z0-9][a-z0-9-]{2,39}$'),
  org_name text not null check (length(btrim(org_name)) between 1 and 80),
  org_type text not null check (org_type in ('church','group','shop','person','family','company','public','other')),
  area text check (area is null or length(area)<=60),
  status text not null default 'candidate' check (status in ('candidate','invite_ready','invited','negotiating','confirmed','active','completed','on_hold','cancelled')),
  public_consent boolean not null default false,
  consent_recorded_at timestamptz,
  public_note text check (public_note is null or length(public_note)<=120),
  internal_note text check (internal_note is null or length(internal_note)<=1000),
  source text not null default 'admin' check (source in ('admin','seed','application')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (workspace_tenant_id,program_key,org_name)
);
create index if not exists community_coop_partners_program_idx on private.community_coop_partners(workspace_tenant_id,program_key,status);

create table if not exists private.community_coop_partner_events(
  id bigint generated always as identity primary key,
  partner_id uuid not null references private.community_coop_partners(id) on delete cascade,
  actor_id uuid default auth.uid(),
  action text not null check (action in ('create','update','status','consent')),
  before_state jsonb,
  after_state jsonb not null,
  created_at timestamptz not null default now()
);

alter table private.community_coop_partners enable row level security;
alter table private.community_coop_partner_events enable row level security;
revoke all on private.community_coop_partners from public,anon,authenticated;
revoke all on private.community_coop_partner_events from public,anon,authenticated;

-- Public: only partners that are confirmed/active/completed AND recorded their consent to be shown.
create or replace function public.community_coop_public_partners(p_program_key text)
returns jsonb language sql stable security definer set search_path=public,private,pg_temp as $$
  select jsonb_build_object('ok',true,'program_key',p_program_key,'partners',coalesce(jsonb_agg(jsonb_build_object(
      'name',p.org_name,'type',p.org_type,'area',p.area,'note',p.public_note) order by p.org_type,p.org_name),'[]'::jsonb))
  from private.community_coop_partners p join public.tenants t on t.id=p.workspace_tenant_id
  where t.slug='ekodimission' and p.program_key=p_program_key
    and p.public_consent and p.status in ('confirmed','active','completed');
$$;
revoke all on function public.community_coop_public_partners(text) from public,anon,authenticated,service_role;
grant execute on function public.community_coop_public_partners(text) to anon,authenticated;

create or replace function public.community_coop_admin_partners(p_program_key text)
returns jsonb language plpgsql stable security definer set search_path=public,private,pg_temp as $$
declare tenant uuid;
begin
  select id into tenant from public.tenants where slug='ekodimission';
  if tenant is null or public.activity_is_workspace_operator(tenant) is not true then raise exception 'COOP_ADMIN_FORBIDDEN'; end if;
  return jsonb_build_object('ok',true,'program_key',p_program_key,
    'partners',coalesce((select jsonb_agg(to_jsonb(p)-'workspace_tenant_id' order by p.status,p.org_type,p.org_name)
       from private.community_coop_partners p where p.workspace_tenant_id=tenant and p.program_key=p_program_key),'[]'::jsonb),
    'counts',coalesce((select jsonb_object_agg(status,n) from (select status,count(*) n from private.community_coop_partners
       where workspace_tenant_id=tenant and program_key=p_program_key group by status) c),'{}'::jsonb));
end;
$$;
revoke all on function public.community_coop_admin_partners(text) from public,anon,authenticated,service_role;
grant execute on function public.community_coop_admin_partners(text) to authenticated;

create or replace function public.community_coop_admin_save_partner(
  p_id uuid,p_program_key text,p_org_name text,p_org_type text,p_area text,p_status text,
  p_public_consent boolean,p_public_note text,p_internal_note text
) returns jsonb language plpgsql security definer set search_path=public,private,pg_temp as $$
declare tenant uuid; old private.community_coop_partners%rowtype; saved private.community_coop_partners%rowtype; act text;
begin
  select id into tenant from public.tenants where slug='ekodimission';
  if tenant is null or public.activity_is_workspace_operator(tenant) is not true then raise exception 'COOP_ADMIN_FORBIDDEN'; end if;
  if p_id is null then
    insert into private.community_coop_partners(workspace_tenant_id,program_key,org_name,org_type,area,status,public_consent,consent_recorded_at,public_note,internal_note)
    values(tenant,p_program_key,btrim(p_org_name),p_org_type,nullif(btrim(coalesce(p_area,'')),''),coalesce(p_status,'candidate'),
      coalesce(p_public_consent,false),case when coalesce(p_public_consent,false) then now() end,
      nullif(btrim(coalesce(p_public_note,'')),''),nullif(btrim(coalesce(p_internal_note,'')),''))
    returning * into saved;
    act:='create';
  else
    select * into old from private.community_coop_partners where id=p_id and workspace_tenant_id=tenant for update;
    if not found then raise exception 'COOP_PARTNER_NOT_FOUND'; end if;
    update private.community_coop_partners set
      org_name=btrim(p_org_name),org_type=p_org_type,area=nullif(btrim(coalesce(p_area,'')),''),status=p_status,
      public_consent=coalesce(p_public_consent,false),
      consent_recorded_at=case when coalesce(p_public_consent,false) and not old.public_consent then now()
                               when coalesce(p_public_consent,false) then old.consent_recorded_at end,
      public_note=nullif(btrim(coalesce(p_public_note,'')),''),internal_note=nullif(btrim(coalesce(p_internal_note,'')),''),
      updated_at=now()
    where id=p_id returning * into saved;
    act:=case when old.public_consent is distinct from saved.public_consent then 'consent'
              when old.status is distinct from saved.status then 'status' else 'update' end;
  end if;
  insert into private.community_coop_partner_events(partner_id,action,before_state,after_state)
  values(saved.id,act,case when old.id is null then null else to_jsonb(old)-'workspace_tenant_id' end,to_jsonb(saved)-'workspace_tenant_id');
  return jsonb_build_object('ok',true,'action',act,'partner',to_jsonb(saved)-'workspace_tenant_id');
end;
$$;
revoke all on function public.community_coop_admin_save_partner(uuid,text,text,text,text,text,boolean,text,text) from public,anon,authenticated,service_role;
grant execute on function public.community_coop_admin_save_partner(uuid,text,text,text,text,text,boolean,text,text) to authenticated;

-- Internal candidate list from the 2026 plan. Never public: status 'candidate', no consent.
insert into private.community_coop_partners(workspace_tenant_id,program_key,org_name,org_type,area,source)
select t.id,'christmas-2026',c.name,c.kind,'청계면 및 인근','seed'
from public.tenants t cross join (values
  ('청계제일교회','church'),('청계중앙교회','church'),('엘림전원교회','church'),('글로벌교회','church'),
  ('빈들에세운교회','church'),('전원교회','church'),('도림교회','church'),('신성교회','church'),
  ('청계면 상인회','group'),('청계면 도시재생 주민협의체','group'),('청계면 마을공동체·이장단','group'),
  ('지역사회보장협의체','public'),('국립목포대학교 학생회','group'),('대학 기독학생 공동체','group'),
  ('외국인 유학생 공동체','group'),('지역 음악인·예술인','group'),('지역 소상공인','shop'),('지역 봉사단체','group')
) as c(name,kind)
where t.slug='ekodimission'
on conflict (workspace_tenant_id,program_key,org_name) do nothing;
