-- EKODI-VILLAGE-RESIDENT-001: 이름 + 휴대폰 번호 주민 로그인(소유자 결정 2026-12-27). 새 표만 더한다.
-- 번호 원문은 저장하지 않는다(서버 비밀키로 만든 값과 끝 4자리만). 되돌리기: 이전 코드로 돌아가면 표는 쓰이지 않는다.
CREATE TABLE IF NOT EXISTS village_residents (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  phone_hash TEXT NOT NULL,
  phone_last4 TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','active')),
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_login_at TEXT NOT NULL DEFAULT '',
  UNIQUE (village, name_key, phone_hash)
);
CREATE TABLE IF NOT EXISTS village_resident_sessions (
  token_hash TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  resident_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_village_resident_sessions ON village_resident_sessions(resident_id);
CREATE TABLE IF NOT EXISTS village_resident_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  bucket TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_village_resident_attempts ON village_resident_attempts(bucket, created_at);
