-- 2026-12-27 소유자 확인: 에코디교회 채널센터에 에코디비즈 Facebook·Instagram이 의도치 않게 연결됨.
-- 연결과 기록은 지우지 않고 자동게시만 끄며, 아직 나가지 않은 교회 예약 글을 취소한다. 에코디비즈 자체 연결은 건드리지 않는다.
UPDATE marketing_publication_jobs SET status='cancelled',updated_at=CURRENT_TIMESTAMP
WHERE subject_type='tenant' AND subject_key='ekodi-church' AND status NOT IN ('published','cancelled','publishing')
  AND channel_id IN (SELECT id FROM marketing_publish_channels WHERE subject_type='tenant' AND subject_key='ekodi-church'
    AND ((provider='facebook' AND display_name='에코디비즈') OR (provider='instagram' AND display_name='@ekodibiz')));
UPDATE marketing_publish_channels
SET status='paused',config_json=json_set(config_json,'$.autoPublishEnabled',json('false'),'$.autoPublishSource','manual'),updated_at=CURRENT_TIMESTAMP
WHERE subject_type='tenant' AND subject_key='ekodi-church' AND config_json NOT LIKE '%"removedAt"%'
  AND ((provider='facebook' AND display_name='에코디비즈') OR (provider='instagram' AND display_name='@ekodibiz'));
