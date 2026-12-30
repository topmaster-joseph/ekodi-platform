-- DEVOTION-SHORTS-WEEK-001 · 소유자 지시(2026-12-30): 에코디교회·에코디선교회의 12월 29일 이전 게시 대기 쇼츠를 목록에서 삭제.
-- 관리 화면의 「삭제」와 같은 처리다(rejected로 표시, 대기 작업 취소). 이미 게시된 것과 라이브 쇼츠는 건드리지 않는다.
UPDATE marketing_publication_jobs SET status='cancelled',last_error='CONTENT_DELETED',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE status IN ('scheduled','queued','retrying','credentials_required','failed') AND content_id IN (
  SELECT id FROM marketing_content_items WHERE subject_type='tenant' AND subject_key IN ('ekodi-church','ekodimission') AND created_by='ekodi-shorts-factory'
    AND content_json NOT LIKE '%"liveHighlight":true%' AND substr(json_extract(content_json,'$.shortsKey'),-10) GLOB '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND substr(json_extract(content_json,'$.shortsKey'),-10)<='2026-12-29'
    AND id NOT IN (SELECT content_id FROM marketing_publication_jobs WHERE status IN ('published','publishing')));
UPDATE marketing_content_items SET approval_state='rejected',content_json=json_set(content_json,'$.autopostDisabled',json('true'),'$.deletedAt',strftime('%Y-%m-%dT%H:%M:%fZ','now')),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE subject_type='tenant' AND subject_key IN ('ekodi-church','ekodimission') AND created_by='ekodi-shorts-factory' AND approval_state!='rejected'
  AND content_json NOT LIKE '%"liveHighlight":true%' AND substr(json_extract(content_json,'$.shortsKey'),-10) GLOB '20[0-9][0-9]-[0-9][0-9]-[0-9][0-9]' AND substr(json_extract(content_json,'$.shortsKey'),-10)<='2026-12-29'
  AND id NOT IN (SELECT content_id FROM marketing_publication_jobs WHERE status IN ('published','publishing'));
