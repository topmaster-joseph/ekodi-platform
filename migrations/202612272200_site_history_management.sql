-- SITE-HISTORY-MANAGE-001 (2026-12-27): 선교회 연혁도 「사이트관리 › 연혁관리」에서 고칠 수 있게 저장한다.
-- 이 파일만 바뀌어도 연혁 배포가 실행된다(config/worker-deploy-lanes.json watch_files).
-- 배포 때마다 다시 실행해도 안전하다: 표는 없을 때만 만들고, 처음 등록분은 이미 있으면 건드리지 않는다.
CREATE TABLE IF NOT EXISTS mission_history_entries (
  id TEXT PRIMARY KEY,
  start_date TEXT NOT NULL DEFAULT '',
  end_date TEXT NOT NULL DEFAULT '',
  date_label TEXT NOT NULL DEFAULT '',
  era TEXT NOT NULL DEFAULT '',
  organization TEXT NOT NULL DEFAULT '',
  relation_type TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'milestone',
  title TEXT NOT NULL,
  summary TEXT NOT NULL DEFAULT '',
  body_text TEXT NOT NULL DEFAULT '',
  place TEXT NOT NULL DEFAULT '',
  people_text TEXT NOT NULL DEFAULT '',
  source_title TEXT NOT NULL DEFAULT '',
  source_type TEXT NOT NULL DEFAULT 'document',
  source_ref TEXT NOT NULL DEFAULT '',
  verification_status TEXT NOT NULL DEFAULT 'needs-review',
  verification_note TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL DEFAULT 'private',
  featured INTEGER NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_by TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_mission_history_public_order
  ON mission_history_entries (visibility, sort_order, start_date);

-- 연결할 페이지, 활동 페이지 행사와의 짝(중복 방지), 삭제 표시. 교회와 선교회를 site로 나눈다.
CREATE TABLE IF NOT EXISTS history_entry_meta (
  site TEXT NOT NULL,
  entry_id TEXT NOT NULL,
  link_url TEXT NOT NULL DEFAULT '',
  activity_keys TEXT NOT NULL DEFAULT '',
  deleted_at TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (site, entry_id)
);

INSERT OR IGNORE INTO mission_history_entries
(id,start_date,end_date,date_label,kind,title,summary,organization,verification_status,visibility,sort_order)
VALUES
('mission-261225-christmas-worship','2026-12-25','','','milestone','성탄기념예배','성탄기념예배','에코디선교회','needs-review','public',10),
('mission-261225-christmas-open-table','2026-12-25','','','milestone','성탄 식탁나눔','성탄 식탁나눔','에코디선교회','needs-review','public',20),
('mission-261218-christmas-outreach','2026-12-18','2026-12-24','','milestone','성탄 거리홍보활동','성탄 거리홍보활동','에코디선교회','needs-review','public',30),
('mission-261003-autumn-community-trip','2026-10-03','2026-10-04','','milestone','가을 공동체 여행','가을 공동체 여행','에코디선교회','needs-review','public',40),
('mission-260926-chuseok-open-table','2026-09-26','','','milestone','열린식탁','열린식탁','에코디선교회','needs-review','public',50),
('mission-history-20260821-05','2026-08-21','2026-08-23','','milestone','제주 여름캠프','제주 여름캠프','에코디선교회','needs-review','public',60),
('mission-history-20260901-04','2026-09-01','','2026년','milestone','목포대학교 외국인 유학생 돌봄·선교장학 안내','목포대학교 외국인 유학생 돌봄·선교장학 안내','에코디선교회','needs-review','public',70),
('mission-202511-myanmar-fellowship','2025-11-01','','2025년 11월','milestone','미얀마 이웃과의 교제','미얀마 이웃과의 교제','에코디선교회','needs-review','public',80),
('mission-history-20250621-07','2025-06-21','','','milestone','토요모임(잠언 28장)','토요모임(잠언 28장)','에코디선교회','needs-review','public',90),
('mission-history-20251129-06','2025-11-29','','2025년','milestone','사랑의 연탄봉사','사랑의 연탄봉사','에코디선교회','needs-review','public',100),
('mission-history-20240106-09','2024-01-01','','2024년 1월부터 현재','weekly','토요모임 · 매주 토요일 오전 11시 성경토론과 함께하는 식사(에코디교회)','토요모임 · 매주 토요일 오전 11시 성경토론과 함께하는 식사(에코디교회)','에코디선교회','needs-review','public',110),
('mission-history-20240801-08','2024-08-01','','2024년','milestone','외국인 유학생 선교장학 선발','외국인 유학생 선교장학 선발','에코디선교회','needs-review','public',120),
('mission-history-202311-10','2023-11-01','','2023년 11월','milestone','생일축하 모임','생일축하 모임','에코디선교회','needs-review','public',130),
('mission-history-202310-11','2023-10-01','','2023년 10월','milestone','공동체 가을 여행','공동체 가을 여행','에코디선교회','needs-review','public',140),
('mission-history-20220901-12','2022-09-01','','2022년 9월','milestone','에코디선교회 명칭 채택','에코디선교회 명칭 채택','에코디선교회','needs-review','public',150),
('mission-history-20220731-13','2022-07-31','2022-08-01','','milestone','서울 공동체 여행','서울 공동체 여행','에코디선교회','needs-review','public',160),
('mission-history-20210420-14','2021-04-01','','2021년 4월','milestone','미얀마 유학생 후원 안내','미얀마 유학생 후원 안내','에코디선교회','needs-review','public',170),
('mission-history-2018-15','2018-01-01','','2018년','milestone','한국외국인선교회 무안지부 설립','한국외국인선교회 무안지부 설립','에코디선교회','needs-review','public',180);

INSERT OR IGNORE INTO history_entry_meta (site,entry_id,link_url,activity_keys)
VALUES
('ekodimission','mission-261225-christmas-worship','/mission/christmas/2026#event-guide','261225-christmas-worship'),
('ekodimission','mission-261225-christmas-open-table','/mission/christmas/2026','261225-christmas-open-table 261225-christmas-2026'),
('ekodimission','mission-261218-christmas-outreach','/mission/christmas/2026','261218-christmas-outreach'),
('ekodimission','mission-261003-autumn-community-trip','','261003-autumn-community-trip'),
('ekodimission','mission-260926-chuseok-open-table','','260926-chuseok-open-table'),
('ekodimission','mission-history-20260821-05','','history-20260821-05'),
('ekodimission','mission-history-20260901-04','','history-20260901-04'),
('ekodimission','mission-202511-myanmar-fellowship','',''),
('ekodimission','mission-history-20250621-07','/mission/activities?meeting=2025-06-21#saturday-2025-06-21','history-20250621-07'),
('ekodimission','mission-history-20251129-06','','history-20251129-06'),
('ekodimission','mission-history-20240106-09','/mission/activities#saturday','history-20240106-09'),
('ekodimission','mission-history-20240801-08','','history-20240801-08'),
('ekodimission','mission-history-202311-10','','history-202311-10'),
('ekodimission','mission-history-202310-11','','history-202310-11'),
('ekodimission','mission-history-20220901-12','','history-20220901-12'),
('ekodimission','mission-history-20220731-13','','history-20220731-13'),
('ekodimission','mission-history-20210420-14','','history-20210420-14'),
('ekodimission','mission-history-2018-15','','history-2018-15');

-- 처음 등록 때 쓴 주소는 목록만 열었다. 관리 화면에서 고친 주소는 건드리지 않는다.
UPDATE history_entry_meta SET link_url='/mission/activities?meeting=2025-06-21#saturday-2025-06-21'
WHERE site='ekodimission' AND entry_id='mission-history-20250621-07' AND link_url='/mission/activities#saturday-2025-06-21';
