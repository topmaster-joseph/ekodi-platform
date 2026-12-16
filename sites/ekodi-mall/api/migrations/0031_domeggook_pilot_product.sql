-- EKODI-MALL-DOMEGGOOK-PILOT-001 (2026-12-10 대표 승인: "진행")
-- 도매꾹 자동발주 실증을 위한 시험주문 상품 1개만 결제를 연다.
-- 조건: 공개 중인 도매꾹 위탁상품, 재고 5개 이상, 이미지 있음, 공급원가+배송비 4,500원 이하(파일럿 한도 5,000원 대비 여유),
--       판매가가 원가+배송비 이상. 그중 가장 싼 1개. 이미 같은 시험 상품 알림이 있으면 다시 고르지 않는다(멱등).
-- supply_release='manual' 은 자동발주 OFF 중에도 결제가 유지되는 운영자 승인 표시(TOSS-MALL-UNDERWRITING-002)다.
-- 구매자정보 전달·발주 스위치는 이 마이그레이션이 켜지 않는다. 시험 주문번호가 생긴 뒤 그 1건에만 별도 설정한다.
INSERT INTO mall_ops_alerts (severity, kind, order_id, product_id, message, status, occurrences, created_at, updated_at)
SELECT 'warn', 'supply.pilot_product_ready', NULL, p.id,
  '도매꾹 시험주문 상품 준비: ' || p.name || ' · 판매가 ' || p.price || '원 · 공급원가+배송 ' || (p.supply_cost + p.supply_shipping)
    || '원 · 대표님이 직접 주문·결제해 주세요: ' || COALESCE(NULLIF(p.public_url, ''), 'https://ekodi.kr/ekodimall/'),
  'open', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
FROM products p
WHERE p.supply_provider = 'domeggook' AND p.status = 'published' AND COALESCE(p.stock_quantity, 0) >= 5
  AND COALESCE(p.supply_cost, 0) > 0 AND p.supply_shipping IS NOT NULL
  AND p.supply_cost + p.supply_shipping <= 4500 AND p.price >= p.supply_cost + p.supply_shipping
  AND COALESCE(p.images_json, '') NOT IN ('', '[]', 'null')
  AND NOT EXISTS (SELECT 1 FROM mall_ops_alerts a WHERE a.kind = 'supply.pilot_product_ready')
ORDER BY p.supply_cost + p.supply_shipping ASC, p.id ASC
LIMIT 1;

UPDATE products SET checkout_ready = 1, supply_release = 'manual', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE id = (SELECT product_id FROM mall_ops_alerts WHERE kind = 'supply.pilot_product_ready' ORDER BY id DESC LIMIT 1)
  AND supply_provider = 'domeggook' AND status = 'published';

-- 조건에 맞는 상품이 없으면 그 사실을 알린다(아무 상품도 열리지 않음).
INSERT INTO mall_ops_alerts (severity, kind, order_id, product_id, message, status, occurrences, created_at, updated_at)
SELECT 'warn', 'supply.pilot_product_missing', NULL, NULL,
  '도매꾹 시험주문 상품 없음: 공급원가+배송 4,500원 이하·재고 5개 이상·이미지 있는 공개 위탁상품을 찾지 못했습니다.',
  'open', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
WHERE NOT EXISTS (SELECT 1 FROM mall_ops_alerts a WHERE a.kind IN ('supply.pilot_product_ready', 'supply.pilot_product_missing'));
