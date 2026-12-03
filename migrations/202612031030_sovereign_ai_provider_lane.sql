-- EKODI-SOVEREIGN-AI-001 (2026-12-03)
-- Register the Korean sovereign-AI lane as an opt-in provider, aligned with the national
-- "모두의 AI" policy (launch 2026-12-15). Upstage Solar is the first domestic model with a public
-- official API; the 모두의 AI developer API is not published yet and is kept in code only
-- (sovereign-ai-provider-adapters.js) until an official endpoint is confirmed.
-- Starts disabled, is NOT added to any capability's fallback chain, and needs both a runtime key
-- and EKODI_UPSTAGE_FREE_CREDIT_ONLY_CONFIRMED before it can carry traffic.
-- Additive only: no existing row, route or priority is modified.

INSERT OR IGNORE INTO ai_provider_registry
  (provider_id, display_name, provider_type, enabled, priority, default_model, secret_binding, cost_class, health_status, updated_at, updated_by)
VALUES
  ('upstage-solar', 'Upstage Solar · 국산 AI', 'official-api', 0, 85, 'solar-pro', 'UPSTAGE_API_KEY', 'paid-opt-in', 'unknown', datetime('now'), 'system:sovereign-ai-lane');
