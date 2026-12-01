-- Versioned guarded repair; derive report totals, never insert a financial entry.
-- Scope row lock serializes pledge changes with volunteer_finance_command.
create or replace function public.volunteer_sync_confirmed_pledge_report()
returns trigger language plpgsql security definer set search_path='' as $fn$
declare old_activity uuid; new_activity uuid; s public.volunteer_finance_scope%rowtype;
 v_confirmed bigint; v_income bigint; v_expense bigint;
begin
 if TG_OP<>'INSERT' then
  if old.status='confirmed' and old.confirmed_at is not null then old_activity:=old.activity_id;end if;
 end if;
 if TG_OP<>'DELETE' then
  if new.status='confirmed' and new.confirmed_at is not null then new_activity:=new.activity_id;end if;
 end if;
 if old_activity is null and new_activity is null then return null;end if;
 for s in select x.* from public.volunteer_finance_scope x
  join public.activities a on a.id=x.activity_id
  join public.tenants t on t.id=x.tenant_id
  join public.organization_finance_reports r on r.id=x.report_id and r.tenant_id=x.tenant_id
  where x.activity_id in(old_activity,new_activity) and a.activity_type='volunteer'
   and a.workspace_tenant_id<>x.tenant_id and t.settings->>'accounting_only'='true'
   and t.settings->>'activity_key'=a.activity_key and r.publication_state='hidden'
  order by x.activity_id for update of x
 loop
  select coalesce(sum(p.amount_krw),0) into v_confirmed from public.volunteer_pledges p
   where p.activity_id=s.activity_id and p.status='confirmed' and p.confirmed_at is not null;
  select coalesce(sum(e.amount) filter(where e.entry_type='income'),0),
         coalesce(sum(e.amount) filter(where e.entry_type='expense'),0)
   into v_income,v_expense from public.organization_finance_entries e
   join public.volunteer_finance_entry_control c on c.entry_id=e.id
   where c.activity_id=s.activity_id and not c.cancelled and e.tenant_id=s.tenant_id and e.report_id=s.report_id;
  update public.organization_finance_reports set income_total=v_income+v_confirmed,
    expense_total=v_expense,closing_balance=v_income+v_confirmed-v_expense,updated_at=now()
   where id=s.report_id and tenant_id=s.tenant_id and publication_state='hidden'
    and (income_total,expense_total,closing_balance) is distinct from (v_income+v_confirmed,v_expense,v_income+v_confirmed-v_expense);
 end loop;
 return null;
end $fn$;
revoke all on function public.volunteer_sync_confirmed_pledge_report() from public,anon,authenticated;
-- Trigger is internal: direct function execution not granted to browser users.
drop trigger if exists volunteer_confirmed_pledge_report_sync on public.volunteer_pledges;
create trigger volunteer_confirmed_pledge_report_sync
after insert or update of status,confirmed_at,amount_krw,activity_id or delete on public.volunteer_pledges
for each row execute function public.volunteer_sync_confirmed_pledge_report();

-- Reconcile the existing event report once without fabricating any income or pledge.
do $sync$
declare s public.volunteer_finance_scope%rowtype; confirmed bigint; i bigint; e bigint;
begin
 select x.* into strict s from public.volunteer_finance_scope x
 join public.activities a on a.id=x.activity_id join public.tenants t on t.id=x.tenant_id
 join public.organization_finance_reports r on r.id=x.report_id and r.tenant_id=x.tenant_id
 where a.activity_key='261205-coal-delivery' and a.activity_type='volunteer'
 and a.workspace_tenant_id<>x.tenant_id and t.settings->>'accounting_only'='true'
 and t.settings->>'activity_key'=a.activity_key and r.publication_state='hidden' for update of x;
 select coalesce(sum(amount_krw),0) into confirmed from public.volunteer_pledges where activity_id=s.activity_id and status='confirmed' and confirmed_at is not null;
 select coalesce(sum(f.amount) filter(where f.entry_type='income'),0),coalesce(sum(f.amount) filter(where f.entry_type='expense'),0)
 into i,e from public.organization_finance_entries f join public.volunteer_finance_entry_control c on c.entry_id=f.id
 where c.activity_id=s.activity_id and not c.cancelled and f.tenant_id=s.tenant_id and f.report_id=s.report_id;
 update public.organization_finance_reports set income_total=i+confirmed,expense_total=e,closing_balance=i+confirmed-e,updated_at=now()
 where id=s.report_id and tenant_id=s.tenant_id and publication_state='hidden'
 and (income_total,expense_total,closing_balance) is distinct from (i+confirmed,e,i+confirmed-e);
end $sync$;
