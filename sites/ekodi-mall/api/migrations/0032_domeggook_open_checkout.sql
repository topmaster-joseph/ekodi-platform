-- EKODI-MALL-DOMEGGOOK-OPEN-ALL-001 (2026-12-13 대표 지시: "에코디몰에 있는 도매쿡 실물에 대해 판매가능하게 전환해줘")
-- 원인: 자동소싱 위탁상품은 판매자 상점(사업자) 연결 없이 '개인'으로 만들어져, 토스 MID(에코디비즈) 판매주체 검사
--       (merchant-of-record-not-authorized)에 막혀 결제 버튼이 '구매 준비 중'으로 남았다.
-- 1) 같은 판매자가 가진 '검증된' 상점(에코디비즈)에 도매꾹 상품을 연결하고 사업자 상품으로 맞춘다.
-- 2) 판매 가능한 상품만 결제를 연다: 공개·직접판매·재고>0·가격>0·원가/배송비 확인·역마진 아님·이미지 있음.
--    supply_release='manual' = 자동발주 OFF 중에도 결제 유지, 주문마다 '발주 필요' 즉시 알림 → 대표가 도매꾹에서 직접 발주.
-- 3) 결과 건수를 운영 알림으로 남긴다(즉시 알림).
UPDATE products
SET store_id = (SELECT s.id FROM stores s WHERE s.seller_id = products.seller_id AND s.verification_status = 'verified' ORDER BY s.id LIMIT 1),
    seller_type = 'business',
    updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE supply_provider = 'domeggook' AND store_id IS NULL
  AND EXISTS (SELECT 1 FROM stores s WHERE s.seller_id = products.seller_id AND s.verification_status = 'verified');

UPDATE products
SET checkout_ready = 1, supply_release = 'manual', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE supply_provider = 'domeggook' AND status = 'published' AND sale_type = 'direct'
  AND store_id IS NOT NULL AND seller_type = 'business'
  AND COALESCE(stock_quantity, 0) > 0 AND COALESCE(price, 0) > 0
  AND COALESCE(supply_cost, 0) > 0 AND supply_shipping IS NOT NULL
  AND price >= supply_cost + supply_shipping
  AND COALESCE(images_json, '') NOT IN ('', '[]', 'null');

INSERT INTO mall_ops_alerts (severity, kind, order_id, product_id, message, status, occurrences, created_at, updated_at)
SELECT 'warn', 'supply.open_all_done', NULL, NULL,
  '도매꾹 위탁상품 판매 전환: 결제 가능 ' || (SELECT COUNT(*) FROM products WHERE supply_provider = 'domeggook' AND status = 'published' AND checkout_ready = 1)
    || '개 / 도매꾹 상품 전체 ' || (SELECT COUNT(*) FROM products WHERE supply_provider = 'domeggook')
    || '개. 주문이 오면 「발주 필요」 알림을 받고 도매꾹에서 직접 발주해 주세요. https://ekodi.kr/ekodimall/',
  'open', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE NOT EXISTS (SELECT 1 FROM mall_ops_alerts a WHERE a.kind = 'supply.open_all_done');
