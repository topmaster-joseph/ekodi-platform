-- EKODIPAY-LINK-008 — 결제링크 상품 유형(실물·무형·구독) 기록 (2026-12-12 소유자 요청).
-- 열(goods TEXT NOT NULL DEFAULT 'physical')은 운영 DB에 QTIN 배포 경로(deploy-qtin-order.yml)가 먼저 직접 추가했고,
-- 새 DB는 202612091800_ekodipay_links.sql 의 CREATE TABLE 에 들어 있다. ADD COLUMN 은 다시 실행할 수 없어
-- (Control API `d1 migrations apply` 가 'duplicate column name: goods' 로 운영 배포를 막음, 2026-12-12)
-- 이 파일은 기록용 빈 단계로 둔다.
SELECT 1;
