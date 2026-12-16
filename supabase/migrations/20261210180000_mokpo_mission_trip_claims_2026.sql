-- 목포노회 선교부: 서기 출장비 정산 2건(12/10 총회국내선교부 정책협의회, 12/15 총회세계선교부 정책협의회) 등록.
-- Data only and additive. Reuses the tenant-private ledger (organization_finance_reports / _entries, is_private=true);
-- nothing here is projected by organization_public_snapshot. Entries use category 'claim-YYYYMMDD', which never
-- matches a budget line_key, so budget execution totals are unchanged. No card, account or phone numbers are stored.
-- 정산 방식(owner decision 2026-12-10): 노회 선교부 지원금 수령 후 청구인 본인 계좌로 전액 정산.
-- Rollback: delete from organization_finance_reports where period_label like '출장비 정산 · 2026-12-1%'
--           and tenant is mokpo-mission (entries cascade).
insert into public.organization_finance_reports(tenant_id, period_label, period_start, period_end, expense_total, note, publication_state, updated_at)
select t.id, v.label, v.d, v.d, v.total, v.note, 'review', now()
from public.tenants t
cross join (values
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 236680::bigint,
   '정산 대기 · 노회 선교부 지원금 수령 후 청구인(서기 정찬균) 본인 계좌로 전액 정산 · 2인 참석 · 등록비 인원수 확인필요'),
  ('출장비 정산 · 2026-12-15 총회세계선교부 정책협의회', date '2026-12-15', 66300::bigint,
   '작성 중 · 교통비·식비 추가 예정 · 노회 선교부 지원금 수령 후 청구인(서기 정찬균) 본인 계좌로 전액 정산 · KTX 구간·매수 확인필요')
) as v(label, d, total, note)
where t.slug = 'mokpo-mission'
on conflict (tenant_id, period_label) do nothing;

insert into public.organization_finance_entries(tenant_id, report_id, occurred_on, entry_type, category, description, amount, evidence_ref, is_private)
select r.tenant_id, r.id, v.d, 'expense', v.cat, v.descr, v.amt, v.ev, true
from public.organization_finance_reports r
join public.tenants t on t.id = r.tenant_id and t.slug = 'mokpo-mission'
join (values
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '교통(KTX) 목포 07:03 → 용산 09:46 · KTX 406 일반실 1매(서기)', 47300::bigint, '승차권 영수증 · 11/18 사전구매'),
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '교통(KTX) 목포 07:03 → 용산 09:46 · KTX 406 1매(동행자, 경로할인)', 33100::bigint, '종이 승차권 · 11/16 발권'),
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '교통(KTX) 용산 17:44 → 목포 20:14 · KTX-산천 433 일반실 1매', 47400::bigint, '승차권 영수증 · 11/18 사전구매'),
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '교통(KTX) 용산 17:44 → 목포 20:14 · KTX-산천 433 1매(동행자)', 33200::bigint, '승차권 영수증 · 11/18 사전구매'),
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '등록비 · 제111회기 총회국내선교부정책협의회', 40000::bigint, '총회 등록비 영수증 No.4'),
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '식비 · 저녁식사 2인(용산역)', 29000::bigint, '카드 영수증'),
  ('출장비 정산 · 2026-12-10 총회국내선교부 정책협의회', date '2026-12-10', 'claim-20261210', '교통(지하철) 1,670원 × 2회 × 2인', 6680::bigint, '영수증 없음 · 교통카드 이용내역'),
  ('출장비 정산 · 2026-12-15 총회세계선교부 정책협의회', date '2026-12-10', 'claim-20261215', '교통(KTX) 승차권 사전구매(12/10 용산역 발권)', 66300::bigint, '코레일 영수증 No.11063-65375 · 카드 승인 내역')
) as v(label, d, cat, descr, amt, ev) on v.label = r.period_label
where not exists (select 1 from public.organization_finance_entries e
                  where e.report_id = r.id and e.description = v.descr);
