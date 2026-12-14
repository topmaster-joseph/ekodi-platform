-- EKODI POLICY (#12258) POLICY-LAW-RELAY-001: 법제처 국가법령정보 Open API 조회 결과.
-- 법제처는 등록된 고정 IP에서 온 호출만 인정하므로, 최고관리자의 집·교회 PC(토스 조회 중계기와 같은 PC)가
-- 조회한 뒤 서명해서 올려 보낸다. 공개 법령 정보(법령명·종류·소관부처·공포일·시행일)만 저장. OC·IP는 저장하지 않음.
-- Additive only.
CREATE TABLE IF NOT EXISTS policy_law_facts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  received_at TEXT NOT NULL,
  collected_at TEXT NOT NULL,
  status TEXT NOT NULL,
  message TEXT,
  laws INTEGER NOT NULL DEFAULT 0,
  facts_json TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_policy_law_facts_received ON policy_law_facts(received_at DESC);
