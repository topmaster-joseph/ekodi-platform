-- EKODI-SOVEREIGN-AI-001 ④ (2026-12-04)
-- Append-only opt-in ledger for a future national "데이터 배당" (data dividend) programme.
-- Dormant until EKODI_DATA_DIVIDEND_ENABLED is on (data-contribution-consent.js). The person is an
-- opaque contract reference; no protected identity table is referenced. No external transfer.
-- Additive only.

CREATE TABLE IF NOT EXISTS ai_data_contribution_consents (
  consent_id TEXT PRIMARY KEY,
  person_ref TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('public_posts','public_reviews','public_media_captions')),
  decision TEXT NOT NULL CHECK (decision IN ('grant','withdraw')),
  policy_version TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_data_contribution_consents_person
  ON ai_data_contribution_consents (person_ref, created_at);
