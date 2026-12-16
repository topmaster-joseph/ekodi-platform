-- INVEST-OFFICIAL-DATA-001: official daily closes (금융위원회_주식시세정보, 공공데이터포털).
-- Additive only. Market data, not personal or account data; no credentials stored.
CREATE TABLE IF NOT EXISTS investment_official_daily_quotes (
  symbol TEXT NOT NULL,
  trade_day TEXT NOT NULL,
  name TEXT,
  market TEXT,
  close_price INTEGER NOT NULL,
  prev_close INTEGER,
  open_price INTEGER,
  high_price INTEGER,
  low_price INTEGER,
  volume INTEGER,
  source TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (symbol, trade_day)
);

-- One automatic sync per subject per KST day; INSERT OR IGNORE makes overlapping cron runs idempotent.
CREATE TABLE IF NOT EXISTS investment_official_sync_runs (
  subject_type TEXT NOT NULL,
  subject_key TEXT NOT NULL,
  sync_day TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'started',
  symbols INTEGER NOT NULL DEFAULT 0,
  marked INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (subject_type, subject_key, sync_day)
);
