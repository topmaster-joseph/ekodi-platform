-- EKODI-ACCESS-MATRIX-001: 사이트별 접근권한 표(읽기·수정·삭제·결제)와 변경 기록.
-- 규칙이 없으면 역할 권한 그대로다. 이 마이그레이션은 아무의 권한도 바꾸지 않는다. 롤백: 규칙 행을 지우면 이전 동작.
CREATE TABLE IF NOT EXISTS access_matrix_rules (
  site TEXT NOT NULL,
  item TEXT NOT NULL,
  principal TEXT NOT NULL DEFAULT '*',
  actions TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (site, item, principal)
);
CREATE TABLE IF NOT EXISTS access_matrix_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  site TEXT NOT NULL,
  action TEXT NOT NULL,
  before_json TEXT NOT NULL DEFAULT '[]',
  after_json TEXT NOT NULL DEFAULT '[]',
  actor TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_access_matrix_audit_site ON access_matrix_audit(site, id DESC);
