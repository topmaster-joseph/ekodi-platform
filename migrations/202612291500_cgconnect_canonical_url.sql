-- 2026-12-29 회장 지시: 청계잇다 공개 주소를 ekodi.kr/cgconnect 로 바꾼다. 식별자와 권한은 그대로 둔다.
UPDATE OR IGNORE customer_tenants
SET domain = 'ekodi.kr/cgconnect'
WHERE slug = 'cheonggye-local'
  AND lower(trim(domain)) = 'ekodi.kr/cheonggye';

UPDATE OR IGNORE public_site_controls
SET domain = 'ekodi.kr/cgconnect'
WHERE site_id IN ('cheonggye','cheonggye-local')
  AND lower(trim(domain)) = 'ekodi.kr/cheonggye';
