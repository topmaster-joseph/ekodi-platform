-- EKODI-PRINT-PAY-001 — 에코디인쇄 토스 카드결제 원장 (2026-12-09 소유자 지시).
-- 금액은 서버가 단가표로 다시 계산한 값만 저장한다. 카드번호·결제수단 정보는 저장하지 않는다.
CREATE TABLE IF NOT EXISTS print_pay_orders (
  id TEXT PRIMARY KEY,                 -- Toss orderId (PRINT-...)
  owner_id TEXT NOT NULL,              -- Supabase auth user id
  amount INTEGER NOT NULL CHECK (amount > 0),
  order_name TEXT NOT NULL,
  breakdown TEXT NOT NULL DEFAULT '{}',
  price_version TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'payment_pending' CHECK (status IN ('payment_pending','paid','payment_failed','expired','canceled')),
  payment_key TEXT,
  payment_method TEXT,
  approved_at TEXT,
  receipt_url TEXT,
  vendor_ref TEXT,
  shipped_ref TEXT,
  completed_at TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS print_pay_orders_owner_idx ON print_pay_orders(owner_id, created_at);
CREATE TABLE IF NOT EXISTS print_pay_items (
  order_id TEXT NOT NULL REFERENCES print_pay_orders(id),
  request_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  PRIMARY KEY (order_id, request_id)
);
CREATE INDEX IF NOT EXISTS print_pay_items_request_idx ON print_pay_items(request_id);
CREATE TABLE IF NOT EXISTS print_pay_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
