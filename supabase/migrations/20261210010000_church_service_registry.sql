-- EKODI-CHURCHES-006 (2026-12-10, owner decision "1": use the publicly released presbytery list)
-- Private church registry for EKODI CHURCH pre-built sites. Pilot: 목포노회 함무시찰 24 churches.
-- Source: the church list already published at https://ekodi.kr/mokpo-presbytery/#churches, which states it
-- follows 제135회 정기회 회원명부 「산하교회 주소 및 교역자 명단」. Only church names and the district are
-- taken. Address, pastor, contact and denomination detail stay NULL ('확인필요') until verified from an
-- official source; nothing unverified is filled in.
-- Private slugs are generated inside the database (never in this public repository) so that a private
-- site URL reveals nothing. RLS is on with no policies; access only through the admin-checked RPC below.
-- 에코디교회 keeps its own site (ekodi.kr/church) and gets no pre-built site.

create schema if not exists church_service;
revoke all on schema church_service from public, anon, authenticated;

create or replace function church_service.new_private_slug()
returns text language plpgsql volatile set search_path = pg_catalog as $$
declare alphabet constant text := 'abcdefghijkmnpqrstuvwxyz23456789'; s text := 'ch-'; i int;
begin
  for i in 1..10 loop s := s || substr(alphabet, 1 + floor(random() * 32)::int, 1); end loop;
  return s;
end $$;

create table if not exists church_service.registry (
  id bigint generated always as identity primary key,
  name text not null,
  denomination text not null default '대한예수교장로회',
  denomination_detail text,                     -- 확인필요: 통합/합동 등 세부 교단은 공식 출처 확인 후 기록
  presbytery text not null,
  district text,
  country text not null default 'KR',
  region text,
  address text,                                 -- 확인필요
  pastor_name text,                             -- 확인필요
  existing_homepage text,                       -- null = 조사 전
  source_url text not null,
  source_note text not null,
  verification text not null default 'name_only' check (verification in ('name_only','basic_verified','representative_verified')),
  site_state text not null default 'draft' check (site_state in ('draft','preview','approved','published','withdrawn','existing_ekodi_site')),
  private_slug text not null unique default church_service.new_private_slug() check (private_slug ~ '^ch-[abcdefghijkmnpqrstuvwxyz23456789]{10}$'),
  workspace_id uuid,
  source_order int,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (presbytery, district, name)
);
alter table church_service.registry enable row level security;
revoke all on table church_service.registry from public, anon, authenticated, service_role;

insert into church_service.registry (source_order, name, site_state, existing_homepage, presbytery, district, region, source_url, source_note)
select v.ord, v.name, v.state, v.home, '목포노회', '함무시찰', '전라남도', 'https://ekodi.kr/mokpo-presbytery/#churches',
       '제135회 정기회 회원명부 「산하교회 주소 및 교역자 명단」 기준 공개 목록(교회명·시찰만 사용)'
from (values
  (1, '일로구정교회', 'draft', null),
  (2, '평산교회', 'draft', null),
  (3, '지도봉리교회', 'draft', null),
  (4, '창매교회', 'draft', null),
  (5, '대각교회', 'draft', null),
  (6, '함평덕산교회', 'draft', null),
  (7, '의산교회', 'draft', null),
  (8, '해보제일교회', 'draft', null),
  (9, '송현교회', 'draft', null),
  (10, '현북교회', 'draft', null),
  (11, '일로중앙교회', 'draft', null),
  (12, '희망교회', 'draft', null),
  (13, '신성교회', 'draft', null),
  (14, '주평안교회', 'draft', null),
  (15, '성도교회', 'draft', null),
  (16, '일로복음교회', 'draft', null),
  (17, '무학교회', 'draft', null),
  (18, '해제신정교회', 'draft', null),
  (19, '증도제일교회', 'draft', null),
  (20, '왕산벧엘교회', 'draft', null),
  (21, '도림교회', 'draft', null),
  (22, '대중교회', 'draft', null),
  (23, '대곡교회', 'draft', null),
  (24, '에코디교회', 'existing_ekodi_site', 'https://ekodi.kr/church')
) as v(ord, name, state, home)
on conflict (presbytery, district, name) do nothing;

-- Service-operator view for the EKODI CHURCH admin. Returns no private slug: previews are issued separately.
create or replace function public.church_service_registry_list()
returns jsonb language plpgsql stable security definer set search_path = public, church_service as $$
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object('ok', true, 'churches', coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'denomination', r.denomination,
             'denomination_detail', r.denomination_detail, 'presbytery', r.presbytery, 'district', r.district,
             'verification', r.verification, 'site_state', r.site_state, 'existing_homepage', r.existing_homepage,
             'address_known', r.address is not null, 'pastor_known', r.pastor_name is not null,
             'source_url', r.source_url) order by r.presbytery, r.district, r.source_order)
      from church_service.registry r), '[]'::jsonb));
end $$;
revoke all on function public.church_service_registry_list() from public;
grant execute on function public.church_service_registry_list() to authenticated;
