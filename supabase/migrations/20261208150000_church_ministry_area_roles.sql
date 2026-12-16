-- EKODI-CHURCHES-003 (2026-12-08, owner-approved, issue #11544)
-- 교회 사역 분야 역할 3종: 미디어 담당(church_media), 교육 담당(church_education), 선교·봉사 담당(church_mission).
-- 권한은 애플리케이션 계층(tenant-admin-policy, church-pastor-api)에서 행사 자료로만 제한된다.
-- 교적·헌금·상담·심방·출석·소그룹·재정 자료는 이 역할들에 열리지 않는다.
-- 기존 역할(사이트AI 점검자 포함)은 그대로 유지한다.
alter table church.staff drop constraint if exists staff_role_check;
alter table church.staff
  add constraint staff_role_check
  check (role in ('senior_pastor','pastor','church_treasurer','church_finance','care_staff','staff','viewer','site_ai_auditor',
                  'church_media','church_education','church_mission'));
