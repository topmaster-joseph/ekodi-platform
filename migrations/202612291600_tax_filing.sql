-- TAX-FILING-001 (2026-12-29 소유자 지시): 사이트관리 「세금신고」 자료함. 파일 원본은 비공개 R2, 여기에는 목록·표시·전달 링크만 둔다.
CREATE TABLE IF NOT EXISTS tax_filing_files (
  id TEXT PRIMARY KEY,
  set_key TEXT NOT NULL,
  period TEXT NOT NULL,
  slot TEXT NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  crc32 INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  file_key TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  uploaded_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tax_filing_files_set ON tax_filing_files(set_key, period, status, slot, created_at);
CREATE TABLE IF NOT EXISTS tax_filing_marks (
  set_key TEXT NOT NULL,
  period TEXT NOT NULL,
  slot TEXT NOT NULL,
  mark TEXT NOT NULL CHECK (mark IN ('','na','done')),
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (set_key, period, slot)
);
CREATE TABLE IF NOT EXISTS tax_filing_shares (
  id TEXT PRIMARY KEY,
  set_key TEXT NOT NULL,
  period TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  revoked_at TEXT,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  access_count INTEGER NOT NULL DEFAULT 0,
  last_access_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_tax_filing_shares_set ON tax_filing_shares(set_key, period, created_at);
CREATE TABLE IF NOT EXISTS tax_filing_events (
  id TEXT PRIMARY KEY,
  set_key TEXT NOT NULL,
  period TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tax_filing_events_set ON tax_filing_events(set_key, period, created_at);
