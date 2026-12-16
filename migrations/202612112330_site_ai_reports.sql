-- EKODI-SITE-AI-REPORT-001: 사이트별AI 가 최고관리자에게 올리는 보고.
--
-- 2026-12-11 측정으로 드러난 것: 사이트 개선 고리는 돌지만
-- ekodi-site-improvement-scheduler.js 에 최고관리자 언급이 0건이었다. 고리가
-- 돌아도 아무도 보고받지 못했고, 모든 작업이 agentId 'chief' 로만 기록되어
-- 그 사이트의 AI 가 무엇을 했는지 남지 않았다.
--
-- 이 표는 그 보고를 담는다. 추가 전용이다 — 지난 보고를 고치면 무엇을 알고
-- 무엇을 결정했는지의 기록이 흔들린다. 수정·삭제 경로를 두지 않는다.
--
-- 받는 사람은 이름이 아니라 역할(platform_admin)로 적는다. 소유자는 최고관리자가
-- 두 명이라고 말했고 사람은 바뀔 수 있다. 이름을 박으면 한 사람이 빠질 때 보고가
-- 조용히 끊긴다.
CREATE TABLE IF NOT EXISTS site_ai_report (
  id TEXT PRIMARY KEY,
  ai_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  site_name TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  reports_to TEXT NOT NULL DEFAULT 'platform_admin',
  -- 네 자리는 비어도 남긴다. 자리가 없으면 '결정 필요' 가 조용히 사라진다.
  observed TEXT NOT NULL DEFAULT '[]',
  acted TEXT NOT NULL DEFAULT '[]',
  proposed TEXT NOT NULL DEFAULT '[]',
  decision_needed TEXT NOT NULL DEFAULT '[]',
  -- 바닥이 깨진 사이트는 확장 제안을 보류한다. 그 사실을 보고에 남긴다.
  proposals_withheld INTEGER NOT NULL DEFAULT 0,
  covenant_reason TEXT,
  -- 어느 개선 실행에서 나온 보고인지. 증거 없는 보고를 막는다.
  run_day TEXT,
  task_id TEXT,
  created_at TEXT NOT NULL,
  -- 최고관리자가 읽었음을 표시하는 자리. 보고 내용은 건드리지 않는다.
  acknowledged_at TEXT,
  acknowledged_by TEXT
);
CREATE INDEX IF NOT EXISTS idx_site_ai_report_site ON site_ai_report(site_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_ai_report_pending ON site_ai_report(acknowledged_at, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_site_ai_report_run ON site_ai_report(ai_id, run_day, task_id);
