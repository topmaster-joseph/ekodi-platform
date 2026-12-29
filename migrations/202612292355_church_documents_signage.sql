-- 에코디교회 문서보관: 간판 시안 4종 등록(소유자 요청 2026-12-29). 파일 원본은 joseph@ekodi.kr 구글드라이브 「에코디 문서함/에코디교회」.
-- 되돌리기: cdoc-2026-signage-01~04 의 status 를 'archived' 로 바꾼다.
INSERT OR IGNORE INTO church_documents (id,bundle,bundle_url,title,category,doc_year,gdoc_url,hwpx_url,note,sort_order,created_by,created_at,updated_at) VALUES
('cdoc-2026-signage-01','2026 간판 시안','https://drive.google.com/drive/folders/1KT__--aNGOaINrEEyy_OYXQZDvIXv-ze','간판 시안 설치 모습(A안 + 돌출간판)','기타','2026','https://drive.google.com/file/d/1GIRlDg4tXvFymW2-vb9de6qoq0JWSCUW/view','','상상도 — 배경은 실제 교회 건물이 아님',1,'claude','2026-12-29T14:55:00Z','2026-12-29T14:55:00Z'),
('cdoc-2026-signage-02','2026 간판 시안','https://drive.google.com/drive/folders/1KT__--aNGOaINrEEyy_OYXQZDvIXv-ze','전면간판 A안(숲색 바탕)','기타','2026','https://drive.google.com/file/d/1I95WdDzZ6AHvScYTAVchGMvTDqGVGP8o/view','','비율 5:1 시안. 실측 크기와 로고 원본 파일 확인필요',2,'claude','2026-12-29T14:55:00Z','2026-12-29T14:55:00Z'),
('cdoc-2026-signage-03','2026 간판 시안','https://drive.google.com/drive/folders/1KT__--aNGOaINrEEyy_OYXQZDvIXv-ze','전면간판 B안(흰 바탕)','기타','2026','https://drive.google.com/file/d/1jZaBsNwc2cVxloCi3eU03RTiA9GFleu5/view','','비율 5:1 시안. 실측 크기와 로고 원본 파일 확인필요',3,'claude','2026-12-29T14:55:00Z','2026-12-29T14:55:00Z'),
('cdoc-2026-signage-04','2026 간판 시안','https://drive.google.com/drive/folders/1KT__--aNGOaINrEEyy_OYXQZDvIXv-ze','돌출간판','기타','2026','https://drive.google.com/file/d/1bd_pD4bRvUSOXfLfP-JEB3lQosYOvuXw/view','','비율 1:2 시안. 실측 크기와 로고 원본 파일 확인필요',4,'claude','2026-12-29T14:55:00Z','2026-12-29T14:55:00Z');
INSERT INTO church_report_audit_logs (actor_email,action,resource,detail,created_at)
SELECT 'claude','church.document.create',id,title,'2026-12-29T14:55:00Z' FROM church_documents WHERE id LIKE 'cdoc-2026-signage-0%';
