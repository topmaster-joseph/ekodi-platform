-- 청계면 도시재생 주민협의체(cgmurrc) 주민 의견 접수. 이름·연락처·IP 는 저장하지 않는다.
-- 접수된 의견은 협의체 관리자가 확인한 뒤에만 공개된다.
CREATE TABLE IF NOT EXISTS cgmurrc_opinions (
  id TEXT PRIMARY KEY,
  submission_key TEXT NOT NULL UNIQUE,
  meeting TEXT NOT NULL,
  topic TEXT NOT NULL,
  stance TEXT NOT NULL CHECK (stance IN ('agree','improve','concern','question')),
  relation TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL CHECK (length(body) BETWEEN 5 AND 1000),
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received','published','held')),
  handling TEXT NOT NULL DEFAULT 'pending' CHECK (handling IN ('pending','forwarded','reflected','not_adopted')),
  reply TEXT NOT NULL DEFAULT '',
  replied_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cgmurrc_opinions_status ON cgmurrc_opinions(status,created_at);

-- 도배 방지용. 하루짜리 무작위 값을 섞은 해시만 두고 하루가 지나면 지운다. 의견과 연결하지 않는다.
CREATE TABLE IF NOT EXISTS cgmurrc_opinion_salts (
  day TEXT PRIMARY KEY,
  salt TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cgmurrc_opinion_rate (
  id TEXT PRIMARY KEY,
  client_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_cgmurrc_opinion_rate ON cgmurrc_opinion_rate(client_hash,created_at);

CREATE TABLE IF NOT EXISTS cgmurrc_opinion_audit (
  id TEXT PRIMARY KEY,
  opinion_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  created_at TEXT NOT NULL
);
