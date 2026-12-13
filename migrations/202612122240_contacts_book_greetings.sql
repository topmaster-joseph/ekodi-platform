-- EKODI-CONTACTS-BOOK-014: 기념일 축복 문자 보냄 이력 + 보내는 사람·고정 문구 설정(본인 전용).
CREATE TABLE IF NOT EXISTS contacts_book_greetings (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, entry_id TEXT NOT NULL, kind TEXT NOT NULL, occurrence TEXT NOT NULL, channel TEXT NOT NULL, message TEXT NOT NULL DEFAULT '', sent_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_contacts_book_greetings_lookup ON contacts_book_greetings(owner_key, occurrence);
CREATE TABLE IF NOT EXISTS contacts_book_prefs (owner_key TEXT PRIMARY KEY, signature TEXT NOT NULL DEFAULT '', footer TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL);
