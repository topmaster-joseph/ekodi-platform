-- SITE-ADMIN-REGISTRY-002 (owner request 2026-12-12): make every existing site admin visible to the
-- shared header (ADMIN-SITE-SCOPED-001). current_site_activity_contexts() only reads
-- site_access_registry rows whose tenant is operating_model='customer-site'.
--
-- 1) guro and mnubiz already have tenant_admin registrations, but their tenants were created
--    before operating_model existed, so those admins were silently ignored. Mark them as
--    customer sites. Only a blank operating_model is filled; other settings are preserved.
-- 2) volunteer has a site admin in its own service table (volunteer_site_admin_grants) but
--    no tenant, so the header cannot see it. Create the roster tenant and mirror the active
--    service admin(s) as tenant_admin. No new person is granted anything they do not already
--    manage in that service.
-- Additive and idempotent.

update public.tenants t
   set settings = coalesce(t.settings, '{}'::jsonb)
       || jsonb_build_object('operating_model', 'customer-site', 'site_key', t.slug,
            'canonical_path', '/' || t.slug, 'canonical_url', 'https://ekodi.kr/' || t.slug,
            'operating_model_source', 'owner_request_2026-12-12')
 where t.slug in ('guro', 'mnubiz')
   and coalesce(t.settings->>'operating_model', '') = '';

insert into public.tenants (slug, name, kind, status, settings)
select 'volunteer', '에코디 봉사', 'organization', 'active',
       jsonb_build_object('site_key', 'volunteer', 'operating_model', 'customer-site', 'canonical_path', '/volunteer',
         'canonical_url', 'https://ekodi.kr/volunteer', 'ownership', 'ekodi', 'created_source', 'owner_request_2026-12-12')
 where not exists (select 1 from public.tenants t where t.slug = 'volunteer');

-- The volunteer service table exists only where the volunteer service is deployed (production);
-- on other projects this mirror step is skipped.
do $mirror$
begin
  if to_regclass('public.volunteer_site_admin_grants') is null then
    return;
  end if;
  insert into public.site_access_registry (email, site_key, tenant_id, role, status, source, note)
  select lower(u.email), 'volunteer', t.id, 'tenant_admin'::app_role, 'active', 'service-admin-mirror',
         'Mirrored from volunteer_site_admin_grants (owner request 2026-12-12)'
    from public.volunteer_site_admin_grants g
    join auth.users u on u.id = g.user_id
    join public.tenants t on t.slug = 'volunteer'
   where g.status = 'active'
     and coalesce(u.email, '') <> ''
     and not exists (
       select 1 from public.site_access_registry r
        where r.tenant_id = t.id and lower(r.email) = lower(u.email));
end
$mirror$;
