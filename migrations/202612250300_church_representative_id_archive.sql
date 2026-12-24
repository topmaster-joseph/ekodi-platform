-- 에코디교회 문서보관에서 대표자 신분증 1건만 보관해제한다(소유자 결정 2026-12-25).
-- 신분증은 최고관리자 전용 개인 서류 보관함(personal)에 있다. 행·원본 파일은 지우지 않고, 이력서 2건(웹 편집본)은 그대로 둔다.
-- 되돌리기: cdoc-representative-01 의 status 를 'active' 로 바꾼다.
INSERT INTO church_report_audit_logs (actor_email,action,resource,detail,created_at)
SELECT 'claude','church.document.archive',id,'최고관리자 전용 개인 서류 보관함으로 일원화(소유자 결정)','2026-12-24T17:45:00Z' FROM church_documents WHERE id='cdoc-representative-01' AND status='active';
UPDATE church_documents SET status='archived', updated_at='2026-12-24T17:45:00Z' WHERE id='cdoc-representative-01' AND status='active';
