-- SITE-ADMIN-REGISTRY-001 (owner decision 2026-12-09, option 1): 주민협의체·희년세상협동조합·열린유통협동조합에
-- 사이트 관리자 명단(운영공간)만 미리 만든다. 사람은 등록하지 않는다 — 지금은 최고관리자만 관리하고,
-- 위임할 사람이 정해지면 site_access_registry 에 이메일만 추가한다.
-- Additive and idempotent: existing rows (by slug) are never changed.
insert into public.tenants (slug, name, kind, status, settings)
select v.slug, v.name, v.kind, 'active', v.settings
from (values
  ('cgmurrc', '청계면 도시재생 주민협의체', 'association',
    jsonb_build_object('site_key','cgmurrc','operating_model','customer-site','canonical_path','/cgmurrc',
      'canonical_url','https://ekodi.kr/cgmurrc','ownership','ekodi','created_source','owner_decision_2026-12-09')),
  ('jubilee', '희년세상협동조합', 'cooperative',
    jsonb_build_object('site_key','jubilee','operating_model','customer-site','canonical_path','/jubilee',
      'canonical_url','https://ekodi.kr/jubilee','ownership','ekodi','created_source','owner_decision_2026-12-09')),
  ('open', '열린유통협동조합', 'cooperative',
    jsonb_build_object('site_key','open','operating_model','customer-site','canonical_path','/open',
      'canonical_url','https://ekodi.kr/open','ownership','ekodi','created_source','owner_decision_2026-12-09'))
) as v(slug, name, kind, settings)
where not exists (select 1 from public.tenants t where t.slug = v.slug);
