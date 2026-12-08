-- INVEST-TOSS-RELAY-002: read-only Toss holdings snapshots pushed by the owner's home/church PC.
-- Additive only. No account numbers (only Toss accountSeq), no credentials, no tokens.
CREATE TABLE IF NOT EXISTS investment_toss_snapshots (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL,
  collected_at TEXT NOT NULL,
  status TEXT NOT NULL,
  error_code TEXT,
  accounts INTEGER NOT NULL DEFAULT 0,
  positions INTEGER NOT NULL DEFAULT 0,
  snapshot_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_investment_toss_snapshots_received ON investment_toss_snapshots(received_at DESC);

-- Replay protection for signed pushes (pruned on write).
CREATE TABLE IF NOT EXISTS investment_toss_push_nonces (
  nonce TEXT PRIMARY KEY,
  seen_at TEXT NOT NULL
);
