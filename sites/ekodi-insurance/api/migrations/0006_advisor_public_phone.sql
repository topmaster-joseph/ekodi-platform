-- Verified public call number for the advisor profile ("Call My Agent").
-- Exposed by GET /api/advisor/profile only when the profile is public_enabled
-- and passes the existing verification/advertising-review gate.
ALTER TABLE insurance_advisor_profiles ADD COLUMN public_phone TEXT NOT NULL DEFAULT '';
