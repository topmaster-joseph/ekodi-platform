-- 학습자 → 교육자 성장 신청·동의·심사 (과제 #12480 4단계). 런타임 ensureEducatorSchema와 같은 정의.
CREATE TABLE IF NOT EXISTS educator_applications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  applicant_email TEXT NOT NULL DEFAULT '',
  track TEXT NOT NULL,
  intro TEXT NOT NULL,
  experience TEXT NOT NULL DEFAULT '',
  portfolio_url TEXT NOT NULL DEFAULT '',
  consent_portfolio INTEGER NOT NULL DEFAULT 0,
  consent_learning INTEGER NOT NULL DEFAULT 0,
  learning_snapshot TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'submitted',
  review_note TEXT NOT NULL DEFAULT '',
  reviewer TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  decided_at TEXT,
  consent_withdrawn_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_educator_applications_user ON educator_applications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_educator_applications_status ON educator_applications(status, created_at DESC);
CREATE TABLE IF NOT EXISTS educator_application_events (
  id TEXT PRIMARY KEY,
  application_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_educator_application_events_app ON educator_application_events(application_id, created_at);
