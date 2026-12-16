-- HOMEPAGE-INSIGHTS-20261211 (최고관리자 승인 2026-12-11): 주간 보고·반응 학습용 집계.
-- 이름·이메일·연락처·메시지는 내보내지 않는다. 기간 안의 건수 집계만 돌려주므로 publishable key 로 호출해도 된다.
create or replace function public.homepage_insights(p_days integer default 7)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with d as (select greatest(1, least(coalesce(p_days, 7), 90)) as days),
  r as (
    select r.*, coalesce(nullif(r.options->>'segment', ''), r.audience) as segment
    from public.homepage_subscription_requests r, d
    where r.created_at > now() - make_interval(days => d.days)
  ),
  s as (
    select s.* from public.homepage_sites s, d where s.created_at > now() - make_interval(days => d.days)
  )
  select jsonb_build_object(
    'days', (select days from d),
    'requests', (select count(*) from r),
    'subscribe', (select count(*) from r where mode = 'subscribe'),
    'consult', (select count(*) from r where mode = 'consult'),
    'annual', (select count(*) from r where contract = 'annual'),
    'by_segment', coalesce((select jsonb_object_agg(segment, n) from (select segment, count(*) n from r group by segment) x), '{}'::jsonb),
    'by_plan', coalesce((select jsonb_object_agg(plan, n) from (select plan, count(*) n from r group by plan) x), '{}'::jsonb),
    'by_status', coalesce((select jsonb_object_agg(status, n) from (select status, count(*) n from r group by status) x), '{}'::jsonb),
    'waiting_publish', (select count(*) from public.homepage_sites where published = false),
    'published_total', (select count(*) from public.homepage_sites where published = true),
    'published_new', (select count(*) from public.homepage_sites, d where published = true and published_at > now() - make_interval(days => d.days)),
    'sites_without_photo', (select count(*) from public.homepage_sites hs where hs.published = true and not exists (select 1 from public.homepage_site_media m where m.slug = hs.slug)),
    'median_hours_to_publish', (select round(percentile_cont(0.5) within group (order by extract(epoch from (published_at - created_at)) / 3600)::numeric, 1) from s where published_at is not null)
  );
$$;
revoke all on function public.homepage_insights(integer) from public;
grant execute on function public.homepage_insights(integer) to anon, authenticated;
