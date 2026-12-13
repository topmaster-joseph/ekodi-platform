-- SITE-ADMIN-REGISTRY-002 postflight (read-only): existing site admins are now visible to
-- current_site_activity_contexts() (customer-site tenants) and the volunteer roster exists.
select jsonb_build_object(
  'guro_customer_site', exists(select 1 from public.tenants where slug='guro' and settings->>'operating_model'='customer-site'),
  'mnubiz_customer_site', exists(select 1 from public.tenants where slug='mnubiz' and settings->>'operating_model'='customer-site'),
  'volunteer_roster', exists(select 1 from public.tenants where slug='volunteer' and settings->>'operating_model'='customer-site'),
  'volunteer_mirror', to_regclass('public.volunteer_site_admin_grants') is null
     or (select count(*) from public.volunteer_site_admin_grants where status='active')
      <= (select count(*) from public.site_access_registry r join public.tenants t on t.id=r.tenant_id
           where t.slug='volunteer' and r.status='active' and r.role='tenant_admin')
) as result;
