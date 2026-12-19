-- 사역소식 통합 발행 허브 (ekodi.kr/sosik) — additive only, D1 ekodi-auth.
-- 한 번 기록한 사역소식을 체크해 골라 교회·선교회 후원자, 기도동역자, 외부기관에 보낸다.
-- Church and mission data stay distinguished by org; recipient lists are per group, never mixed.

CREATE TABLE IF NOT EXISTS ministry_news_items (
  id TEXT PRIMARY KEY,
  org TEXT NOT NULL CHECK (org IN ('church','mission','shared')),
  kind TEXT NOT NULL DEFAULT 'news' CHECK (kind IN ('news','activity','history','prayer')),
  event_date TEXT NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  photos_json TEXT NOT NULL DEFAULT '[]',
  visibility TEXT NOT NULL DEFAULT 'partners' CHECK (visibility IN ('public','partners','report','private')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ministry_news_items_public ON ministry_news_items (visibility, status, event_date DESC);

CREATE TABLE IF NOT EXISTS ministry_news_groups (
  id TEXT PRIMARY KEY,
  org TEXT NOT NULL CHECK (org IN ('church','mission','shared')),
  name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email','web_submit','site')),
  description TEXT NOT NULL DEFAULT '',
  submit_url TEXT NOT NULL DEFAULT '',
  contact_email TEXT NOT NULL DEFAULT '',
  public_subscribe INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT OR IGNORE INTO ministry_news_groups (id, org, name, channel, description, submit_url, public_subscribe, sort_order) VALUES
  ('church-supporters', 'church', '교회 후원자', 'email', '에코디교회 후원자에게 보내는 선교편지', '', 1, 10),
  ('mission-supporters', 'mission', '선교회 후원자', 'email', '에코디선교회 후원자에게 보내는 선교편지', '', 1, 20),
  ('prayer-partners', 'shared', '기도동역자', 'email', '교회·선교회 공동 기도편지', '', 1, 30),
  ('kfm', 'shared', '한국외국인선교회', 'web_submit', '사역보고·기도요청 웹 제출 (제출 주소는 관리화면에서 등록)', '', 0, 40),
  ('missionfund', 'mission', '미션펀드', 'web_submit', '미션펀드 에코디선교회 프로젝트(fmd01·fmd02) 소식·기도편지 제출', 'https://missionfund.myeverychurch.com/?c=mfchris', 0, 50),
  ('missionfund-church', 'church', '미션펀드 (교회)', 'web_submit', '미션펀드 에코디교회 프로젝트(ekodilifecare·ekodischolarship) 소식·기도편지 제출', 'https://missionfund.myeverychurch.com/?c=mfchris', 0, 55),
  ('public-site', 'shared', '사이트 공개', 'site', '교회·선교회 사이트와 /sosik 공개 소식', '', 0, 60);

CREATE TABLE IF NOT EXISTS ministry_news_recipients (
  id TEXT PRIMARY KEY,
  group_id TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  consent_at TEXT NOT NULL DEFAULT '',
  consent_source TEXT NOT NULL DEFAULT '',
  consent_by TEXT NOT NULL DEFAULT '',
  unsubscribed_at TEXT NOT NULL DEFAULT '',
  unsub_token TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (group_id, email)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ministry_news_recipients_token ON ministry_news_recipients (unsub_token);

CREATE TABLE IF NOT EXISTS ministry_news_dispatches (
  id TEXT PRIMARY KEY,
  org TEXT NOT NULL CHECK (org IN ('church','mission')),
  kind TEXT NOT NULL DEFAULT 'letter' CHECK (kind IN ('letter','report','prayer')),
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  period_label TEXT NOT NULL DEFAULT '',
  item_ids_json TEXT NOT NULL DEFAULT '[]',
  group_ids_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','APPROVED','PARTIAL','SENT')),
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  approved_at TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  sent_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ministry_news_dispatches_created ON ministry_news_dispatches (created_at DESC);

CREATE TABLE IF NOT EXISTS ministry_news_deliveries (
  id TEXT PRIMARY KEY,
  dispatch_id TEXT NOT NULL,
  group_id TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('SENDING','SENT','FAILED','SUBMITTED')),
  message_id TEXT NOT NULL DEFAULT '',
  error TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  actor TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (dispatch_id, recipient_id)
);

CREATE TABLE IF NOT EXISTS ministry_news_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_user_id TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ministry_news_audit_created ON ministry_news_audit_logs (created_at DESC);

-- 2026-12-09 (owner): 한국외국인선교회 본부 보고는 교회 이름으로도 보낼 수 있게 공동 대상으로 둔다.
UPDATE ministry_news_groups SET org = 'shared' WHERE id = 'kfm' AND org = 'mission';
-- 2026-12-09 (owner): 본부 담당자 이배영 사무총장. 이미 다른 주소를 넣었으면 건드리지 않는다.
UPDATE ministry_news_groups SET contact_email = 'lby3131@naver.com' WHERE id = 'kfm' AND contact_email = '';

-- 2026-12-10 (owner): 웹 초안과 구글문서를 서로 연동해 어느 쪽에서 고쳐도 반영되게 한다.
CREATE TABLE IF NOT EXISTS ministry_news_dispatch_docs (
  dispatch_id TEXT PRIMARY KEY,
  doc_id TEXT NOT NULL,
  doc_url TEXT NOT NULL DEFAULT '',
  remote_modified TEXT NOT NULL DEFAULT '',
  synced_at TEXT NOT NULL DEFAULT ''
);
-- 2026-12-10 (owner): 미션펀드 소식 보내기 주소가 바뀌었다(메일 안내). 교회 프로젝트용 대상을 따로 둔다.
UPDATE ministry_news_groups SET submit_url = 'https://missionfund.myeverychurch.com/?c=mfchris' WHERE id = 'missionfund' AND submit_url = 'https://missionfund-update.onrender.com/?c=mfchris';
INSERT OR IGNORE INTO ministry_news_groups (id, org, name, channel, description, submit_url, public_subscribe, sort_order) VALUES
  ('missionfund-church', 'church', '미션펀드 (교회)', 'web_submit', '미션펀드 에코디교회 프로젝트(ekodilifecare·ekodischolarship) 소식·기도편지 제출', 'https://missionfund.myeverychurch.com/?c=mfchris', 0, 55);

-- 2026-12-12 (owner): 사역소식 → 에코디 소식지 발행센터. 사이트별 AI가 매달 소식지 초안을 쓰고,
-- 최고관리자·사이트 관리자가 검토해 공개 여부를 정한다. 공개(PUBLISHED)된 소식지만 /sosik 에 보인다.
CREATE TABLE IF NOT EXISTS ministry_news_newsletters (
  id TEXT PRIMARY KEY,
  site TEXT NOT NULL,
  period_label TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  photos_json TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PUBLISHED','HELD')),
  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('site_ai','manual')),
  ai_profile TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  created_by TEXT NOT NULL DEFAULT '',
  reviewed_at TEXT NOT NULL DEFAULT '',
  reviewed_by TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_ministry_news_newsletters_site ON ministry_news_newsletters (site, status, published_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_ministry_news_newsletters_ai_issue ON ministry_news_newsletters (site, period_label) WHERE source = 'site_ai';
INSERT OR IGNORE INTO ministry_news_groups (id, org, name, channel, description, submit_url, public_subscribe, sort_order) VALUES
  ('newsletter-all', 'shared', '에코디 소식지 전체', 'email', '모든 사이트에서 공개한 소식지를 메일로 받습니다', '', 1, 1),
  ('newsletter-church', 'shared', '에코디교회 소식지', 'email', '에코디교회 사이트 소식지', '', 1, 2),
  ('newsletter-mission', 'shared', '에코디선교회 소식지', 'email', '에코디선교회 사이트 소식지', '', 1, 3),
  ('newsletter-cgma', 'shared', '청계면상인회 소식지', 'email', '청계면상인회 사이트 소식지', '', 1, 4),
  ('newsletter-platform', 'shared', 'EKODI 플랫폼 소식지', 'email', 'EKODI 플랫폼 새 기능·운영 소식', '', 1, 5);
-- 2026-12-12 (owner): 이용자는 사이트를 골라 '전체'를 받지 않는다 — 각 사이트의 '소식지' 메뉴에서 그 사이트만 받는다.
UPDATE ministry_news_groups SET public_subscribe = 0 WHERE id = 'newsletter-all';

-- SITE-NEWSLETTER-WEEKLY-001 (2026-12-19): 사이트마다 같은 소식지 관리 구조 — 새 사이트 구독 그룹(추가만, 재실행 안전).
INSERT OR IGNORE INTO ministry_news_groups (id, org, name, channel, description, submit_url, public_subscribe, sort_order) VALUES
  ('newsletter-biz', 'shared', '에코디비즈 소식지', 'email', '에코디비즈 사이트 소식지', '', 1, 6),
  ('newsletter-mnubiz', 'shared', '경영동문회 소식지', 'email', '국립목포대학교 경영동문회 사이트 소식지', '', 1, 7),
  ('newsletter-jubilee', 'shared', '희년세상협동조합 소식지', 'email', '희년세상협동조합 사이트 소식지', '', 1, 8),
  ('newsletter-open', 'shared', '열린유통협동조합 소식지', 'email', '열린유통협동조합 사이트 소식지', '', 1, 9),
  ('newsletter-mokpo', 'shared', '목포노회 소식지', 'email', '목포노회 사이트 소식지', '', 1, 10),
  ('newsletter-hammu', 'shared', '함무시찰회 소식지', 'email', '함무시찰회 사이트 소식지', '', 1, 11);
