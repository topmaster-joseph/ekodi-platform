-- EKODI-SITE-AI-DIRECTIVE-001 — 최고관리자 2명이 특정 사이트AI 에게 내리는 일감.
--
-- 소유자 지시 2026-12-11: "사이트별AI는 ... 최고관리자 2명에게 보고하거나 지시를
-- 받을 수 있어야 되니까."
--
-- site_ai_report(202612112330) 가 '보고' 였고, 이 표가 '지시' 다.
--
-- 왜 이 모양인가
--
--   · 추가 전용이다. 지시를 지우면 왜 그 일을 했는지가 사라진다. 취소는
--     cancelled_at 을 찍는 것이고 행을 지우는 것이 아니다.
--
--   · required_approval 을 반드시 저장한다. 이것이 이 표의 가장 중요한 열이다.
--     지시는 순번을 앞서지만 권한을 넓히지 않는다 — 최고관리자가 '하라' 고 해서
--     사이트AI 가 혼자 할 수 있게 되는 것이 아니다. 누가 승인해야 하는지
--     (autonomous / orchestrator / owner / refused)가 발행 시점에 정해지고,
--     그 판정을 잃으면 뒤에서 owner 급 지시를 자율 실행으로 오해할 수 있다.
--
--   · execution_authorized 열을 두지 않는다. 둘 수 있는 열은 켜질 수 있다.
--     실행 허가는 이 표가 줄 수 없는 것이므로 적을 자리도 만들지 않는다.
--
--   · issuer_role 은 역할로 적는다(super_admin 또는 platform_admin). 사람 이름은
--     issuer_name 에 따로 남긴다 — 누가 내렸는지는 감사에 필요하지만, 권한은
--     이름이 아니라 역할에서 온다.

CREATE TABLE IF NOT EXISTS site_ai_directive (
  id TEXT PRIMARY KEY,
  ai_id TEXT NOT NULL,
  site_id TEXT NOT NULL,
  issuer_role TEXT NOT NULL,
  issuer_name TEXT,
  action TEXT,
  instruction TEXT NOT NULL,
  -- 발행 시점에 확정된 승인 등급. 이 값은 뒤에서 바뀌지 않는다.
  required_approval TEXT NOT NULL,
  authority_reason TEXT,
  covenant_reason TEXT,
  cross_site INTEGER NOT NULL DEFAULT 0,
  material INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  -- 사이트AI 가 집어든 시각. 집어들었다는 것이 실행 허가는 아니다.
  claimed_at TEXT,
  completed_at TEXT,
  completion_note TEXT,
  cancelled_at TEXT,
  cancelled_by TEXT
);

-- 사이트AI 가 '내게 온 일감' 을 꺼낼 때 쓰는 길.
CREATE INDEX IF NOT EXISTS idx_site_ai_directive_open
  ON site_ai_directive(ai_id, completed_at, cancelled_at, created_at);

-- 최고관리자 화면이 '아직 끝나지 않은 지시' 를 훑을 때 쓰는 길.
CREATE INDEX IF NOT EXISTS idx_site_ai_directive_pending
  ON site_ai_directive(completed_at, cancelled_at, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_site_ai_directive_site
  ON site_ai_directive(site_id, created_at DESC);
