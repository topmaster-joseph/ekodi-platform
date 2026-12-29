-- DEVOTION-SHORTS-001 · 소유자 지시(2026-12-30): 매일묵상 30초 쇼츠를 에코디교회·에코디선교회 유튜브에 자동 업로드.
-- 2026-12-11 직영 자동게시에 두 사이트를 넣으면서 내부 이용권(0원)을 주지 않아, 0027의 플랜 검사 트리거가
-- 작업 등록을 모두 거절했다(MARKETING_PLAN_*_REQUIRED). 0093에서 매장 네 곳에 준 것과 같은 내부 이용권을 준다.
-- 게시 정책은 쓰지 않는다: 사이트관리에서 「검토 후 게시」로 바꿔 두었다면 그 선택을 그대로 지킨다.
INSERT INTO service_subscriptions(
  subject_type,subject_key,site,plan_id,status,monthly_fee,provider,created_at,updated_at
) VALUES
  ('tenant','ekodi-church','marketing','auto','active',0,'internal',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP),
  ('tenant','ekodimission','marketing','auto','active',0,'internal',CURRENT_TIMESTAMP,CURRENT_TIMESTAMP)
ON CONFLICT(subject_type,subject_key,site) DO UPDATE SET
  plan_id=CASE WHEN service_subscriptions.provider IN ('','internal') THEN 'auto' ELSE service_subscriptions.plan_id END,
  status=CASE WHEN service_subscriptions.provider IN ('','internal') THEN 'active' ELSE service_subscriptions.status END,
  provider=CASE WHEN service_subscriptions.provider='' THEN 'internal' ELSE service_subscriptions.provider END,
  updated_at=CURRENT_TIMESTAMP;
