-- 구독 홈페이지 사이트별 마이페이지: 자료등록 화면과 운영관리 화면(2026-12-26 소유자 지시)
-- 「상담 및 구독신청이 완료되면 맞춤형 홈페이지 개발을 위한 사이트관리 메뉴를 자료등록 화면과 운영관리 화면으로 구분해서
--   사이트별 마이페이지에 별도로 동시에 구축」
-- 권한: 기존 homepage_can_manage(신청 이메일 본인 또는 플랫폼 관리자)만. 고객 자료는 공개 화면에 직접 노출하지 않는다.

-- 1) 맞춤 제작 자료(사이트당 한 건): 로고·색·분위기·참고 사이트·꼭 들어갈 메뉴·원고·요청사항
create table if not exists public.homepage_site_materials (
  slug text primary key references public.homepage_sites(slug) on delete cascade,
  brief jsonb not null default '{}'::jsonb,
  submitted_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.homepage_site_materials enable row level security;
revoke all on table public.homepage_site_materials from public, anon, authenticated, service_role;

-- 2) 수정 요청(유지보수): 요금제별 월 처리 횟수 S1 1 · S2 3 · S3 5 · S4 10 (안내 페이지 HOMEPAGE_MAINTENANCE와 같은 값)
create table if not exists public.homepage_change_requests (
  id uuid primary key default gen_random_uuid(),
  slug text not null references public.homepage_sites(slug) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  body text check (body is null or char_length(body) <= 3000),
  status text not null default 'received' check (status in ('received','in_progress','done','declined')),
  requested_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists homepage_change_requests_slug_created on public.homepage_change_requests(slug, created_at desc);
alter table public.homepage_change_requests enable row level security;
revoke all on table public.homepage_change_requests from public, anon, authenticated, service_role;

create or replace function public.homepage_maintenance_quota(p_plan text)
returns integer language sql immutable as $$
  select case upper(coalesce(p_plan,'')) when 'S1' then 1 when 'S2' then 3 when 'S3' then 5 when 'S4' then 10 else 1 end
$$;

-- 이번 달(한국 시간) 접수된 수정 요청 수
create or replace function public.homepage_change_requests_this_month(p_slug text)
returns integer language sql stable security definer set search_path = public as $$
  select count(*)::integer from public.homepage_change_requests
   where slug = lower(coalesce(p_slug,''))
     and status <> 'declined'
     and created_at >= (date_trunc('month', now() at time zone 'Asia/Seoul') at time zone 'Asia/Seoul')
$$;

-- 자료 정리: 허용 항목만, 길이 제한, https 링크만, 로고는 자기 폴더 경로만
create or replace function public.homepage_materials_clean(p_slug text, p jsonb)
returns jsonb language plpgsql immutable as $$
declare v jsonb := '{}'::jsonb; v_refs jsonb := '[]'::jsonb; v_menus jsonb := '[]'::jsonb; x jsonb; t text;
begin
  t := left(trim(coalesce(p->>'brand_colors','')),120); if t <> '' then v := v || jsonb_build_object('brand_colors',t); end if;
  t := left(trim(coalesce(p->>'mood','')),300); if t <> '' then v := v || jsonb_build_object('mood',t); end if;
  t := left(trim(coalesce(p->>'copy_text','')),8000); if t <> '' then v := v || jsonb_build_object('copy_text',t); end if;
  t := left(trim(coalesce(p->>'notes','')),2000); if t <> '' then v := v || jsonb_build_object('notes',t); end if;
  t := left(trim(coalesce(p->>'target','')),300); if t <> '' then v := v || jsonb_build_object('target',t); end if;
  t := trim(coalesce(p->>'logo_path',''));
  if t ~ ('^' || lower(p_slug) || '/logo-[A-Za-z0-9._-]{1,100}$') then v := v || jsonb_build_object('logo_path',t); end if;
  if jsonb_typeof(p->'references') = 'array' then
    for x in select * from jsonb_array_elements(p->'references') limit 5 loop
      t := left(trim(coalesce(x #>> '{}','')),300);
      if t ~ '^https://[^\s<>"]+$' then v_refs := v_refs || to_jsonb(t); end if;
    end loop;
  end if;
  if jsonb_typeof(p->'menus') = 'array' then
    for x in select * from jsonb_array_elements(p->'menus') limit 12 loop
      t := left(trim(coalesce(x #>> '{}','')),40);
      if t <> '' then v_menus := v_menus || to_jsonb(t); end if;
    end loop;
  end if;
  if jsonb_array_length(v_refs) > 0 then v := v || jsonb_build_object('references',v_refs); end if;
  if jsonb_array_length(v_menus) > 0 then v := v || jsonb_build_object('menus',v_menus); end if;
  return v;
end
$$;

create or replace function public.homepage_materials_get(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,''))); s record; m record; v_hero int; v_gallery int;
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  select * into s from public.homepage_sites where slug = v_slug;
  select * into m from public.homepage_site_materials where slug = v_slug;
  select count(*) filter (where kind='hero'), count(*) filter (where kind='gallery') into v_hero, v_gallery from public.homepage_site_media where slug = v_slug;
  return jsonb_build_object('ok',true,'slug',v_slug,'display_name',s.display_name,'audience',s.audience,'plan',s.plan,'published',s.published,
    'site',jsonb_build_object('headline',s.headline,'intro',s.intro,'phone',s.phone,'address',s.address,'hours',s.hours,'links',s.links),
    'brief',coalesce(m.brief,'{}'::jsonb),'submitted_at',m.submitted_at,'updated_at',m.updated_at,
    'limits',public.homepage_plan_limits(s.plan),'hero_count',v_hero,'gallery_count',v_gallery);
end
$$;

create or replace function public.homepage_materials_save(p_slug text, p jsonb, p_submit boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,''))); v_brief jsonb;
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  v_brief := public.homepage_materials_clean(v_slug, coalesce(p,'{}'::jsonb));
  insert into public.homepage_site_materials(slug, brief, submitted_at, updated_at)
       values (v_slug, v_brief, case when p_submit then now() end, now())
  on conflict (slug) do update set brief = excluded.brief,
       submitted_at = case when p_submit then now() else public.homepage_site_materials.submitted_at end,
       updated_at = now();
  return jsonb_build_object('ok',true,'brief',v_brief,'submitted',p_submit);
end
$$;

create or replace function public.homepage_change_request_add(p_slug text, p_title text, p_body text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,''))); v_plan text; v_used int; v_quota int; v_id uuid; v_title text := left(trim(coalesce(p_title,'')),120);
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  if v_title = '' then return jsonb_build_object('ok',false,'error','title_required'); end if;
  select plan into v_plan from public.homepage_sites where slug = v_slug;
  v_quota := public.homepage_maintenance_quota(v_plan);
  v_used := public.homepage_change_requests_this_month(v_slug);
  if v_used >= v_quota and not public.homepage_subscription_is_admin() then
    return jsonb_build_object('ok',false,'error','plan_limit','used',v_used,'quota',v_quota);
  end if;
  insert into public.homepage_change_requests(slug,title,body,requested_by)
       values (v_slug, v_title, nullif(left(trim(coalesce(p_body,'')),3000),''), public.homepage_viewer_email())
  returning id into v_id;
  return jsonb_build_object('ok',true,'id',v_id,'used',v_used + 1,'quota',v_quota);
end
$$;

-- 운영관리 화면 한 번에: 구독·공개 상태, 제작 단계, 자료 준비도, 수정 요청 사용량과 목록, 콘텐츠 수
create or replace function public.homepage_site_operations(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,''))); s record; r record; m record; v_posts int; v_events int; v_media int; v_stage text;
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  select * into s from public.homepage_sites where slug = v_slug;
  select mode, status, plan, monthly_estimate, created_at into r from public.homepage_subscription_requests where id = s.request_id;
  select submitted_at, updated_at, brief into m from public.homepage_site_materials where slug = v_slug;
  select count(*) into v_posts from public.homepage_site_posts where slug = v_slug;
  select count(*) into v_events from public.homepage_site_events where slug = v_slug;
  select count(*) into v_media from public.homepage_site_media where slug = v_slug;
  v_stage := case when s.published then 'published'
                  when m.submitted_at is not null then 'building'
                  when m.updated_at is not null or v_media > 0 then 'materials'
                  else 'opened' end;
  return jsonb_build_object('ok',true,'slug',v_slug,'display_name',s.display_name,'audience',s.audience,'plan',s.plan,
    'published',s.published,'published_at',s.published_at,'created_at',s.created_at,'updated_at',s.updated_at,
    'request',jsonb_build_object('mode',r.mode,'status',r.status,'monthly_estimate',r.monthly_estimate,'created_at',r.created_at),
    'stage',v_stage,'materials_submitted_at',m.submitted_at,'materials_updated_at',m.updated_at,
    'counts',jsonb_build_object('posts',v_posts,'events',v_events,'media',v_media),
    'maintenance',jsonb_build_object('quota',public.homepage_maintenance_quota(s.plan),'used',public.homepage_change_requests_this_month(v_slug)),
    'change_requests',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'title',c.title,'status',c.status,'created_at',c.created_at) order by c.created_at desc)
                                  from (select * from public.homepage_change_requests where slug = v_slug order by created_at desc limit 20) c),'[]'::jsonb),
    'is_admin',public.homepage_subscription_is_admin());
end
$$;

revoke all on function public.homepage_maintenance_quota(text) from public;
revoke all on function public.homepage_change_requests_this_month(text) from public;
revoke all on function public.homepage_materials_clean(text, jsonb) from public;
revoke all on function public.homepage_materials_get(text) from public;
revoke all on function public.homepage_materials_save(text, jsonb, boolean) from public;
revoke all on function public.homepage_change_request_add(text, text, text) from public;
revoke all on function public.homepage_site_operations(text) from public;
grant execute on function public.homepage_materials_get(text) to authenticated;
grant execute on function public.homepage_materials_save(text, jsonb, boolean) to authenticated;
grant execute on function public.homepage_change_request_add(text, text, text) to authenticated;
grant execute on function public.homepage_site_operations(text) to authenticated;
