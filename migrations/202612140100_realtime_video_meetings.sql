-- EKODI 실시간 영상채팅(영상모임) — separate from one-to-many Live broadcasts.
-- A meeting reuses realtime_rooms/sessions/tracks (same SFU, same auth) and adds
-- its own policy row and participant roster with host-controlled permissions.
CREATE TABLE IF NOT EXISTS realtime_meetings (
  room_id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  host_user_id TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  mic_default INTEGER NOT NULL DEFAULT 1 CHECK (mic_default IN (0,1)),
  camera_default INTEGER NOT NULL DEFAULT 1 CHECK (camera_default IN (0,1)),
  screen_share TEXT NOT NULL DEFAULT 'host' CHECK (screen_share IN ('host','all')),
  chat_enabled INTEGER NOT NULL DEFAULT 1 CHECK (chat_enabled IN (0,1)),
  allow_self_unmute INTEGER NOT NULL DEFAULT 1 CHECK (allow_self_unmute IN (0,1)),
  locked INTEGER NOT NULL DEFAULT 0 CHECK (locked IN (0,1)),
  max_participants INTEGER NOT NULL DEFAULT 12,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_realtime_meetings_tenant_open
  ON realtime_meetings(tenant_id, ended_at, created_at);

CREATE TABLE IF NOT EXISTS realtime_meeting_participants (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL,
  tenant_id TEXT NOT NULL,
  actor_key TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'participant' CHECK (role IN ('host','cohost','participant')),
  mic_allowed INTEGER NOT NULL DEFAULT 1 CHECK (mic_allowed IN (0,1)),
  camera_allowed INTEGER NOT NULL DEFAULT 1 CHECK (camera_allowed IN (0,1)),
  screen_allowed INTEGER NOT NULL DEFAULT 0 CHECK (screen_allowed IN (0,1)),
  chat_allowed INTEGER NOT NULL DEFAULT 1 CHECK (chat_allowed IN (0,1)),
  mic_on INTEGER NOT NULL DEFAULT 0 CHECK (mic_on IN (0,1)),
  camera_on INTEGER NOT NULL DEFAULT 0 CHECK (camera_on IN (0,1)),
  screen_on INTEGER NOT NULL DEFAULT 0 CHECK (screen_on IN (0,1)),
  hand_raised INTEGER NOT NULL DEFAULT 0 CHECK (hand_raised IN (0,1)),
  host_muted INTEGER NOT NULL DEFAULT 0 CHECK (host_muted IN (0,1)),
  video_stopped INTEGER NOT NULL DEFAULT 0 CHECK (video_stopped IN (0,1)),
  media_session_id TEXT,
  screen_session_id TEXT,
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_seen_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  left_at TEXT,
  removed_at TEXT,
  removed_by TEXT,
  UNIQUE(room_id, actor_key)
);

CREATE INDEX IF NOT EXISTS idx_realtime_meeting_participants_room_seen
  ON realtime_meeting_participants(room_id, last_seen_at);
