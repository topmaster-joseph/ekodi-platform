-- EKODI-MALL-SUPPLY-SHIPPING-001 (2026-12-30): 배송비 해석 오류로 멈춘, 이미 재발주 승인된 1건을 다시 대기시킨다.
-- 배송비를 제대로 계산한 뒤 정산액(2,000원 이하)을 넘으면 코드가 NEGATIVE_MARGIN 으로 멈추며 돈은 나가지 않는다.
INSERT INTO mall_ops_audit (actor,action,product_id,request_id,metadata_json,created_at)
SELECT 'owner:chat-approval','order.supply.retry_requested',s.product_id,s.order_id,'{"via":"migration-0034"}',strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM supplier_orders s JOIN orders o ON o.id=s.order_id
WHERE s.order_id='mall_mvqml8z9_mdJ9sVYfrQpDS3' AND s.status='failed' AND s.supplier_order_no IS NULL AND s.last_error LIKE 'AUTO_ORDER_LIMIT%' AND o.status='paid';

UPDATE supplier_orders SET last_error='EMONEY_SHORT: manual retry', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE order_id='mall_mvqml8z9_mdJ9sVYfrQpDS3' AND status='failed' AND supplier_order_no IS NULL AND last_error LIKE 'AUTO_ORDER_LIMIT%'
  AND EXISTS (SELECT 1 FROM orders o WHERE o.id=supplier_orders.order_id AND o.status='paid');
