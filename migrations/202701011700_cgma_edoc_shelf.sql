-- 전자문서 목록 정리(2027-01-01 회장 지시): 보관으로 옮기기 · 목록에서 삭제 · 되살리기.
-- 원본·서명·이력은 그대로 두고 목록에서의 자리만 바꾼다. shelf: ''(그대로) · 'kept'(보관) · 'removed'(삭제됨)
ALTER TABLE cgma_edoc_documents ADD COLUMN shelf TEXT NOT NULL DEFAULT '';
ALTER TABLE cgma_edoc_documents ADD COLUMN shelf_prev TEXT NOT NULL DEFAULT '';
ALTER TABLE cgma_edoc_documents ADD COLUMN shelf_at TEXT NOT NULL DEFAULT '';
ALTER TABLE cgma_edoc_documents ADD COLUMN shelf_by TEXT NOT NULL DEFAULT '';
-- 청계면상인회 2026년 문서 1~7번을 모두 보관으로 옮긴다.
UPDATE cgma_edoc_documents SET shelf='kept',shelf_at='2027-01-01T08:00:00.000Z',shelf_by='회장 지시(일괄)'
  WHERE workspace_id='cgma' AND doc_no IN ('CGMA-2026-0001','CGMA-2026-0002','CGMA-2026-0003','CGMA-2026-0004','CGMA-2026-0005','CGMA-2026-0006','CGMA-2026-0007');
