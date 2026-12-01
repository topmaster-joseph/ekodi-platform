-- Isolated event accounting scope; not a new legal entity or membership grant.
-- Reuses organization finance reports, entries and audit logs. Pledges remain the
-- authoritative donor source: confirmed amounts are projected once, never copied.
create table if not exists public.volunteer_finance_scope(
 activity_id uuid primary key references public.activities(id),
 tenant_id uuid not null unique references public.tenants(id),
 report_id uuid not null unique references public.organization_finance_reports(id),
 planned_income bigint not null default 0 check(planned_income>=0),
 planned_expense bigint not null default 0 check(planned_expense>=0)
);
alter table public.volunteer_finance_scope enable row level security;
revoke all on table public.volunteer_finance_scope from public,anon,authenticated;
grant all on table public.volunteer_finance_scope to service_role;
create table if not exists public.volunteer_finance_entry_control(
 entry_id uuid primary key references public.organization_finance_entries(id),
 activity_id uuid not null references public.volunteer_finance_scope(activity_id),
 request_id uuid not null unique,
 revision integer not null default 1,
 cancelled boolean not null default false
);
alter table public.volunteer_finance_entry_control enable row level security;
revoke all on table public.volunteer_finance_entry_control from public,anon,authenticated;
grant all on table public.volunteer_finance_entry_control to service_role;

-- Provision only the known campaign, no legal entity, user or role is created.
do $init$
declare a uuid; t uuid; r uuid;
begin
 select x.id into a from public.activities x join public.tenants w on w.id=x.workspace_tenant_id
 where w.slug='ekodimission' and x.activity_key='261205-coal-delivery' and x.activity_type='volunteer';
 if a is null then return; end if;
 if exists(select 1 from public.volunteer_finance_scope where activity_id=a) then return; end if;
 insert into public.tenants(slug,name,kind,status,settings)
 values('volunteer-coal-2026-accounting','2026 사랑의 연탄 배달 행사 회계','organization','active',
 jsonb_build_object('accounting_only',true,'activity_key','261205-coal-delivery','legal_entity',false))
 on conflict(slug) do nothing;
 select id into t from public.tenants where slug='volunteer-coal-2026-accounting'
 and settings->>'accounting_only'='true' and settings->>'activity_key'='261205-coal-delivery';
 if t is null then raise exception 'VOLUNTEER_FINANCE_SCOPE_CONFLICT'; end if;
 insert into public.organization_finance_reports(tenant_id,period_label,publication_state,note)
 values(t,'2026 사랑의 연탄 배달','hidden','행사 전용 관리 원장; 선교회 일반회계와 분리')
 on conflict(tenant_id,period_label) do nothing;
 select id into r from public.organization_finance_reports where tenant_id=t and period_label='2026 사랑의 연탄 배달' and publication_state='hidden';
 if r is null then raise exception 'VOLUNTEER_FINANCE_REPORT_CONFLICT'; end if;
 insert into public.volunteer_finance_scope(activity_id,tenant_id,report_id) values(a,t,r);
end $init$;

create or replace function public.volunteer_finance_command(p_workspace_slug text,p_activity_key text,p_action text,p_payload jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare a public.activities%rowtype; s public.volunteer_finance_scope%rowtype;
 e public.organization_finance_entries%rowtype; c public.volunteer_finance_entry_control%rowtype;
 v_id uuid; v_request uuid; v_amount bigint; v_type text; v_category text; v_desc text; v_evidence text; v_date date;
 v_before jsonb; v_after jsonb; v_income bigint; v_expense bigint; v_confirmed bigint; v_pending bigint; v_rows jsonb;
begin
 select x.* into a from public.activities x join public.tenants w on w.id=x.workspace_tenant_id
 where w.slug=p_workspace_slug and x.activity_key=p_activity_key and x.activity_type='volunteer';
 if auth.uid() is null or a.id is null or not(public.volunteer_is_site_admin() or public.activity_is_workspace_operator(a.workspace_tenant_id))
 then raise exception 'VOLUNTEER_FINANCE_FORBIDDEN' using errcode='42501'; end if;
 select * into s from public.volunteer_finance_scope where activity_id=a.id for update;
 if not found or not exists(select 1 from public.organization_finance_reports r join public.tenants t on t.id=r.tenant_id
 where r.id=s.report_id and r.tenant_id=s.tenant_id and r.publication_state='hidden' and t.settings->>'accounting_only'='true'
 and t.settings->>'activity_key'=a.activity_key) then return jsonb_build_object('ok',true,'configured',false); end if;
 if p_action in ('add','edit','cancel') then
  if p_action='add' then
   v_request=(p_payload->>'requestId')::uuid;
   if v_request is null then raise exception 'REQUEST_ID_REQUIRED' using errcode='22023'; end if;
   select * into c from public.volunteer_finance_entry_control where request_id=v_request;
   if found then
    if c.activity_id<>a.id then raise exception 'SCOPE_MISMATCH' using errcode='42501'; end if;
    p_action='list'; -- idempotent retry
   end if;
  else
   select x.* into c from public.volunteer_finance_entry_control x where x.activity_id=a.id and x.entry_id=(p_payload->>'id')::uuid for update;
   if not found or c.cancelled or c.revision is distinct from (p_payload->>'revision')::integer then raise exception 'ENTRY_CONFLICT' using errcode='22023'; end if;
   select * into e from public.organization_finance_entries where id=c.entry_id and tenant_id=s.tenant_id and report_id=s.report_id;
   if not found then raise exception 'SCOPE_MISMATCH' using errcode='42501'; end if;
   v_id=e.id; v_before=to_jsonb(e)||jsonb_build_object('revision',c.revision);
  end if;
  if p_action in ('add','edit') then
   v_amount=(p_payload->>'amount')::bigint; v_type=p_payload->>'type'; v_category=trim(coalesce(p_payload->>'category',''));
   v_desc=trim(coalesce(p_payload->>'description','')); v_evidence=trim(coalesce(p_payload->>'evidence','')); v_date=(p_payload->>'date')::date;
   if v_amount is null or v_amount<1 or v_amount>100000000000 or v_date is null or v_type is null
    or v_type not in ('income','expense') or length(v_desc) not between 1 and 300 or length(v_evidence)>500
    or (v_type='income' and v_category not in ('other_income','opening_funds'))
    or (v_type='expense' and v_category not in ('briquettes','heating_oil','transport','supplies','other_expense'))
    then raise exception 'INVALID_ENTRY' using errcode='22023'; end if;
   if p_action='add' then
    insert into public.organization_finance_entries(tenant_id,report_id,occurred_on,entry_type,category,description,amount,evidence_ref,is_private)
    values(s.tenant_id,s.report_id,v_date,v_type,v_category,v_desc,v_amount,v_evidence,true) returning * into e;
    v_id=e.id;
    insert into public.volunteer_finance_entry_control(entry_id,activity_id,request_id) values(v_id,a.id,v_request);
   else
    update public.organization_finance_entries set occurred_on=v_date,entry_type=v_type,category=v_category,description=v_desc,amount=v_amount,evidence_ref=v_evidence
    where id=v_id and tenant_id=s.tenant_id and report_id=s.report_id returning * into e;
    update public.volunteer_finance_entry_control set revision=revision+1 where entry_id=v_id;
   end if;
   v_after=to_jsonb(e);
  elsif p_action='cancel' then
   update public.volunteer_finance_entry_control set cancelled=true,revision=revision+1 where entry_id=v_id;
   v_after=jsonb_build_object('cancelled',true);
  end if;
  if p_action<>'list' then
   insert into public.organization_audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,detail)
   values(s.tenant_id,auth.uid(),'volunteer_finance_'||p_action,'activity_finance',v_id::text,jsonb_build_object('before',v_before,'after',v_after));
  end if;
 elsif p_action='plan' then
  v_income=(p_payload->>'income')::bigint; v_expense=(p_payload->>'expense')::bigint;
  if v_income is null or v_expense is null or v_income not between 0 and 100000000000 or v_expense not between 0 and 100000000000 then raise exception 'INVALID_PLAN' using errcode='22023'; end if;
  insert into public.organization_audit_logs(tenant_id,actor_user_id,action,entity_type,entity_id,detail)
  values(s.tenant_id,auth.uid(),'volunteer_finance_plan','activity_finance',a.id::text,jsonb_build_object('before',jsonb_build_object('income',s.planned_income,'expense',s.planned_expense),'after',p_payload));
  update public.volunteer_finance_scope set planned_income=v_income,planned_expense=v_expense where activity_id=a.id returning * into s;
 elsif p_action<>'list' then raise exception 'INVALID_ACTION' using errcode='22023'; end if;
 select coalesce(sum(amount_krw) filter(where status='confirmed' and confirmed_at is not null),0),
 coalesce(sum(amount_krw) filter(where status='pending'),0) into v_confirmed,v_pending from public.volunteer_pledges where activity_id=a.id;
 select coalesce(sum(le.amount) filter(where le.entry_type='income' and not lc.cancelled),0),
 coalesce(sum(le.amount) filter(where le.entry_type='expense' and not lc.cancelled),0),
 coalesce(jsonb_agg(jsonb_build_object('id',le.id,'date',le.occurred_on,'type',le.entry_type,'category',le.category,'description',le.description,'amount',le.amount,'evidence',le.evidence_ref,'revision',lc.revision,'cancelled',lc.cancelled) order by le.occurred_on desc,le.created_at desc),'[]'::jsonb)
 into v_income,v_expense,v_rows from public.organization_finance_entries le join public.volunteer_finance_entry_control lc on lc.entry_id=le.id
 where le.tenant_id=s.tenant_id and le.report_id=s.report_id and lc.activity_id=a.id;
 -- The report is private. Totals are derived from the two authoritative sources;
 -- no confirmed pledge is inserted as a duplicate manual entry.
 if p_action<>'list' then update public.organization_finance_reports set income_total=v_income+v_confirmed,expense_total=v_expense,closing_balance=v_income+v_confirmed-v_expense,updated_at=now() where id=s.report_id; end if;
 return jsonb_build_object('ok',true,'configured',true,'income',v_income+v_confirmed,'expense',v_expense,'balance',v_income+v_confirmed-v_expense,'confirmed',v_confirmed,'pending',v_pending,'plannedIncome',s.planned_income,'plannedExpense',s.planned_expense,'entries',v_rows);
end $fn$;
revoke all on function public.volunteer_finance_command(text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.volunteer_finance_command(text,text,text,jsonb) to authenticated;
