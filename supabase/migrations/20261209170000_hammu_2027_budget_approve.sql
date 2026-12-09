-- 함무시찰회: 2027년도 예산 승인 + 예산 시찰회 일자 확정 (owner instruction 2026-12-09 17:01 KST:
-- "12월 8일. 예산 승인해"). The handout printed 12월 6일(화); the owner confirmed 2026-12-08 (Tue).
--
-- Mirrors organization_budget_command('approve_year'): only draft lines change, the 54,050,000원
-- target still holds (lines total exactly the target), approved_by is the owner's EKODI account.
-- Additive/idempotent: re-running changes nothing once approved. Nothing is deleted.
-- Rollback: set the 2027 hammu lines back to status='draft', approved_by/approved_at null,
--           held_at back to 2026-12-06, and remove settings.budget_approvals.2027.

do $$
declare v_tenant uuid; v_total bigint; v_target bigint; v_owner uuid; v_count integer;
begin
  select id, nullif(settings #>> '{budget_targets,2027}','')::bigint into v_tenant, v_target from public.tenants where slug = 'hammu';
  if v_tenant is null then return; end if;
  select coalesce(sum(planned_amount),0) into v_total from public.organization_budget_lines where tenant_id = v_tenant and fiscal_year = 2027;
  if v_target is not null and v_total > v_target then
    raise exception 'budget_over_target 2027: % > %', v_total, v_target;
  end if;
  select id into v_owner from auth.users where lower(email) in ('joseph@ekodi.kr','topmaster.joseph@gmail.com')
    order by (lower(email) = 'joseph@ekodi.kr') desc limit 1;

  update public.organization_budget_lines
     set status = 'approved', approved_by = v_owner, approved_at = '2026-12-08 00:00:00+09', updated_at = now()
   where tenant_id = v_tenant and fiscal_year = 2027 and status = 'draft';
  get diagnostics v_count = row_count;

  update public.organization_meetings
     set held_at = '2026-12-08 00:00:00+09'
   where tenant_id = v_tenant and title like '27년도 함무시찰회 예산 시찰회%' and held_at = '2026-12-06 00:00:00+09';

  update public.tenants
     set settings = coalesce(settings,'{}'::jsonb) || jsonb_build_object('budget_approvals',
       coalesce(settings->'budget_approvals','{}'::jsonb) || jsonb_build_object('2027', coalesce(settings #> '{budget_approvals,2027}',
         jsonb_build_object('approvedOn','2026-12-08','total', v_total,'source','27년도 함무시찰회 예산 시찰회(신성교회)','recordedAt', now()))))
   where id = v_tenant;

  if v_count > 0 then
    insert into public.organization_audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id, detail)
    values (v_tenant, v_owner, 'budget.approve_year', 'budget', '2027:*',
            jsonb_build_object('fiscalYear', 2027, 'approvedLines', v_count, 'total', v_total, 'meetingDate', '2026-12-08', 'source', 'owner instruction 2026-12-09'));
  end if;
end $$;
