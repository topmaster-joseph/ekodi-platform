-- INS-SUPPORT-001: optional public agent phone for the customer support center.
-- Exposed by /api/advisor/profile only while the profile passes the existing
-- publication gate (verified identity + advertising review). Empty = hidden.
ALTER TABLE insurance_advisor_profiles ADD COLUMN public_phone TEXT NOT NULL DEFAULT '';
