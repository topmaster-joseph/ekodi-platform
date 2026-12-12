-- EKODIPAY-LINK-008 — 결제링크 상품 유형(실물·무형·구독) 기록 (2026-12-12 소유자 요청).
-- 기존 링크는 모두 실물 상점(q_ekodib62hb)으로 만들어졌으므로 기본값은 physical.
ALTER TABLE ekodipay_links ADD COLUMN goods TEXT NOT NULL DEFAULT 'physical';
