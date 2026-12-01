select
 (select count(*)=17 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s) as exact_count,
 (select count(*)=14 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s where activity_key ~ '^2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm)$' and capacity=5) as outreach,
 (select count(*)=1 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s where activity_key='261225-christmas-open-table' and capacity=50) as table_capacity,
 (select count(*)=1 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s where activity_key='261225-christmas-worship') as worship,
 (select count(*)=1 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s where activity_key='261225-christmas-cooperation' and capacity is null) as cooperation,
 (select count(*)=17 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s where metadata->>'fee_krw'='0') as free,
 (select count(*)=17 from (select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') s where status='draft' and visibility='private' and not registration_open) as closed,
 (select count(*)=3 from pg_trigger where tgrelid='public.activity_participations'::regclass and tgname in ('activity_christmas_2026_capacity_guard','mission_christmas_2026_identity_guard','mission_christmas_2026_free_guard') and not tgisinternal and tgenabled='O') as guards,
 has_function_privilege('anon','public.mission_christmas_2026_public_catalog()','EXECUTE') as public_read,
 not has_function_privilege('anon','public.mission_christmas_2026_apply(text[],integer,text,text,boolean,boolean)','EXECUTE') as private_write,
 not has_function_privilege('anon','public.mission_christmas_2026_publish(boolean)','EXECUTE') as private_publish,
 has_function_privilege('authenticated','public.mission_christmas_2026_admin_settings(text,text,boolean)','EXECUTE') as admin_entry,
 jsonb_array_length(public.mission_christmas_2026_public_catalog()->'activities')=0 as public_empty;
