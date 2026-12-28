-- STORE-ORDER-PUSH-001: 테이블 QR 주문을 매장 관리자 휴대폰으로 알리기. 새 표만 더하며 기존 자료·권한은 바꾸지 않는다.
-- 주문 내용은 두지 않는다(정본은 Supabase store_table_orders). 롤백: 이 표를 읽는 코드가 없으면 쓰이지 않는다.
CREATE TABLE IF NOT EXISTS store_order_push_devices (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth_secret TEXT NOT NULL,
  slugs TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_store_order_push_devices_user ON store_order_push_devices(user_id, updated_at);
-- 같은 상태를 두 번 알리지 않기 위한 표시. 주문 열쇠는 해시만 두고 이틀 뒤 지운다.
CREATE TABLE IF NOT EXISTS store_order_push_state (
  key_hash TEXT PRIMARY KEY,
  last TEXT NOT NULL,
  sends INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_store_order_push_state_updated ON store_order_push_state(updated_at);
