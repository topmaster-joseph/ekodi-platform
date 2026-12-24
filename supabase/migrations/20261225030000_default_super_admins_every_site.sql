-- SITE-ADMIN-REGISTRY-003 (owner rule 2026-12-25): "무조건 기본적으로 최고관리자 2명을 등록".
-- Every site (tenant) carries the two EKODI super-admin accounts as tenant_admin, both for
-- existing tenants (backfill) and for every tenant created from now on (trigger).
-- The two accounts are the same pair that public.ekodi_platform_admin_for_auth_user() already
-- recognises as platform admins; this does not widen who is a super admin.
-- A revoked/disabled row for these accounts is re-activated (owner rule: always registered).
-- Additive and idempotent: no delete, no grant to anon/authenticated.

create or replace function public.ekodi_default_site_admin_emails()
returns text[]
language sql
immutable
set search_path to 'public'
as $$ select array['topmaster.joseph@gmail.com','joseph@ekodi.kr']::text[] $$;

revoke all on function public.ekodi_default_site_admin_emails() from public, anon, authenticated;

create or replace function public.ekodi_register_default_site_admins()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.site_access_registry (email, site_key, tenant_id, role, status, source, note)
  select e, coalesce(nullif(new.settings->>'site_key', ''), new.slug), new.id, 'tenant_admin'::app_role,
         'active', 'platform-default-admin', 'Default EKODI super admin (owner rule 2026-12-25)'
    from unnest(public.ekodi_default_site_admin_emails()) as e
  on conflict (email, site_key, tenant_id, role)
  do update set status = 'active', updated_at = now()
   where public.site_access_registry.status not in ('active', 'pre_registered');
  return new;
end
$$;

revoke all on function public.ekodi_register_default_site_admins() from public, anon, authenticated;

drop trigger if exists tenants_default_site_admins on public.tenants;
create trigger tenants_default_site_admins
  after insert on public.tenants
  for each row execute function public.ekodi_register_default_site_admins();

-- Backfill every existing tenant.
insert into public.site_access_registry (email, site_key, tenant_id, role, status, source, note)
select e, coalesce(nullif(t.settings->>'site_key', ''), t.slug), t.id, 'tenant_admin'::app_role,
       'active', 'platform-default-admin', 'Default EKODI super admin (owner rule 2026-12-25)'
  from public.tenants t
 cross join unnest(public.ekodi_default_site_admin_emails()) as e
 where not exists (
   select 1 from public.site_access_registry r
    where r.tenant_id = t.id and lower(r.email) = e and r.role::text = 'tenant_admin'
      and r.status in ('active', 'pre_registered'))
on conflict (email, site_key, tenant_id, role)
do update set status = 'active', updated_at = now()
 where public.site_access_registry.status not in ('active', 'pre_registered');
