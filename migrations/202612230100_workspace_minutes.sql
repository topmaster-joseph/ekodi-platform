-- 에코디 회의록 공통모듈(EKODI-MINUTES-MODULE-001): 사이트별 사용 설정, 회의록, 수정본, 이력.
-- 중앙 관리는 최고관리자 전용이며 사이트 사용은 기본 꺼짐(enabled=0)이다. 최고관리자가 켠 사이트의 사이트 관리자만 쓴다.
CREATE TABLE IF NOT EXISTS workspace_minutes_sites (
  tenant_slug TEXT PRIMARY KEY,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0,1)),
  meeting_types TEXT NOT NULL DEFAULT '',
  independent_approval INTEGER NOT NULL DEFAULT 0 CHECK (independent_approval IN (0,1)),
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS workspace_minutes (
  id TEXT PRIMARY KEY,
  tenant_slug TEXT NOT NULL,
  title TEXT NOT NULL,
  meeting_type TEXT NOT NULL DEFAULT '',
  meeting_on TEXT NOT NULL DEFAULT '',
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','review','changes_requested','approved')),
  revision INTEGER NOT NULL DEFAULT 1,
  version INTEGER NOT NULL DEFAULT 1,
  body TEXT NOT NULL DEFAULT '{}',
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT NOT NULL DEFAULT '',
  amends_id TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_minutes_tenant ON workspace_minutes(tenant_slug, status, meeting_on DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS workspace_minutes_revisions (
  minutes_id TEXT NOT NULL,
  tenant_slug TEXT NOT NULL,
  revision INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  saved_by TEXT NOT NULL DEFAULT '',
  saved_at TEXT NOT NULL,
  PRIMARY KEY (minutes_id, revision)
);

CREATE TABLE IF NOT EXISTS workspace_minutes_events (
  id TEXT PRIMARY KEY,
  tenant_slug TEXT NOT NULL,
  minutes_id TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_workspace_minutes_events_doc ON workspace_minutes_events(tenant_slug, minutes_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_workspace_minutes_events_action ON workspace_minutes_events(action, created_at);
