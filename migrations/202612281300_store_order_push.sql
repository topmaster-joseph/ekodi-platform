-- STORE-TABLE-ORDER-001: 매장 직원 휴대폰의 주문 알림 등록. 새 표만 더하며 기존 자료·권한은 바꾸지 않는다.
-- 주문 내용은 두지 않는다(정본은 Supabase orders). 롤백: 이 표를 읽는 코드가 없으면 쓰이지 않는다.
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
