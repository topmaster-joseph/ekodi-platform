-- SITE-COMMON-ADMIN-001 (owner request 2026-12-31): "공통 관리화면이 없는 에코디 관련 사이트는 만들어서 해."
-- 공통 관리 화면을 새로 여는 에코디 서비스 사이트 9곳의 관리자 명단(운영공간)만 만든다.
-- 기본 최고관리자 2명은 기존 트리거(tenants_default_site_admins)가 등록한다. 다른 사람은 등록하지 않는다.
-- Additive and idempotent: existing rows (by slug) are never changed.
insert into public.tenants (slug, name, kind, status, settings)
select v.slug, v.name, 'organization', 'active',
       jsonb_build_object('site_key', v.slug, 'operating_model', 'customer-site', 'canonical_path', '/' || v.slug,
         'canonical_url', 'https://ekodi.kr/' || v.slug, 'ownership', 'ekodi', 'created_source', 'owner_request_2026-12-31')
  from (values
    ('learn', '에코디학습'),
    ('photos', '에코디사진'),
    ('bible', '에코디성경읽기'),
    ('admission', '에코디입시'),
    ('policy', '에코디정책'),
    ('village', '에코디 마을공동체'),
    ('messenger', '에코디메신저'),
    ('video', '에코디 영상서재'),
    ('music', '에코디뮤직')
  ) as v(slug, name)
 where not exists (select 1 from public.tenants t where t.slug = v.slug);
