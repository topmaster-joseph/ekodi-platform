-- EKODIPAY-LINK-006 — 결제링크 관리 설정(정산계좌 표시용, 2026-12-12 소유자 요청).
-- 공개 저장소에 계좌번호를 두지 않기 위해 운영 D1 에만 저장하고, 결제링크 관리자 화면에만 보인다.
CREATE TABLE IF NOT EXISTS ekodipay_link_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
