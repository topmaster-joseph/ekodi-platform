-- INS-OBLIGATION-001 (2026-12-14): 에코디 관리 매장의 법정 의무사항·의무보험 관리.
-- 사업장 단위 의무(재난배상책임보험 등)만 다룬다. 고객 개인 보험계약 원장·증권 원문은 저장하지 않는다.
-- 확인되지 않은 정보는 'unverified' / 'needs_check' 상태로만 둔다.
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS insurance_site_obligations (
  id TEXT PRIMARY KEY,
  site_key TEXT NOT NULL,
  site_name TEXT NOT NULL,
  site_address TEXT NOT NULL DEFAULT '',
  obligation_type TEXT NOT NULL CHECK(obligation_type IN ('disaster_liability','fire','business_liability','product_liability','business_report','hygiene_education','health_certificate','fire_safety','gas_safety','other')),
  legal_class TEXT NOT NULL DEFAULT 'unverified' CHECK(legal_class IN ('mandatory','conditional','optional','unverified')),
  legal_basis TEXT NOT NULL DEFAULT '',
  authority_name TEXT NOT NULL DEFAULT '',
  authority_phone TEXT NOT NULL DEFAULT '',
  facility_ref TEXT NOT NULL DEFAULT '',
  due_date TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'needs_check' CHECK(status IN ('needs_check','checking','existing_found','quote_ready','approval_required','enrolled','evidence_verified','not_applicable')),
  carrier_key TEXT NOT NULL DEFAULT '',
  evidence_ref TEXT NOT NULL DEFAULT '',
  checklist_json TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(site_key,obligation_type)
);
CREATE INDEX IF NOT EXISTS idx_insurance_obligations_due ON insurance_site_obligations(status,due_date);

CREATE TABLE IF NOT EXISTS insurance_obligation_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  obligation_id TEXT NOT NULL,
  action TEXT NOT NULL,
  actor TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(obligation_id) REFERENCES insurance_site_obligations(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_insurance_obligation_events ON insurance_obligation_events(obligation_id,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_insurance_obligation_reminder_once ON insurance_obligation_events(obligation_id,action) WHERE action LIKE 'reminder_d%';

-- 보험사 업무 연결의 실제 상태(연결 정의와 분리). 실제 확인 전에는 auth_required 이상으로 올리지 않는다.
CREATE TABLE IF NOT EXISTS insurance_connector_health (
  connector_id TEXT PRIMARY KEY,
  state TEXT NOT NULL DEFAULT 'available' CHECK(state IN ('available','auth_required','authenticated','session_expired','query_ready','permission_denied','failure')),
  detail TEXT NOT NULL DEFAULT '',
  checked_at TEXT NOT NULL,
  FOREIGN KEY(connector_id) REFERENCES insurance_provider_connectors(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO insurance_connector_health(connector_id,state,detail,checked_at)
SELECT id,'auth_required','Wonder 플래너전용은 설계사 본인 로그인 필요. 공식 API·제휴연동 제공 여부 확인필요. 2026-12-14 기준 실제 조회 성공 기록 없음.',datetime('now')
FROM insurance_provider_connectors WHERE id='cnx_lotte-wonder';

INSERT OR IGNORE INTO insurance_site_obligations
  (id,site_key,site_name,site_address,obligation_type,legal_class,legal_basis,authority_name,authority_phone,facility_ref,due_date,status,carrier_key,checklist_json,note,created_at,updated_at)
VALUES
  ('obl_bbq-cheonggye-disaster','bbq-muan-cheonggye','비비큐 무안청계점','전남 무안군 청계면 승달산길 37-1','disaster_liability','mandatory',
   '재난 및 안전관리 기본법 제76조의5·시행령 제84조의6 (대인 1인당 1억5천만원, 대물 사고당 10억원)',
   '무안군 보건소 보건행정과','061-450-4174','C2605094139','2026-12-17','needs_check','lotte',
   '[{"k":"existing_contract","q":"기존 보험계약·의무보험 가입 여부","s":"unverified"},{"k":"fire_policy_cover","q":"기존 화재보험의 재난배상책임 담보 포함·법정 충족 여부","s":"unverified"},{"k":"carrier_handles","q":"롯데손해보험 해당 상품 취급 여부","s":"unverified"},{"k":"planner_permission","q":"설계사 권한으로 가입설계 가능 여부","s":"unverified"},{"k":"documents","q":"가입에 필요한 정보·서류","s":"unverified"},{"k":"premium","q":"실제 보험료·보장 내용","s":"unverified"},{"k":"design_doc","q":"가입설계서 작성 가능 여부","s":"unverified"},{"k":"registry_sync","q":"가입 후 관할기관 가입정보 반영 절차","s":"unverified"}]',
   '기관 안내(시설 고유번호·기한)는 사용자 제공. 가입 여부·보험료는 보험사 시스템 실조회 전까지 확인필요.',datetime('now'),datetime('now')),
  ('obl_pizzamaru-mnu-disaster','pizzamaru-mokpo-univ','피자마루 목포대점','','disaster_liability','unverified','재난 및 안전관리 기본법 제76조의5 (적용 여부 확인필요: 1층·업종·면적 기준)','','','','','needs_check','','[]','시설번호·기한 미확인. 관할 기관 안내 또는 행정안전부 대상시설 조회로 확인필요.',datetime('now'),datetime('now'));
