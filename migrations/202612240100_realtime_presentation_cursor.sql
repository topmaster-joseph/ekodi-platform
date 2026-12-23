-- LIVE-GUIDE-CURSOR-001 (2026-12-24): 라이브 방송의 순서지·PPT 진행 위치(진행자 커서).
-- 방송 진행자(방 소유자·사이트 관리자)만 바꾸고, 시청자는 읽기만 한다. 방마다 한 줄, 개인정보 없음.
CREATE TABLE IF NOT EXISTS realtime_presentation_cursors (
  room_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  deck_id TEXT NOT NULL,
  slide_index INTEGER NOT NULL DEFAULT 0 CHECK (slide_index >= 0 AND slide_index < 200),
  revision INTEGER NOT NULL DEFAULT 0,
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);
