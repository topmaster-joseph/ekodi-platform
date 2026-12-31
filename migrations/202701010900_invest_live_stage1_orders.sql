-- INVEST-LIVE-STAGE1-001 (owner approval 2027-01-01): owner-approved small live orders via Toss.
-- Caps (code-enforced): total 1,000,000 KRW, per order 100,000 KRW, daily buys 300,000 KRW,
-- KR stocks/ETF, LIMIT only, regular session only. Additive only. No credentials, no account numbers.
CREATE TABLE IF NOT EXISTS investment_live_orders (
  id TEXT PRIMARY KEY,
  subject_type TEXT NOT NULL,
  subject_key TEXT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('BUY','SELL')),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  limit_price INTEGER NOT NULL CHECK (limit_price > 0),
  amount INTEGER NOT NULL CHECK (amount > 0 AND amount <= 100000),
  status TEXT NOT NULL,
  client_order_id TEXT NOT NULL UNIQUE,
  toss_order_id TEXT,
  error_code TEXT,
  filled_quantity INTEGER NOT NULL DEFAULT 0,
  filled_amount INTEGER NOT NULL DEFAULT 0,
  avg_fill_price INTEGER,
  cancel_requested INTEGER NOT NULL DEFAULT 0,
  kst_day TEXT NOT NULL,
  created_at TEXT NOT NULL,
  approved_at TEXT,
  expires_at TEXT NOT NULL,
  dispatched_at TEXT,
  dispatched_to TEXT,
  submitted_at TEXT,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_investment_live_orders_status ON investment_live_orders(status, created_at);
CREATE INDEX IF NOT EXISTS idx_investment_live_orders_day ON investment_live_orders(kst_day, side);

-- Owner kill switch for stage 1 (single row).
CREATE TABLE IF NOT EXISTS investment_live_controls (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  halted INTEGER NOT NULL DEFAULT 0,
  halted_at TEXT,
  updated_at TEXT NOT NULL
);
