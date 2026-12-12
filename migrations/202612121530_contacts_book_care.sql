-- EKODI-CONTACTS-BOOK-008: 에코디 주소록 돌봄(목양 노트) — 본인만 보며 Google 로 보내지 않음.
CREATE TABLE IF NOT EXISTS contacts_book_care_targets (entry_id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, added_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS contacts_book_care_notes (id TEXT PRIMARY KEY, entry_id TEXT NOT NULL, owner_key TEXT NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', happened_on TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_contacts_book_care_notes_entry ON contacts_book_care_notes(entry_id, happened_on);
