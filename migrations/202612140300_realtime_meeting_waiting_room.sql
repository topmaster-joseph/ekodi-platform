-- 영상모임 대기실 + 스피커 끄기 표시 (additive only).
-- A participant who is not yet admitted stays in the waiting room: no roster, chat or media.
ALTER TABLE realtime_meetings ADD COLUMN waiting_room INTEGER NOT NULL DEFAULT 1 CHECK (waiting_room IN (0,1));
ALTER TABLE realtime_meeting_participants ADD COLUMN admitted INTEGER NOT NULL DEFAULT 1 CHECK (admitted IN (0,1));
ALTER TABLE realtime_meeting_participants ADD COLUMN speaker_on INTEGER NOT NULL DEFAULT 1 CHECK (speaker_on IN (0,1));
CREATE INDEX IF NOT EXISTS idx_realtime_meeting_participants_room_admitted
  ON realtime_meeting_participants(room_id, admitted, last_seen_at);
