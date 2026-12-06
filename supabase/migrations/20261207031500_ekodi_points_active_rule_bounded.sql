-- #6739. Owner decision 2026-12-07 03:13 KST (option 1): allow the browser
-- activity-time ("active") rule, accepting the residual risk that a scripted
-- heartbeat can earn at most the bounded daily amount (~1,500 P/month).
-- Replace the blanket denial with hard server ceilings that no admin request
-- can exceed: 5 P per award, 10 awards and 50 P per day, at least 60 s active.
-- The devotion self-report denial stays unchanged.
ALTER TABLE public.ekodi_point_rules
  DROP CONSTRAINT IF EXISTS ekodi_points_no_unverified_active_credit;

ALTER TABLE public.ekodi_point_rules
  ADD CONSTRAINT ekodi_points_active_credit_bounded
  CHECK (rule_id <> 'active' OR enabled = false
         OR (points <= 5 AND daily_cap <= 50 AND daily_events <= 10 AND min_active_seconds >= 60));
