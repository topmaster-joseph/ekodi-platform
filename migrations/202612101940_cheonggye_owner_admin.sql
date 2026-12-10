-- Owner report 2026-12-10: the platform owner (정찬균, 청계면상인회장, delegated operator of the
-- 청계 국민의숲 project) logs in to /cheonggye/admin/forest with his own Google account and is
-- refused with REGION_ACCESS_FORBIDDEN, because the regional workspaces only recognise the
-- platform 최고관리자 through a same-tab platform admin token.
-- Grant his two stated EKODI login accounts owner access to the 청계 regional workspaces.
-- Existing grants are never overwritten or re-enabled (INSERT OR IGNORE). Secrets/deploy stay denied.
WITH assignments(slug,email) AS (VALUES
  ('cheonggye-local','topmaster.joseph@gmail.com'),
  ('cheonggye-local','joseph@ekodi.kr'),
  ('cheonggye-pass','topmaster.joseph@gmail.com'),
  ('cheonggye-pass','joseph@ekodi.kr'))
INSERT OR IGNORE INTO customer_access_grants(
  tenant_id,email,role,enabled,created_at,created_by,last_verified_at,
  principal_type,github_username,capabilities_json,denied_capabilities_json,expires_at,note,updated_at,updated_by
)
SELECT t.id,a.email,'owner',1,CURRENT_TIMESTAMP,NULL,NULL,'member','',
  '["tenant.site.manage"]',
  '["tenant.secrets.read","tenant.production.deploy","platform.secrets.read","platform.production.deploy"]',
  NULL,'cheonggye-owner-admin:20261210',CURRENT_TIMESTAMP,NULL
FROM assignments a JOIN customer_tenants t ON t.slug=a.slug AND t.status='active';

INSERT INTO customer_audit_logs(tenant_id,user_id,action,resource,detail,created_at)
SELECT t.id,NULL,'region.owner.assign','cheonggye-owner-admin:20261210',
  json_object('emails',json_array('topmaster.joseph@gmail.com','joseph@ekodi.kr'),'role','owner',
    'authorization','explicit-owner-request:20261210'),CURRENT_TIMESTAMP
FROM customer_tenants t
WHERE t.slug IN ('cheonggye-local','cheonggye-pass')
  AND NOT EXISTS (SELECT 1 FROM customer_audit_logs l WHERE l.tenant_id=t.id
    AND l.action='region.owner.assign' AND l.resource='cheonggye-owner-admin:20261210');
