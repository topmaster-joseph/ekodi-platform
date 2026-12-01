-- Read-only diagnostics, never return records or personal information.
select
 (select count(*)=1 from public.tenants where slug='ekodimission') as mission_tenant,
 to_regprocedure('public.activity_registration_is_open(public.activities)') is not null as registration_guard,
 to_regprocedure('public.activity_block_closed_public_registration()') is not null as close_helper,
 exists(select 1 from pg_trigger where tgrelid='public.activity_participations'::regclass and tgname='activity_public_registration_close_guard' and not tgisinternal and tgenabled='O') as close_trigger,
 to_regprocedure('public.activity_is_workspace_operator(uuid)') is not null as operator_guard,
 to_regprocedure('private.current_person_id()') is not null as identity_helper,
 to_regprocedure('public.activity_record_participation_audit(uuid,uuid,text,jsonb,jsonb,text)') is not null as audit_helper,
 (select count(*) from information_schema.columns where table_schema='public' and table_name='activity_participations' and column_name in ('fee_amount','payment_status','paid_amount','paid_at','payment_method','payment_note')) as payment_columns,
 (select count(*) from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') as christmas_records;
