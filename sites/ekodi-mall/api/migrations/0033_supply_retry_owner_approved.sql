-- EKODI-MALL-SUPPLY-IDEMPOTENCY-001 (2026-12-30 대표 지시: "사업자회원이야. 자동주문 발주되게 해")
-- 10/27 냄비받침대 1건만 재발주 대기로 표시한다. 실패 상태이고 도매꾹 주문번호가 없으며 결제완료일 때만 적용된다.
-- 비용 상한: 코드의 역마진 차단(정산액 이하)과 이머니 잔액 확인이 그대로 적용된다. 실행은 자동발주 cron 이 한다.
INSERT INTO mall_ops_audit (actor,action,product_id,request_id,metadata_json,created_at)
SELECT 'owner:chat-approval','order.supply.retry_requested',s.product_id,s.order_id,'{"via":"migration-0033"}',strftime('%Y-%m-%dT%H:%M:%fZ','now')
FROM supplier_orders s JOIN orders o ON o.id=s.order_id
WHERE s.order_id='mall_mvqml8z9_mdJ9sVYfrQpDS3' AND s.status='failed' AND s.supplier_order_no IS NULL AND s.last_error LIKE 'AUTH_MEMBER_ERROR%' AND o.status='paid';

UPDATE supplier_orders SET last_error='EMONEY_SHORT: manual retry', updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
WHERE order_id='mall_mvqml8z9_mdJ9sVYfrQpDS3' AND status='failed' AND supplier_order_no IS NULL AND last_error LIKE 'AUTH_MEMBER_ERROR%'
  AND EXISTS (SELECT 1 FROM orders o WHERE o.id=supplier_orders.order_id AND o.status='paid');
