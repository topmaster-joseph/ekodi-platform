-- EKODI-PHOTO-001: 에코디사진 공유용 사본 목록·앨범·비밀 링크·구글 포토 고르기 진행상태.
-- 런타임(ensurePhotosSchema)과 같은 정의. 사진 파일은 여기 두지 않는다(공유드라이브 정본, R2 미리보기).
CREATE TABLE IF NOT EXISTS photo_items (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, source TEXT NOT NULL, source_ref TEXT NOT NULL, title TEXT NOT NULL DEFAULT '', taken_at TEXT, file_id TEXT, file_size INTEGER NOT NULL DEFAULT 0, state TEXT NOT NULL DEFAULT 'uploading', created_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS idx_photo_items_source ON photo_items(owner_key, source, source_ref);
CREATE INDEX IF NOT EXISTS idx_photo_items_owner ON photo_items(owner_key, state, created_at);
CREATE TABLE IF NOT EXISTS photo_albums (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, title TEXT NOT NULL, share_token TEXT, consent_at TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS idx_photo_albums_token ON photo_albums(share_token) WHERE share_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_photo_albums_owner ON photo_albums(owner_key, updated_at);
CREATE TABLE IF NOT EXISTS photo_album_items (album_id TEXT NOT NULL, photo_id TEXT NOT NULL, added_at TEXT NOT NULL, PRIMARY KEY(album_id, photo_id));
CREATE INDEX IF NOT EXISTS idx_photo_album_items_photo ON photo_album_items(photo_id);
CREATE TABLE IF NOT EXISTS photo_picker_sessions (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, account_id INTEGER NOT NULL, page_token TEXT, expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
