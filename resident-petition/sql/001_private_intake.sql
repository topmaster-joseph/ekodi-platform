-- Dedicated private D1 schema. NEVER apply to shared ekodi-auth, finance, or Control DB.
-- No resident data or real workspace identifiers are seeded.
CREATE TABLE IF NOT EXISTS resident_petition_records (
 workspace_id TEXT NOT NULL,
 petition_id TEXT NOT NULL,
 submission_id TEXT NOT NULL,
 receipt_id TEXT NOT NULL UNIQUE,
 status TEXT NOT NULL CHECK(status IN ('received_pending_review','approved','rejected','withdrawn')),
 payload_cipher TEXT,
 payload_iv TEXT,
 received_at TEXT NOT NULL,
 expires_at TEXT NOT NULL,
 withdrawn_at TEXT,
 owner_person_id TEXT,
 last_event_id TEXT,
 PRIMARY KEY(workspace_id,petition_id,submission_id),
 CHECK((status='withdrawn' AND payload_cipher IS NULL AND payload_iv IS NULL) OR
       (status<>'withdrawn' AND payload_cipher IS NOT NULL AND payload_iv IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS resident_petition_scope_received ON resident_petition_records(workspace_id,petition_id,received_at);
CREATE INDEX IF NOT EXISTS resident_petition_owner ON resident_petition_records(workspace_id,petition_id,owner_person_id);
CREATE INDEX IF NOT EXISTS resident_petition_expiry ON resident_petition_records(expires_at);
CREATE TABLE IF NOT EXISTS resident_petition_audit (
 event_id TEXT PRIMARY KEY,
 workspace_id TEXT NOT NULL,
 petition_id TEXT NOT NULL,
 receipt_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 action TEXT NOT NULL,
 at TEXT NOT NULL
);

-- Bounded, pseudonymous counters; raw IP addresses and access tokens are never stored.
CREATE TABLE IF NOT EXISTS resident_petition_rate (
 workspace_id TEXT NOT NULL,
 petition_id TEXT NOT NULL,
 bucket_key TEXT NOT NULL,
 bucket_until TEXT NOT NULL,
 hits INTEGER NOT NULL,
 PRIMARY KEY(workspace_id,petition_id,bucket_key)
);
CREATE INDEX IF NOT EXISTS resident_petition_rate_expiry ON resident_petition_rate(bucket_until);
CREATE TABLE IF NOT EXISTS resident_petition_access_audit (
 event_id TEXT PRIMARY KEY,
 workspace_id TEXT NOT NULL,
 petition_id TEXT NOT NULL,
 actor_id TEXT NOT NULL,
 action TEXT NOT NULL,
 record_count INTEGER NOT NULL,
 at TEXT NOT NULL
);
