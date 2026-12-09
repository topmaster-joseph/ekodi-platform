-- 사이트(테넌트)별 구독 등급. 결제 연결 전 1단계: 최고관리자가 등급을 기록하고 기능이 이 등급으로 열리고 닫힙니다.
-- 행이 없으면 site-subscription-plans.js의 기본값(에코디 직영 사이트 = premium, 그 밖 = free)을 씁니다.
-- 결제 연결 후에는 source='billing' 행이 같은 표에 기록됩니다. 물리 삭제 없이 변경 이력은 events 표에 남깁니다.
CREATE TABLE IF NOT EXISTS site_subscription_plans (
  workspace_id TEXT PRIMARY KEY,
  plan TEXT NOT NULL CHECK (plan IN ('free','premium')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual','billing')),
  note TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS site_subscription_plan_events (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL,
  from_plan TEXT NOT NULL,
  to_plan TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_site_subscription_plan_events_ws ON site_subscription_plan_events(workspace_id, created_at);
