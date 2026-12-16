-- 라온시우터 tenant reconcile (production showed the original registration as applied
-- while /raonsiuteo still fell through to the generic workspace page: no tenant row).
-- Same rule as before: never take over another tenant or another site's locator.
-- The only relaxation: a public_site_controls row that is the site's own lifecycle
-- entry (site_id = 'raonsiuteo') no longer blocks the registration, matching
-- cooperative-locator.js, which already accepts that row as non-colliding.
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
 WHERE lower(trim(site_id))<>'raonsiuteo' AND (
  lower(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.','')) LIKE 'raonsiuteo.%'
  OR lower(rtrim(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.',''),'/'))='ekodi.kr/raonsiuteo'
  OR lower(replace(replace(replace(lower(trim(domain)),'https://',''),'http://',''),'www.','')) LIKE 'ekodi.kr/raonsiuteo/%'
 )
);
