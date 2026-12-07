-- 청계면 국민의숲(가칭) 후보지 필지 관리 — 추가 전용(additive) 마이그레이션
-- 기존 0107 프로젝트·이력·감사 테이블은 변경하지 않는다.
-- 필지 기본값은 코드(local-region-forest-parcels.js SEED_PARCELS)에 있고,
-- 이 테이블에는 관리자가 검증·수정한 값만 저장한다(행이 없으면 SEED 값이 공개된다).

CREATE TABLE IF NOT EXISTS local_region_forest_parcels (
  region_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  parcel_id TEXT NOT NULL,
  lot TEXT NOT NULL,
  data_json TEXT NOT NULL DEFAULT '{}',
  visibility TEXT NOT NULL DEFAULT 'public',
  updated_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (region_id, project_id, parcel_id)
);

CREATE TABLE IF NOT EXISTS local_region_forest_settings (
  region_id TEXT NOT NULL,
  project_id TEXT NOT NULL,
  setting_key TEXT NOT NULL,
  value_json TEXT NOT NULL DEFAULT '{}',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (region_id, project_id, setting_key)
);
