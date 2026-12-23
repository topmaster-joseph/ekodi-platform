-- EKODI-VILLAGE-SPACE-001: 마을공동체 공통모듈(마을별 격리 운영공간). 새 표만 더하며 기존 자료·권한은 바꾸지 않는다.
-- official_approval 은 마을의 적법한 운영 결정이 확인된 뒤 별도 마이그레이션으로만 켠다(화면·API로 켤 수 없다).
-- 롤백: 이 표를 읽는 코드가 이전 버전으로 돌아가면 표는 쓰이지 않는다.
CREATE TABLE IF NOT EXISTS village_spaces (
  slug TEXT PRIMARY KEY,
  tenant_slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  province TEXT NOT NULL DEFAULT '',
  county TEXT NOT NULL DEFAULT '',
  town TEXT NOT NULL DEFAULT '',
  ri TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','paused')),
  official_approval INTEGER NOT NULL DEFAULT 0 CHECK (official_approval IN (0,1)),
  approval_ref TEXT NOT NULL DEFAULT '',
  representative_email TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  theme TEXT NOT NULL DEFAULT 'green',
  proposals_enabled INTEGER NOT NULL DEFAULT 0 CHECK (proposals_enabled IN (0,1)),
  proposal_retention_days INTEGER NOT NULL DEFAULT 365,
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS village_contents (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  category TEXT NOT NULL,
  state TEXT NOT NULL DEFAULT 'draft' CHECK (state IN ('draft','review','published','archived')),
  version INTEGER NOT NULL DEFAULT 1,
  draft_json TEXT NOT NULL,
  published_json TEXT NOT NULL DEFAULT '',
  published_by TEXT NOT NULL DEFAULT '',
  published_at TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_village_contents ON village_contents(village, state, category, updated_at DESC);
CREATE TABLE IF NOT EXISTS village_proposals (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  author_id TEXT NOT NULL,
  resident INTEGER NOT NULL DEFAULT 0,
  area TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  public_ok INTEGER NOT NULL DEFAULT 0,
  published INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'received' CHECK (state IN ('received','reviewing','answered','done','declined','withdrawn')),
  reply TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_village_proposals ON village_proposals(village, state, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_village_proposals_author ON village_proposals(village, author_id, created_at DESC);
CREATE TABLE IF NOT EXISTS village_finance (
  village TEXT NOT NULL,
  year INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  draft_json TEXT NOT NULL,
  prepared_by TEXT NOT NULL,
  prepared_at TEXT NOT NULL,
  published_json TEXT NOT NULL DEFAULT '',
  approved_by TEXT NOT NULL DEFAULT '',
  approved_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (village, year)
);
CREATE TABLE IF NOT EXISTS village_media (
  id TEXT PRIMARY KEY,
  village TEXT NOT NULL,
  file_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  uploaded_by TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_village_media ON village_media(village, created_at DESC);
CREATE TABLE IF NOT EXISTS village_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  village TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  actor TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_village_events ON village_events(village, id DESC);
CREATE INDEX IF NOT EXISTS idx_village_events_action ON village_events(action, created_at);

-- 백련동마을 시범 운영공간. 권한은 아무에게도 새로 주지 않는다(최고관리자는 기존 권한으로 시범 사이트만 관리).
-- 다른 운영공간의 이름·주소를 가져가지 않는다.
INSERT INTO customer_tenants (slug,name,domain,status,created_at)
SELECT 'village-dorim3','백련동마을','ekodi.kr/village-dorim3','active',CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM customer_tenants WHERE lower(trim(slug))='village-dorim3' OR lower(rtrim(replace(replace(trim(domain),'https://',''),'http://',''),'/'))='ekodi.kr/village-dorim3');
INSERT INTO village_spaces (slug,tenant_slug,name,province,county,town,ri,created_by,created_at,updated_at)
SELECT 'dorim3','village-dorim3','백련동마을','전남광주통합특별시','무안군','청계면','도림3리','migration',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP
WHERE NOT EXISTS (SELECT 1 FROM village_spaces WHERE slug='dorim3')
  AND EXISTS (SELECT 1 FROM customer_tenants WHERE slug='village-dorim3' AND name='백련동마을');
