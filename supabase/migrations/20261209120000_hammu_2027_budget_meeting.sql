-- 함무시찰회 2027년도 예산 시찰회 등록 (owner request 2026-12-09, from the meeting handout scans).
-- Source documents: 27년도 함무시찰회 예산 시찰회 순서지, 2026년도 회계보고(2025.12.4~2026.12.7),
-- 2027년도 예산(안)(2026.12.8~2027.12.31), 2027년도 상회비(안). All totals re-checked by script.
--
-- Additive and idempotent: nothing is deleted; re-running never overwrites an operator's later edits.
--  * organization_budget_snapshot also returns settings.dues_allocations[year] (church dues plan, managers only).
--  * 2026 budget lines are recorded as approved (the year already executed); 2027 lines stay draft until approved.
--  * The 2026 settlement report stays in 'review' (not public) until an operator publishes it.
--  * The meeting date is recorded as printed (2026-12-06); the handout's weekday (화) does not match
--    that date, so the date must be confirmed by an operator.
-- Rollback: delete the rows tagged 'hammu-2027-budget-meeting' below and restore the previous
--           organization_budget_snapshot from 20261031210000_organization_budget_lines.sql.

create or replace function public.organization_budget_snapshot(p_slug text, p_year integer)
returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare v_tenant uuid; v_settings jsonb; v_lines jsonb; v_target bigint; v_approvers jsonb;
begin
  select id, coalesce(settings,'{}'::jsonb) into v_tenant, v_settings from public.tenants where slug = lower(trim(p_slug)) and status = 'active';
  if v_tenant is null or not public.organization_can_manage(v_tenant) then
    raise exception 'organization_manage_required' using errcode = '42501';
  end if;
  v_target := nullif(v_settings #>> array['budget_targets', p_year::text], '')::bigint;
  v_approvers := coalesce(v_settings->'budget_approver_user_ids', '[]'::jsonb);
  select coalesce(jsonb_agg(row_to_json(x)::jsonb order by x."sortOrder", x."lineKey"), '[]'::jsonb) into v_lines from (
    select l.id, l.line_key as "lineKey", l.label, l.planned_amount as "plannedAmount", l.sort_order as "sortOrder",
           l.status, l.approved_at as "approvedAt", l.updated_at as "updatedAt",
           coalesce((select sum(f.amount) from public.organization_finance_entries f
                     where f.tenant_id = v_tenant and f.entry_type = 'expense' and f.category = l.line_key
                       and f.occurred_on >= make_date(p_year,1,1) and f.occurred_on < make_date(p_year + 1,1,1)), 0) as "executedAmount"
    from public.organization_budget_lines l where l.tenant_id = v_tenant and l.fiscal_year = p_year
  ) x;
  return jsonb_build_object(
    'slug', lower(trim(p_slug)), 'fiscalYear', p_year, 'targetAmount', v_target, 'lines', v_lines,
    'duesAllocations', coalesce(v_settings #> array['dues_allocations', p_year::text], '[]'::jsonb),
    'canApprove', (jsonb_array_length(v_approvers) = 0 or v_approvers ? auth.uid()::text),
    'history', coalesce((select jsonb_agg(jsonb_build_object('action', a.action, 'at', a.created_at, 'detail', a.detail) order by a.created_at desc)
                          from (select * from public.organization_audit_logs where tenant_id = v_tenant and entity_type = 'budget' order by created_at desc limit 30) a), '[]'::jsonb)
  );
end $$;
revoke all on function public.organization_budget_snapshot(text,integer) from public, anon;
grant execute on function public.organization_budget_snapshot(text,integer) to authenticated;

-- Targets and church dues plan (tenant-private settings; never projected publicly).
update public.tenants set settings = coalesce(settings,'{}'::jsonb)
  || jsonb_build_object('budget_targets', coalesce(settings->'budget_targets','{}'::jsonb) || jsonb_build_object('2026', 51947627, '2027', 54050000))
  || jsonb_build_object('dues_allocations', coalesce(settings->'dues_allocations','{}'::jsonb) || jsonb_build_object('2027', coalesce(settings #> '{dues_allocations,2027}', '[{"no": 1, "church": "대각", "baptized": 10, "prev": 200000, "presbytery": 210000, "assigned": 210000, "diff": 0, "note": ""}, {"no": 2, "church": "대곡", "baptized": 15, "prev": 400000, "presbytery": 315000, "assigned": 350000, "diff": 35000, "note": ""}, {"no": 3, "church": "대중", "baptized": 201, "prev": 5600000, "presbytery": 4824000, "assigned": 6800000, "diff": 1976000, "note": "상승폭 조정"}, {"no": 4, "church": "함평덕산", "baptized": 65, "prev": 1200000, "presbytery": 1390000, "assigned": 1900000, "diff": 510000, "note": ""}, {"no": 5, "church": "도림", "baptized": 13, "prev": 200000, "presbytery": 213000, "assigned": 220000, "diff": 7000, "note": ""}, {"no": 6, "church": "무학", "baptized": 450, "prev": 15500000, "presbytery": 11852000, "assigned": 16700000, "diff": 4848000, "note": ""}, {"no": 7, "church": "성도", "baptized": 20, "prev": 400000, "presbytery": 420000, "assigned": 450000, "diff": 30000, "note": ""}, {"no": 8, "church": "송현", "baptized": 65, "prev": 1350000, "presbytery": 1365000, "assigned": 1900000, "diff": 535000, "note": ""}, {"no": 9, "church": "신성", "baptized": 17, "prev": 350000, "presbytery": 357000, "assigned": 400000, "diff": 43000, "note": ""}, {"no": 10, "church": "왕산벧엘", "baptized": 61, "prev": 1200000, "presbytery": 1281000, "assigned": 1800000, "diff": 519000, "note": ""}, {"no": 11, "church": "의산", "baptized": 30, "prev": 1300000, "presbytery": 630000, "assigned": 1000000, "diff": 370000, "note": "감소폭 조정"}, {"no": 12, "church": "일로구정", "baptized": 29, "prev": 500000, "presbytery": 609000, "assigned": 700000, "diff": 91000, "note": ""}, {"no": 13, "church": "일로복음", "baptized": 15, "prev": 300000, "presbytery": 315000, "assigned": 350000, "diff": 35000, "note": ""}, {"no": 14, "church": "일로중앙", "baptized": 61, "prev": 4500000, "presbytery": 1280000, "assigned": 2500000, "diff": 1220000, "note": "감소폭 조정"}, {"no": 15, "church": "주평안", "baptized": 16, "prev": 300000, "presbytery": 336000, "assigned": 350000, "diff": 14000, "note": ""}, {"no": 16, "church": "증도제일", "baptized": 30, "prev": 500000, "presbytery": 630000, "assigned": 680000, "diff": 50000, "note": ""}, {"no": 17, "church": "지도봉리", "baptized": 106, "prev": 4700000, "presbytery": 2226000, "assigned": 3840000, "diff": 1614000, "note": "감소폭 조정"}, {"no": 18, "church": "창매", "baptized": 40, "prev": 600000, "presbytery": 840000, "assigned": 600000, "diff": -240000, "note": ""}, {"no": 19, "church": "평산", "baptized": 45, "prev": 1250000, "presbytery": 945000, "assigned": 1400000, "diff": 455000, "note": ""}, {"no": 20, "church": "해보제일", "baptized": 60, "prev": 1800000, "presbytery": 1260000, "assigned": 1800000, "diff": 540000, "note": ""}, {"no": 21, "church": "해제신정", "baptized": 21, "prev": 450000, "presbytery": 441000, "assigned": 500000, "diff": 59000, "note": ""}, {"no": 22, "church": "현북", "baptized": 25, "prev": 1500000, "presbytery": 525000, "assigned": 1000000, "diff": 475000, "note": "감소폭 조정"}, {"no": 23, "church": "희망", "baptized": 43, "prev": 1300000, "presbytery": 903000, "assigned": 1350000, "diff": 447000, "note": ""}, {"no": 24, "church": "에코디", "baptized": 5, "prev": 200000, "presbytery": 205000, "assigned": 200000, "diff": -5000, "note": ""}]'::jsonb)))
where slug = 'hammu';

-- 2026 budget (already executed year; recorded as approved).
with t as (select id from public.tenants where slug = 'hammu'), lines(line_key, label, planned_amount, sort_order) as (values
  ('presbytery_dues', '노회상회비', 29627000, 10),
  ('assembly_offering', '총회헌금', 1495000, 20),
  ('children', '아동부 지원', 500000, 30),
  ('ministers', '교역자회 지원', 1000000, 40),
  ('elders', '장로회 지원', 2500000, 50),
  ('men', '남선교회 지원', 500000, 60),
  ('women', '여전도회 지원', 300000, 70),
  ('pastors_wives', '교역자부인회 지원', 300000, 80),
  ('christian_council', '기독교연합회 지원', 1300000, 90),
  ('condolence', '경조비', 2000000, 100),
  ('fellowship', '친교비', 1000000, 110),
  ('meetings_mail', '회의비·문서발송', 1500000, 120),
  ('office', '사무비(임원 사무비)', 1000000, 130),
  ('small_church_aid', '미자립 보조', 4800000, 140),
  ('training', '시찰연수비', 1000000, 150),
  ('reserve', '예비비', 3125627, 170))
insert into public.organization_budget_lines(tenant_id, fiscal_year, line_key, label, planned_amount, sort_order, status, approved_at)
select t.id, 2026, l.line_key, l.label, l.planned_amount, l.sort_order, 'approved', now() from t cross join lines l
on conflict (tenant_id, fiscal_year, line_key) do nothing;

-- 2027 budget proposal (draft until approved by the inspection body).
with t as (select id from public.tenants where slug = 'hammu'), lines(line_key, label, planned_amount, sort_order) as (values
  ('presbytery_dues', '노회상회비(세례교인 조정 반영)', 31829000, 10),
  ('assembly_offering', '총회헌금', 1543000, 20),
  ('children', '아동부 지원', 500000, 30),
  ('ministers', '교역자회 지원', 1000000, 40),
  ('elders', '장로회 지원', 1000000, 50),
  ('men', '남선교회 지원', 500000, 60),
  ('women', '여전도회 지원', 300000, 70),
  ('pastors_wives', '교역자부인회 지원', 300000, 80),
  ('christian_council', '기독교연합회 지원(무기연 100만·함기연 30만)', 1300000, 90),
  ('condolence', '경조비', 2000000, 100),
  ('fellowship', '친교비(체육행사 등)', 1000000, 110),
  ('meetings_mail', '회의비·문서발송', 1500000, 120),
  ('office', '사무비', 1000000, 130),
  ('small_church_aid', '미자립 보조(성도 3구좌·대곡 1구좌)', 4800000, 140),
  ('training', '시찰연수비(전년도 미집행 반영)', 2000000, 150),
  ('transfer_fee', '송금수수료', 10000, 160),
  ('reserve', '예비비', 3468000, 170))
insert into public.organization_budget_lines(tenant_id, fiscal_year, line_key, label, planned_amount, sort_order, status)
select t.id, 2027, l.line_key, l.label, l.planned_amount, l.sort_order, 'draft' from t cross join lines l
on conflict (tenant_id, fiscal_year, line_key) do nothing;

-- 2026 settlement report (review until published by an operator).
with t as (select id from public.tenants where slug = 'hammu')
insert into public.organization_finance_reports(tenant_id, period_label, period_start, period_end, opening_balance, income_total, expense_total, closing_balance, note, publication_state)
select t.id, '2026년도 결산(2025.12.4~2026.12.7)', '2025-12-04', '2026-12-07', 6347627, 46702559, 46016160, 7034026,
  '수입 46,702,559원(상회비 45,600,000 · 기타 1,102,559) / 지출 46,016,160원(상회비 31,122,000 · 운영비 14,894,160) / 잔액 7,034,026원 — 농협 통장 잔액(2026-11-16)과 일치. 2027년 예산 시찰회 보고 자료.', 'review'
from t on conflict (tenant_id, period_label) do nothing;

-- Category totals of the settlement (private ledger summary lines; category = budget line key).
with t as (select id from public.tenants where slug = 'hammu'), r as (select f.id, f.tenant_id from public.organization_finance_reports f join t on f.tenant_id = t.id where f.period_label = '2026년도 결산(2025.12.4~2026.12.7)'),
rows(entry_type, category, description, amount) as (values
  ('income', 'dues', '결산 합계: 상회비(24개 교회)', 45600000),
  ('income', 'other_income', '결산 합계: 기타 수입(상금 20만, 강현구 50만, 선관 40만 등)', 1102559),
  ('expense', 'presbytery_dues', '결산 합계: 노회상회비(2백만 지원 포함)', 29627000),
  ('expense', 'assembly_offering', '결산 합계: 총회헌금', 1495000),
  ('expense', 'children', '결산 합계: 아동부 지원', 500000),
  ('expense', 'ministers', '결산 합계: 교역자회 지원', 1000000),
  ('expense', 'elders', '결산 합계: 장로회 지원(소급 지원)', 2500000),
  ('expense', 'men', '결산 합계: 남선교회 지원', 500000),
  ('expense', 'women', '결산 합계: 여전도회 지원', 300000),
  ('expense', 'pastors_wives', '결산 합계: 교역자부인회 지원', 300000),
  ('expense', 'christian_council', '결산 합계: 기독교연합회 지원(무기연 1백, 함기연 0)', 1000000),
  ('expense', 'condolence', '결산 합계: 경조비(경조·문병 9건, 임직 2건)', 1113200),
  ('expense', 'fellowship', '결산 합계: 친교비(무기연, 신안시찰)', 466220),
  ('expense', 'meetings_mail', '결산 합계: 회의비·문서발송', 1411740),
  ('expense', 'office', '결산 합계: 사무비(임원 사무비)', 1000000),
  ('expense', 'small_church_aid', '결산 합계: 미자립 보조(성도 3구좌, 대곡 1구좌)', 4800000),
  ('expense', 'transfer_fee', '결산 합계: 이체수수료', 3000))
insert into public.organization_finance_entries(tenant_id, report_id, occurred_on, entry_type, category, description, amount, evidence_ref, is_private)
select r.tenant_id, r.id, '2026-12-07', x.entry_type, x.category, x.description, x.amount, 'hammu-2027-budget-meeting: 2026년도 함무시찰회 회계보고', true
from r cross join rows x
where not exists (select 1 from public.organization_finance_entries e where e.report_id = r.id and e.category = x.category and e.description = x.description);

-- The meeting itself.
with t as (select id from public.tenants where slug = 'hammu')
insert into public.organization_meetings(tenant_id, held_at, title, venue, attendance_public, status)
select t.id, '2026-12-06 00:00:00+09', '27년도 함무시찰회 예산 시찰회(경건회: 강대익 목사 「하나님께 맡기자」 마 6:31-33 / 회무: 26년 결산보고·27년 예산(안)·시찰회비 배정(안))', '신성교회', false, 'closed'
from t where not exists (select 1 from public.organization_meetings m where m.tenant_id = t.id and m.title like '27년도 함무시찰회 예산 시찰회%');

insert into public.organization_audit_logs(tenant_id, actor_user_id, action, entity_type, entity_id, detail)
select id, null, 'seed.hammu_2027_budget_meeting', 'budget', '2027:*', jsonb_build_object('source','hammu-2027-budget-meeting','requestedAt','2026-12-09')
from public.tenants where slug = 'hammu'
and not exists (select 1 from public.organization_audit_logs a join public.tenants tt on tt.id = a.tenant_id where tt.slug = 'hammu' and a.action = 'seed.hammu_2027_budget_meeting');
