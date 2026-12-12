-- EKODI-CONTACTS-BOOK-015: 여러 Google 계정을 계정별로 따로 동기화(동기화 토큰·이어받기 상태를 계정마다).
CREATE TABLE IF NOT EXISTS contacts_book_links (owner_key TEXT NOT NULL, account_id INTEGER NOT NULL, sync_token TEXT, pull_state TEXT, last_pull_at TEXT, last_error TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, PRIMARY KEY(owner_key, account_id));
