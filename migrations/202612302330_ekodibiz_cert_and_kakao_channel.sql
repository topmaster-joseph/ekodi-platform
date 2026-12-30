-- EKODIBIZ-CERT-KAKAO-001 (2026-12-30 소유자 지시)
-- 1) 에코디비즈 문서함: 사업자등록증명원(2026-12-30 발급). 원본은 비공개 드라이브에만 두고 발급번호 등은 이 공개 저장소에 적지 않는다.
INSERT OR IGNORE INTO workspace_documents (id,tenant_slug,doc_type,title,holder,issued_on,note,source_url,status,uploaded_by,created_at,updated_at) VALUES
('wdoc-6f1c2a4e-0b7d-4c55-9a52-202612300001','ekodi-biz','증명서','사업자등록증명원(에코디비즈)','에코디비즈','2026-12-30','정부24 발급 PDF 2쪽(업태·종목 내역 포함) · 온라인 진위확인은 발급일부터 90일','https://drive.google.com/file/d/19HLHepA-WlIjiWDar5ZF9hWzlcNQLDiq/view','active','claude','2026-12-30T13:30:00Z','2026-12-30T13:30:00Z');
INSERT OR IGNORE INTO workspace_document_events (id,tenant_slug,document_id,action,actor,detail,created_at) VALUES
('wdev-6f1c2a4e-0b7d-4c55-9a52-202612300001','ekodi-biz','wdoc-6f1c2a4e-0b7d-4c55-9a52-202612300001','upload','claude','증명서 2026-12-30 (드라이브 원본 링크)','2026-12-30T13:30:00Z');

-- 2) 에코디비즈 채널관리: 카카오톡 채널 https://pf.kakao.com/_RjyxhG (공개 화면 이름 '에코디').
--    관리자 화면의 「주소 등록」과 같은 값. 이미 등록돼 있으면(UNIQUE) 그대로 둔다.
INSERT OR IGNORE INTO external_account_connections (id,workspace_id,workspace_slug,provider,service_key,provider_account_id,login_hint,display_name,connection_mode,status,scopes_json,capabilities_json,authority_ref,credential_ref,metadata_json,created_by_user_id,created_by_email,created_at,updated_at)
SELECT 'xac-ekodibiz-kakao-channel-20261230',CAST(id AS TEXT),slug,'kakao','channel','_RjyxhG','','에코디','official_handoff','pending_authorization','[]','["channel.manage"]','site:root','','{"notes":"https://pf.kakao.com/_RjyxhG"}','claude','claude','2026-12-30T13:30:00Z','2026-12-30T13:30:00Z'
FROM customer_tenants WHERE slug='ekodi-biz';
INSERT OR IGNORE INTO external_account_audit (id,connection_id,workspace_slug,actor_user_id,actor_email,action,detail_json,created_at)
SELECT 'xaa-ekodibiz-kakao-channel-20261230',id,workspace_slug,'claude','claude','connection.register','{"provider":"kakao","serviceKey":"channel","mode":"official_handoff"}','2026-12-30T13:30:00Z'
FROM external_account_connections WHERE id='xac-ekodibiz-kakao-channel-20261230';
