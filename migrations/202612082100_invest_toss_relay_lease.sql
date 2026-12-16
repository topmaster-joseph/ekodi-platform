-- INVEST-TOSS-RELAY-003: several home/church PCs, one active at a time.
-- Toss allows exactly one valid token per client (a new token revokes the previous one), so only the
-- lease holder may talk to Toss. Additive only; public IPs are kept for the owner's IP-change alert.
CREATE TABLE IF NOT EXISTS investment_toss_relay_lease (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  holder TEXT,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS investment_toss_relays (
  relay_id TEXT PRIMARY KEY,
  last_seen_at TEXT NOT NULL,
  public_ip TEXT,
  last_code TEXT,
  alerted_ip TEXT,
  alerted_at TEXT
);
