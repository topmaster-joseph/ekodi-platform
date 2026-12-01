-- Read only. No participant data.
with tenant as (select id from public.tenants where slug='ekodimission'),
series as (select a.* from public.activities a join tenant t on t.id=a.workspace_tenant_id where a.metadata->>'series_key'='2026-christmas'),
keys as (select a.* from public.activities a join tenant t on t.id=a.workspace_tenant_id where a.activity_key ~ '^(261225-christmas-(worship|open-table|cooperation)|2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm))$')
select
 (select count(*)=1 from tenant)
 and to_regprocedure('public.activity_registration_is_open(public.activities)') is not null
 and to_regprocedure('public.activity_is_workspace_operator(uuid)') is not null
 and to_regprocedure('private.current_person_id()') is not null
 and to_regprocedure('public.activity_record_participation_audit(uuid,uuid,text,jsonb,jsonb,text)') is not null
 and exists(select 1 from information_schema.columns where table_schema='public' and table_name='activity_participations' and column_name='payment_status')
 as baseline,
 (select count(*)=0 from series) and (select count(*)=0 from keys)
 and to_regprocedure('public.mission_christmas_2026_public_catalog()') is null
 and to_regprocedure('public.mission_christmas_2026_apply(text[],integer,text,text,boolean,boolean)') is null
 and to_regprocedure('public.mission_christmas_2026_publish(boolean)') is null as fresh;
