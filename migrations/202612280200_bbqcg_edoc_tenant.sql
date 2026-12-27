-- STORE-STAFF-CONTRACT-001: 비비큐 무안청계점 전자근로계약서를 위한 운영공간 등록.
-- 이미 있으면 바꾸지 않는다. 권한은 주지 않으며 중앙 사이트 관리자 등록을 그대로 확인한다.
INSERT INTO customer_tenants (slug,name,domain,status,created_at)
SELECT 'bbqcg','BBQ 무안청계점','ekodi.kr/bbqcg','active',CURRENT_TIMESTAMP
WHERE NOT EXISTS (
 SELECT 1 FROM customer_tenants
 WHERE lower(trim(slug))='bbqcg'
 OR lower(rtrim(replace(replace(trim(domain),'https://',''),'http://',''),'/'))='ekodi.kr/bbqcg'
);
