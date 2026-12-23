-- 청계목대후문자율상권조합 소통 채널(MOKDAEHUMUN-CHANNEL-001). 새 표만 더하며 기존 자료·권한은 바꾸지 않는다.
-- 조합원 자격의 정본은 기존 권한 원장(customer_access_grants, role=member)이다. 이 표의 신청 행은 이름·상호·구분만 둔다.
-- 롤백: 이 표를 읽는 코드가 이전 버전으로 돌아가면 표는 쓰이지 않는다.
CREATE TABLE IF NOT EXISTS mokdaehumun_people (
  user_id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  shop TEXT NOT NULL DEFAULT '',
  relation TEXT NOT NULL CHECK (relation IN ('member','stakeholder')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  consent_at TEXT NOT NULL,
  decided_by TEXT NOT NULL DEFAULT '',
  decided_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mokdaehumun_people ON mokdaehumun_people(status, created_at);
CREATE TABLE IF NOT EXISTS mokdaehumun_posts (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('notice','project','minutes','event')),
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  draft_json TEXT NOT NULL,
  published_json TEXT NOT NULL DEFAULT '',
  published_count INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL DEFAULT '',
  first_published_at TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mokdaehumun_posts ON mokdaehumun_posts(state, first_published_at);
-- 확정·정정할 때마다 그 시점 본문을 남긴다(기록 보존).
CREATE TABLE IF NOT EXISTS mokdaehumun_post_versions (
  post_id TEXT NOT NULL,
  number INTEGER NOT NULL,
  published_json TEXT NOT NULL,
  published_by TEXT NOT NULL,
  published_at TEXT NOT NULL,
  PRIMARY KEY (post_id, number)
);
CREATE TABLE IF NOT EXISTS mokdaehumun_opinions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  author_name TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  share_ok INTEGER NOT NULL DEFAULT 0 CHECK (share_ok IN (0,1)),
  shared INTEGER NOT NULL DEFAULT 0 CHECK (shared IN (0,1)),
  state TEXT NOT NULL DEFAULT 'received' CHECK (state IN ('received','answered','withdrawn')),
  reply TEXT NOT NULL DEFAULT '',
  replied_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mokdaehumun_opinions ON mokdaehumun_opinions(state, created_at);
CREATE INDEX IF NOT EXISTS idx_mokdaehumun_opinions_user ON mokdaehumun_opinions(user_id, created_at);
CREATE TABLE IF NOT EXISTS mokdaehumun_rsvp (
  post_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  answer TEXT NOT NULL CHECK (answer IN ('yes','no','maybe')),
  updated_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
);
CREATE TABLE IF NOT EXISTS mokdaehumun_push_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_mokdaehumun_push_user ON mokdaehumun_push_devices(user_id);
CREATE TABLE IF NOT EXISTS mokdaehumun_audit (
  id TEXT PRIMARY KEY,
  target TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  created_at TEXT NOT NULL
);
