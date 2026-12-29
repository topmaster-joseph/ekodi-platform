-- EKODIPAY-LINK-012 — 결제링크 결제자 정보 받기 (2026-12-29 소유자 요청 「에코디페이 고도화」).
-- 여러 사람이 같은 링크로 내는 회비·참가비에서 「누가 냈는지」를 판매자가 알 수 있게, 링크별로 켜는 선택 항목.
-- ADD COLUMN 없이 새 표만 만든다(다시 실행해도 안전 — Control API `d1 migrations apply`와 QTIN 배포 경로가 모두 실행).
CREATE TABLE IF NOT EXISTS ekodipay_link_options (
  link_id TEXT PRIMARY KEY REFERENCES ekodipay_links(id),
  ask_payer INTEGER NOT NULL DEFAULT 0 CHECK (ask_payer IN (0,1)),  -- 1 = 결제 전에 이름·연락처를 받는다
  created_at TEXT NOT NULL
);
-- 결제자 정보는 판매자 관리 화면에만 보인다. 고객 화면·운영 알림·공개 저장소에는 내보내지 않는다(알림에는 가린 이름만).
CREATE TABLE IF NOT EXISTS ekodipay_link_payers (
  order_id TEXT PRIMARY KEY REFERENCES ekodipay_link_payments(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  memo TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
