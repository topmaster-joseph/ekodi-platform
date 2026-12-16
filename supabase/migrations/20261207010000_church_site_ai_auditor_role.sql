-- SITE-AI-AUDITOR-001 (owner instruction 2026-12-07):
-- "교적 재정 등의 권한까지 해당 사이트에 대해서는 권한을 넓히고 민감한 사항 등은 일차적으로 중앙AI와 협업하고
--  필요한 경우 최고관리자 승인을 받도록 해."
-- Adds a read-only church staff role for the site AI's system inspector. Reads are granted in
-- church-pastor-api READ_ROLES; WRITE_ROLES never include it. No staff rows are written here.
alter table church.staff drop constraint if exists staff_role_check;
alter table church.staff
  add constraint staff_role_check
  check (role in ('senior_pastor','pastor','church_treasurer','church_finance','care_staff','staff','viewer','site_ai_auditor'));
