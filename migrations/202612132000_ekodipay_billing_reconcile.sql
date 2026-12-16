-- EKODIPAY-RECONCILE-001 — 구독 결제 토스 거래내역 대조 기록 (2026-12-13, 이슈 #12046 9단계).
-- 추가 전용. 결제 완료로 기록한 주문을 토스 주문 조회(GET /v1/payments/orders/{orderId})와 맞춰 본 결과.
CREATE TABLE IF NOT EXISTS ekodipay_billing_reconcile (
  order_id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL,
  result TEXT NOT NULL,
  toss_status TEXT,
  toss_amount INTEGER,
  checked_at TEXT NOT NULL
);
