-- 2026-12-25: the read-only postflight role cannot execute ekodi_default_site_admin_emails() (revoked from public),
-- so the pair is inlined here; the write itself was applied (run 51644519227, production HTTP 201).
-- SITE-ADMIN-REGISTRY-002 postflight (read-only): existing site admins are now visible to
-- current_site_activity_contexts() (customer-site tenants) and the volunteer roster exists.
select jsonb_build_object(
  'guro_customer_site', exists(select 1 from public.tenants where slug='guro' and settings->>'operating_model'='customer-site'),
  'mnubiz_customer_site', exists(select 1 from public.tenants where slug='mnubiz' and settings->>'operating_model'='customer-site'),
  'volunteer_roster', exists(select 1 from public.tenants where slug='volunteer' and settings->>'operating_model'='customer-site'),
  'volunteer_mirror', to_regclass('public.volunteer_site_admin_grants') is null
     or (select count(*) from public.volunteer_site_admin_grants where status='active')
      <= (select count(*) from public.site_access_registry r join public.tenants t on t.id=r.tenant_id
           where t.slug='volunteer' and r.status='active' and r.role='tenant_admin'),
  -- SITE-ADMIN-REGISTRY-003: both default super admins on every tenant, trigger in place, helpers not public.
  'every_tenant_has_both_super_admins', not exists (
    select 1 from public.tenants t cross join unnest(array['topmaster.joseph@gmail.com','joseph@ekodi.kr']::text[]) e
     where not exists (select 1 from public.site_access_registry r where r.tenant_id=t.id and lower(r.email)=e
                        and r.role::text='tenant_admin' and r.status in ('active','pre_registered'))),
  -- SITE-COMMON-ADMIN-001: every site with the common admin screen has its roster tenant.
  'common_admin_site_rosters', (select count(*) from public.tenants where status='active' and settings->>'operating_model'='customer-site'
     and slug in ('learn','photos','bible','admission','policy','village','messenger','video','music'))=9,
  'default_admin_trigger', exists (select 1 from pg_trigger where tgname='tenants_default_site_admins' and tgrelid='public.tenants'::regclass),
  'default_admin_helpers_not_public', not has_function_privilege('authenticated','public.ekodi_default_site_admin_emails()','execute')
     and not has_function_privilege('authenticated','public.ekodi_register_default_site_admins()','execute'),
  -- SITE-AI-FLEET-INSPECTION-001: the read-only role exists and can never become a tenant member.
  'site_ai_auditor_role', exists (select 1 from pg_enum e join pg_type t on t.oid=e.enumtypid where t.typname='app_role' and e.enumlabel='site_ai_auditor'),
  'site_ai_auditor_never_member', exists (select 1 from pg_trigger where tgname='tenant_members_no_site_ai_auditor' and tgrelid='public.tenant_members'::regclass)
     and not exists (select 1 from public.tenant_members where role::text='site_ai_auditor')
) as result;
