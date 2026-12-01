begin;
create extension if not exists pgtap with schema extensions;
select plan(3);
select is((select count(*)::int from public.activities a join public.tenants t on t.id=a.workspace_tenant_id where t.slug='ekodimission' and a.activity_key='261225-christmas-cooperation' and a.capacity is null and a.status='draft' and a.visibility='private' and not a.registration_open),1,'one independent closed cooperation record');
select ok(position('INVALID_COOPERATION' in pg_get_functiondef('public.mission_christmas_2026_apply(text[],integer,text,text,boolean,boolean)'::regprocedure))>0,'cooperation input validated by server');
select ok(position('then ''cooperation''' in pg_get_functiondef('public.mission_christmas_2026_apply(text[],integer,text,text,boolean,boolean)'::regprocedure))>0,'cooperation role separate from participant');
select * from finish();
rollback;
