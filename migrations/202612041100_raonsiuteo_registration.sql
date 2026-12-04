-- Register a single independent workspace in the existing customer directory.
-- Apply only after guarded cross-store locator preflight; no account grants, no legal claims.
-- Existing rows and aliases are never overwritten or adopted.
INSERT INTO customer_tenants (slug,name,domain,status,created_at)
SELECT 'raonsiuteo','라온시우터','ekodi.kr/raonsiuteo','active',CURRENT_TIMESTAMP
WHERE NOT EXISTS (
 SELECT 1 FROM customer_tenants
 WHERE lower(trim(slug))='raonsiuteo'
 OR lower(rtrim(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.',''),'/'))='ekodi.kr/raonsiuteo'
 OR lower(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.','')) LIKE 'raonsiuteo.%'
 OR lower(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.','')) LIKE 'ekodi.kr/raonsiuteo/%'
)
AND NOT EXISTS (
 SELECT 1 FROM public_site_controls
 WHERE lower(trim(site_id))='raonsiuteo'
 OR lower(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.','')) LIKE 'raonsiuteo.%'
 OR lower(rtrim(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.',''),'/'))='ekodi.kr/raonsiuteo'
 OR lower(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.','')) LIKE 'ekodi.kr/raonsiuteo/%'
);
