-- EKODIPAY-LINK-001 — 에코디페이 결제링크 원장 (2026-12-09 소유자 승인).
-- 관리자가 만든 결제링크(금액은 서버 저장값만 사용)와 고객 결제 시도·완료 기록.
-- 카드번호·결제수단 상세는 저장하지 않는다. 판매자는 에코디비즈(상점 프로필 소유자 EKODIBIZ)만 허용.
CREATE TABLE IF NOT EXISTS ekodipay_links (
  id TEXT PRIMARY KEY,                 -- 공개 링크 토큰 (ekodi.kr/ekodipay/link/<id>)
  site TEXT NOT NULL,                  -- 판매 사이트 구분(장부 분류용)
  profile TEXT NOT NULL DEFAULT 'ekodi',
  goods TEXT NOT NULL DEFAULT 'physical', -- EKODIPAY-LINK-008: 새 DB는 처음부터 상품 유형 열을 가진다(202612121100 참고)
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL CHECK (amount >= 100 AND amount <= 10000000),
  max_uses INTEGER NOT NULL DEFAULT 1 CHECK (max_uses >= 0),  -- 0 = 횟수 제한 없음
  paid_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','closed')),
  expires_at TEXT NOT NULL,
  created_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ekodipay_links_created_idx ON ekodipay_links(created_at);
CREATE TABLE IF NOT EXISTS ekodipay_link_payments (
  id TEXT PRIMARY KEY,                 -- Toss orderId (PL-...)
  link_id TEXT NOT NULL REFERENCES ekodipay_links(id),
  amount INTEGER NOT NULL CHECK (amount > 0),
  order_name TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'payment_pending' CHECK (status IN ('payment_pending','confirming','paid','payment_failed','expired','canceled')),
  payment_key TEXT,
  payment_method TEXT,
  approved_at TEXT,
  receipt_url TEXT,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ekodipay_link_payments_link_idx ON ekodipay_link_payments(link_id, status);
CREATE TABLE IF NOT EXISTS ekodipay_link_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);
