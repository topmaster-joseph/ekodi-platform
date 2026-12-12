-- EKODI-CONTACTS-BOOK-007: 같은 사람의 Google 주소록 동기화가 겹치지 않도록 하는 잠금(2분 만료).
CREATE TABLE IF NOT EXISTS contacts_book_sync_locks (owner_key TEXT PRIMARY KEY, locked_until TEXT NOT NULL, holder TEXT NOT NULL);
