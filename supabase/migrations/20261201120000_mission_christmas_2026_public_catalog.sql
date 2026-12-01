-- #10593: Public projection of the existing canonical activity ledger.
-- No new table, no personal data, no registration activation, no direct table grant.
create or replace function public.mission_christmas_2026_public_catalog()
returns jsonb
language sql
stable
security definer
set search_path=public,pg_temp
as $$
  select jsonb_build_object('ok',true,'activities',coalesce((
    select jsonb_agg(jsonb_build_object(
      'activity_key',a.activity_key,
      'title',a.title,
      'summary',a.summary,
      'starts_at',a.starts_at,
      'ends_at',a.ends_at,
      'venue',a.venue,
      'capacity',a.capacity,
      'remaining',case when a.capacity is null then null else greatest(0,a.capacity-
        (select coalesce(sum(p.party_size),0)::integer from public.activity_participations p
          where p.activity_id=a.id and p.status in ('applied','confirmed','attended'))) end,
      'registration_open',public.activity_registration_is_open(a),
      'session_kind',a.metadata->>'session_kind',
      'venue_tentative',a.metadata->>'venue_tentative'='true'
    ) order by a.starts_at,a.activity_key)
    from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
    where t.slug='ekodimission'
      and a.metadata->>'series_key'='2026-christmas'
      and a.status in ('published','closed','archived') and a.visibility='public'
      and (a.activity_key in ('261225-christmas-worship','261225-christmas-open-table')
        or a.activity_key ~ '^2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm)$')
  ),'[]'::jsonb));
$$;
revoke all on function public.mission_christmas_2026_public_catalog() from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_public_catalog() to anon,authenticated;
