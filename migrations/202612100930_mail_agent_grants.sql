-- EKODI-MAIL-AGENT-ACCESS-001: 승인 기반 AI 메일 읽기 전용 사용 기록(요청·승인·회수·사용 로그).
-- 런타임(ensureAgentSchema)과 같은 정의. 토큰 원문은 저장하지 않고 SHA-256 해시만 보관한다.
CREATE TABLE IF NOT EXISTS mail_agent_grants (
  id TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL,
  account_email TEXT NOT NULL,
  agent TEXT NOT NULL,
  purpose TEXT NOT NULL,
  sender_domains TEXT NOT NULL,
  days INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  token_hash TEXT NOT NULL UNIQUE,
  requested_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  expires_at TEXT,
  last_used_at TEXT,
  use_count INTEGER NOT NULL DEFAULT 0,
  use_day TEXT,
  use_day_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_mail_agent_grants_account ON mail_agent_grants(account_id, status);
CREATE TABLE IF NOT EXISTS mail_agent_access_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  grant_id TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  at TEXT NOT NULL
);
