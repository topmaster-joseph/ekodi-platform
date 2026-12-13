-- EKODIPAY-SUBSCRIPTIONS-001 — 에코디페이 구독(자동결제) 테이블 (2026-12-13, 이슈 #12046 4단계).
-- 추가 전용(CREATE ... IF NOT EXISTS). 기존 테이블·데이터는 건드리지 않는다. 다시 실행해도 안전하다.
-- 빌링키는 평문 저장 금지: billing_key_sealed 에 AES-GCM 암호문만 둔다(ekodipay-billing.js sealBillingKey).

-- 요금제: 최고관리자가 등록한다. 가격이 정해진 요금제만 판매(가상의 가격 금지).
CREATE TABLE IF NOT EXISTS ekodipay_plans (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  name TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK (amount >= 100 AND amount <= 10000000),
  interval TEXT NOT NULL DEFAULT 'month' CHECK (interval IN ('month', 'year')),
  trial_days INTEGER NOT NULL DEFAULT 0 CHECK (trial_days >= 0 AND trial_days <= 60),
  active INTEGER NOT NULL DEFAULT 1,
  terms_version TEXT NOT NULL DEFAULT 'v2026-12',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ekodipay_subscriptions (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  plan TEXT NOT NULL,
  interval TEXT NOT NULL DEFAULT 'month',
  amount INTEGER NOT NULL,
  order_name TEXT NOT NULL,
  owner_ref TEXT NOT NULL,
  owner_email TEXT,
  customer_key TEXT NOT NULL UNIQUE,
  billing_key_sealed TEXT,
  card_company TEXT,
  card_number TEXT,
  consent_at TEXT,
  consent_version TEXT,
  trial_conversion_consent_at TEXT,
  status TEXT NOT NULL DEFAULT 'incomplete',
  current_period_start TEXT,
  current_period_end TEXT,
  next_billing_at TEXT,
  next_retry_at TEXT,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  pending_order_id TEXT,
  cancel_at TEXT,
  entitlement_until TEXT,
  last_paid_at TEXT,
  last_order_id TEXT,
  last_notice_for TEXT,
  lease_until INTEGER,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ekodipay_subscriptions_due ON ekodipay_subscriptions(status, next_billing_at);
CREATE INDEX IF NOT EXISTS ekodipay_subscriptions_owner ON ekodipay_subscriptions(owner_ref, created_at);

-- 결제 시도 장부: 주문번호가 기본키라 같은 시도는 한 번만 기록된다(멱등).
CREATE TABLE IF NOT EXISTS ekodipay_billing_attempts (
  order_id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL,
  attempt INTEGER NOT NULL,
  amount INTEGER NOT NULL,
  outcome TEXT NOT NULL,
  code TEXT,
  payment_key TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ekodipay_billing_attempts_sub ON ekodipay_billing_attempts(subscription_id, created_at);

-- 자동갱신 사전 안내·체험 종료 안내 기록. 안내 기록이 3일 이상 지나야 갱신 결제를 한다.
CREATE TABLE IF NOT EXISTS ekodipay_billing_notices (
  subscription_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  for_date TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'in-app',
  created_at TEXT NOT NULL,
  PRIMARY KEY (subscription_id, kind, for_date)
);
