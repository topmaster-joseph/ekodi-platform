-- MALL-SUBSCRIPTION-BILLING-SERVER-001 (2026-12-31): 홈페이지 구독 정기결제(토스 빌링).
-- 빌링키·휴대폰은 암호문(AES-GCM)만, 관리 토큰은 해시만 저장한다. 테스트 키 전용으로 시작.
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  plan_id TEXT NOT NULL,
  contract TEXT NOT NULL CHECK (contract IN ('monthly','annual')),
  amount INTEGER NOT NULL CHECK (amount > 0),
  status TEXT NOT NULL CHECK (status IN ('pending','active','past_due','suspended','canceled')),
  mode TEXT NOT NULL CHECK (mode IN ('test','live')),
  customer_key TEXT NOT NULL UNIQUE,
  billing_key_enc TEXT NOT NULL,
  card_summary TEXT,
  buyer_name TEXT,
  buyer_email TEXT NOT NULL,
  buyer_phone_enc TEXT,
  manage_token_hash TEXT NOT NULL UNIQUE,
  billing_anchor_day INTEGER NOT NULL CHECK (billing_anchor_day BETWEEN 1 AND 31),
  current_period_start TEXT NOT NULL,
  current_period_end TEXT NOT NULL,
  next_charge_at TEXT,
  retry_count INTEGER NOT NULL DEFAULT 0,
  next_retry_at TEXT,
  renewal_notice_sent_for TEXT,
  canceled_at TEXT,
  cancel_reason TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subscriptions_due ON subscriptions(status, next_charge_at);
CREATE INDEX IF NOT EXISTS idx_subscriptions_retry ON subscriptions(status, next_retry_at);

CREATE TABLE IF NOT EXISTS subscription_charges (
  id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL REFERENCES subscriptions(id),
  order_id TEXT NOT NULL UNIQUE,
  attempt INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  period_start TEXT,
  period_end TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','failed')),
  payment_key TEXT,
  error_code TEXT,
  error_message TEXT,
  requested_at TEXT NOT NULL,
  approved_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_subscription_charges_sub ON subscription_charges(subscription_id);

CREATE TABLE IF NOT EXISTS subscription_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subscription_id TEXT,
  kind TEXT NOT NULL,
  detail_json TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subscription_events_sub ON subscription_events(subscription_id, created_at);
