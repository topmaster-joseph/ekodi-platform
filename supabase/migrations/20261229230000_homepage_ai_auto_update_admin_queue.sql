-- 구독 홈페이지: 자료등록 → 홈페이지구독AI 자동 업데이트 + 관리자 제작 요청 처리(2026-12-29 소유자 지시)
-- 「다음 제안 작업해(관리자 화면에서 수정 요청·제출 자료 처리) 그리고 자료등록이 되면 홈페이지구독AI가 자동으로 업데이트하도록」
-- 원칙
-- - AI가 만든 글은 homepage_site_materials.ai_content에만 둔다. 고객이 직접 쓴 제목·소개·연락처는 AI가 덮어쓰지 않는다
--   (비어 있을 때만 tagline으로 보완). 직전 내용은 ai_previous에 남겨 한 번에 되돌릴 수 있다.
-- - AI 호출은 Operating Space 워커가 고객 본인 토큰으로 이 함수들을 부른다(권한은 homepage_can_manage가 매번 판단).
-- - 하루 실행 횟수 제한(사이트당 10회, 관리자 예외)으로 무료 AI 한도를 지킨다.

alter table public.homepage_site_materials add column if not exists ai_content jsonb;
alter table public.homepage_site_materials add column if not exists ai_previous jsonb;
alter table public.homepage_site_materials add column if not exists ai_applied_at timestamptz;
alter table public.homepage_site_materials add column if not exists ai_model text;
alter table public.homepage_site_materials add column if not exists ai_run_day date;
alter table public.homepage_site_materials add column if not exists ai_run_count integer not null default 0;
alter table public.homepage_site_materials add column if not exists reviewed_at timestamptz;

create or replace function public.homepage_ai_plain(p text)
returns text language sql immutable as $$
  select trim(regexp_replace(regexp_replace(coalesce(p,''), '<[^>]*>', '', 'g'), '[<>]', '', 'g'))
$$;

-- AI 결과 정리: 허용 항목·길이만. HTML은 저장하지 않는다(화면에서 다시 이스케이프).
create or replace function public.homepage_ai_content_clean(p jsonb)
returns jsonb language plpgsql immutable as $$
declare v jsonb := '{}'::jsonb; arr jsonb; x jsonb; t text; b text;
begin
  t := left(public.homepage_ai_plain(p->>'tagline'), 60); if t <> '' then v := v || jsonb_build_object('tagline', t); end if;
  t := left(public.homepage_ai_plain(p#>>'{about,title}'), 40);
  b := left(public.homepage_ai_plain(p#>>'{about,body}'), 800);
  if b <> '' then v := v || jsonb_build_object('about', jsonb_build_object('title', nullif(t,''), 'body', b)); end if;
  arr := '[]'::jsonb;
  if jsonb_typeof(p->'services') = 'array' then
    for x in select * from jsonb_array_elements(p->'services') limit 8 loop
      t := left(public.homepage_ai_plain(x->>'title'), 40);
      b := left(public.homepage_ai_plain(x->>'body'), 300);
      if t <> '' then arr := arr || jsonb_build_array(jsonb_build_object('title', t, 'body', b)); end if;
    end loop;
  end if;
  if jsonb_array_length(arr) > 0 then v := v || jsonb_build_object('services', arr); end if;
  arr := '[]'::jsonb;
  if jsonb_typeof(p->'faq') = 'array' then
    for x in select * from jsonb_array_elements(p->'faq') limit 6 loop
      t := left(public.homepage_ai_plain(x->>'q'), 100);
      b := left(public.homepage_ai_plain(x->>'a'), 400);
      if t <> '' and b <> '' then arr := arr || jsonb_build_array(jsonb_build_object('q', t, 'a', b)); end if;
    end loop;
  end if;
  if jsonb_array_length(arr) > 0 then v := v || jsonb_build_object('faq', arr); end if;
  return v;
end
$$;

create or replace function public.homepage_ai_apply(p_slug text, p_content jsonb, p_model text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,''))); v jsonb; m record; v_today date := (now() at time zone 'Asia/Seoul')::date; v_admin boolean := public.homepage_subscription_is_admin();
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  select * into m from public.homepage_site_materials where slug = v_slug;
  if not found then return jsonb_build_object('ok',false,'error','materials_required'); end if;
  if not v_admin and m.ai_run_day = v_today and m.ai_run_count >= 10 then
    return jsonb_build_object('ok',false,'error','ai_daily_limit','limit',10);
  end if;
  v := public.homepage_ai_content_clean(coalesce(p_content,'{}'::jsonb));
  if v = '{}'::jsonb then return jsonb_build_object('ok',false,'error','empty_content'); end if;
  update public.homepage_site_materials
     set ai_previous = ai_content, ai_content = v, ai_applied_at = now(), ai_model = left(coalesce(p_model,''),80),
         ai_run_count = case when ai_run_day = v_today then ai_run_count + 1 else 1 end, ai_run_day = v_today
   where slug = v_slug;
  -- 제목이 비어 있을 때만 AI 한 줄 소개로 채운다(고객이 쓴 제목은 그대로).
  update public.homepage_sites set headline = v->>'tagline', updated_at = now()
   where slug = v_slug and coalesce(trim(headline),'') = '' and v ? 'tagline';
  update public.homepage_sites set updated_at = now() where slug = v_slug;
  return jsonb_build_object('ok',true,'ai_content',v,'applied_at',now());
end
$$;

create or replace function public.homepage_ai_revert(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,'')));
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  update public.homepage_site_materials set ai_content = ai_previous, ai_previous = ai_content, ai_applied_at = now() where slug = v_slug;
  update public.homepage_sites set updated_at = now() where slug = v_slug;
  return jsonb_build_object('ok',true);
end
$$;

-- 공개 화면용: 기존 내용 + AI 소개·서비스·FAQ와 로고(공개된 사이트만)
create or replace function public.homepage_site_public(p_slug text)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
declare
  v_slug text := lower(trim(coalesce(p_slug,'')));
  s public.homepage_sites%rowtype;
  v_limits jsonb;
  v_ai jsonb;
  v_logo text;
begin
  if v_slug !~ '^hp-[a-z0-9]{8}$' then return null; end if;
  select * into s from public.homepage_sites where slug=v_slug;
  if not found then return null; end if;
  if not s.published then
    return jsonb_build_object('slug',s.slug,'published',false);
  end if;
  v_limits := public.homepage_plan_limits(s.plan);
  select m.ai_content, m.brief->>'logo_path' into v_ai, v_logo from public.homepage_site_materials m where m.slug = s.slug;
  return jsonb_build_object('slug',s.slug,'published',true,'audience',s.audience,'plan',s.plan,
    'display_name',s.display_name,'headline',s.headline,'intro',s.intro,'phone',s.phone,
    'address',s.address,'hours',s.hours,'links',s.links,'published_at',s.published_at,'updated_at',s.updated_at,
    'ai_content',coalesce(v_ai,'{}'::jsonb),'logo',v_logo,
    'hero',(select m.path from public.homepage_site_media m where m.slug=s.slug and m.kind='hero' order by m.created_at desc limit 1),
    'gallery',coalesce((select jsonb_agg(jsonb_build_object('path',g.path,'caption',g.caption) order by g.created_at)
      from (select * from public.homepage_site_media m where m.slug=s.slug and m.kind='gallery' order by m.created_at limit greatest(0,coalesce((v_limits->>'gallery')::integer,0))) g),'[]'::jsonb),
    'posts',case when coalesce((v_limits->>'board')::boolean,false) then coalesce((select jsonb_agg(jsonb_build_object('title',x.title,'body',x.body,'created_at',x.created_at) order by x.created_at desc)
      from (select * from public.homepage_site_posts p where p.slug=s.slug order by p.created_at desc limit 20) x),'[]'::jsonb) else '[]'::jsonb end,
    'events',case when coalesce((v_limits->>'schedule')::boolean,false) then coalesce((select jsonb_agg(jsonb_build_object('title',x.title,'event_date',x.event_date,'event_time',x.event_time,'place',x.place,'note',x.note) order by x.event_date)
      from (select * from public.homepage_site_events e where e.slug=s.slug and e.event_date >= (now() at time zone 'Asia/Seoul')::date order by e.event_date limit 30) x),'[]'::jsonb) else '[]'::jsonb end);
end
$function$;

-- 자료 조회에 AI 상태 포함(운영관리·자료등록 화면용)
create or replace function public.homepage_ai_status(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_slug text := lower(trim(coalesce(p_slug,''))); m record;
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  select ai_content, ai_previous is not null as can_revert, ai_applied_at, ai_model,
         case when ai_run_day = (now() at time zone 'Asia/Seoul')::date then ai_run_count else 0 end as runs_today
    into m from public.homepage_site_materials where slug = v_slug;
  return jsonb_build_object('ok',true,'ai_content',coalesce(m.ai_content,'{}'::jsonb),'can_revert',coalesce(m.can_revert,false),
    'applied_at',m.ai_applied_at,'model',m.ai_model,'runs_today',coalesce(m.runs_today,0),'daily_limit',10);
end
$$;

-- 관리자 제작 요청 대기열: 제출 자료와 수정 요청을 한 화면에서
create or replace function public.homepage_admin_work_queue(p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  return jsonb_build_object('ok',true,
    'materials',coalesce((select jsonb_agg(row_to_json(x)::jsonb order by x.updated_at desc) from (
        select m.slug, s.display_name, s.plan, s.published, m.submitted_at, m.updated_at, m.reviewed_at, m.ai_applied_at,
               (m.brief ? 'logo_path') as has_logo, coalesce(jsonb_array_length(m.brief->'menus'),0) as menus,
               length(coalesce(m.brief->>'copy_text','')) as copy_chars, left(coalesce(m.brief->>'notes',''),200) as notes
          from public.homepage_site_materials m join public.homepage_sites s on s.slug = m.slug
         order by m.updated_at desc limit greatest(1, least(coalesce(p_limit,100), 300))) x),'[]'::jsonb),
    'changes',coalesce((select jsonb_agg(row_to_json(y)::jsonb order by y.created_at desc) from (
        select c.id, c.slug, s.display_name, s.plan, c.title, left(coalesce(c.body,''),1000) as body, c.status, c.created_at, c.updated_at
          from public.homepage_change_requests c join public.homepage_sites s on s.slug = c.slug
         order by (c.status in ('received','in_progress')) desc, c.created_at desc limit greatest(1, least(coalesce(p_limit,100), 300))) y),'[]'::jsonb));
end
$$;

create or replace function public.homepage_change_request_set_status(p_id uuid, p_status text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  if p_status not in ('received','in_progress','done','declined') then return jsonb_build_object('ok',false,'error','invalid_status'); end if;
  update public.homepage_change_requests set status = p_status, updated_at = now() where id = p_id;
  if not found then return jsonb_build_object('ok',false,'error','not_found'); end if;
  return jsonb_build_object('ok',true);
end
$$;

create or replace function public.homepage_materials_mark_reviewed(p_slug text)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  update public.homepage_site_materials set reviewed_at = now() where slug = lower(trim(coalesce(p_slug,'')));
  return jsonb_build_object('ok',found);
end
$$;

revoke all on function public.homepage_ai_plain(text) from public;
revoke all on function public.homepage_ai_content_clean(jsonb) from public;
revoke all on function public.homepage_ai_apply(text, jsonb, text) from public;
revoke all on function public.homepage_ai_revert(text) from public;
revoke all on function public.homepage_ai_status(text) from public;
revoke all on function public.homepage_admin_work_queue(integer) from public;
revoke all on function public.homepage_change_request_set_status(uuid, text) from public;
revoke all on function public.homepage_materials_mark_reviewed(text) from public;
revoke all on function public.homepage_site_public(text) from public;
grant execute on function public.homepage_site_public(text) to anon, authenticated;
grant execute on function public.homepage_ai_apply(text, jsonb, text) to authenticated;
grant execute on function public.homepage_ai_revert(text) to authenticated;
grant execute on function public.homepage_ai_status(text) to authenticated;
grant execute on function public.homepage_admin_work_queue(integer) to authenticated;
grant execute on function public.homepage_change_request_set_status(uuid, text) to authenticated;
grant execute on function public.homepage_materials_mark_reviewed(text) to authenticated;
