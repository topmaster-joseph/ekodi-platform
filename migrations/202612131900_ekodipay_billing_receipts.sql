-- EKODIPAY-RECEIPTS-001 — 구독 결제 전자영수증 주소 (2026-12-13, 이슈 #12046 8단계).
-- 추가 전용(CREATE ... IF NOT EXISTS). 기존 테이블에 열을 더하지 않고 별도 테이블로 둔다(재실행 시 중복 열 오류 방지).
CREATE TABLE IF NOT EXISTS ekodipay_billing_receipts (
  order_id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL,
  receipt_url TEXT NOT NULL,
  method TEXT,
  approved_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ekodipay_billing_receipts_sub ON ekodipay_billing_receipts(subscription_id, created_at);
