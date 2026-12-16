-- EKODI 활동포인트 회원 기부 전환 (POINTS-DONATE-MEMBER-001, 2026-12-11).
-- Owner decision in chat 2026-12-11: points get non-monetary uses first —
-- recognition tiers and conversion into ministry/local-project donations.
-- This exposes the existing ekodi_points_private.donate_points (2026-10-30) to
-- the signed-in member for THEIR OWN wallet only.
-- Safety:
--   * points stay non-cash: no payout, no tax receipt, no accounting claim
--     (same as 20261030050000);
--   * only enabled, in-window campaigns created through the admin governance
--     flow (two-person rule for campaign changes) can receive points;
--   * the person is resolved from auth.uid() with resolve_person_for_auth,
--     never from a client-supplied id or email;
--   * one call per event key (ledger uniqueness, duplicate returns DUPLICATE),
--     and a member gives at most 5,000 points per call and 20,000 per 30 days;
--   * campaign listing shows totals only, never who donated.

create or replace function public.ekodi_points_open_donation_campaigns(p_site text)
returns jsonb language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null then raise exception 'POINTS_AUTH_REQUIRED'; end if;
  if p_site is null or p_site !~ '^[a-z0-9_-]{2,64}$' then raise exception 'INVALID_POINT_SITE'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'campaign_id', c.campaign_id, 'title', c.title, 'recipient_name', c.recipient_name,
      'ends_at', c.ends_at,
      'total_points', coalesce((select sum(d.points) from public.ekodi_point_donations d where d.campaign_id=c.campaign_id),0),
      'donor_count', coalesce((select count(distinct d.user_id) from public.ekodi_point_donations d where d.campaign_id=c.campaign_id),0)
    ) order by c.created_at desc),'[]'::jsonb)
    from (select * from public.ekodi_point_donation_campaigns
          where site_id=p_site and enabled
            and (starts_at is null or starts_at<=now())
            and (ends_at is null or ends_at>now())
          order by created_at desc limit 20) c);
end;
$$;

create or replace function public.ekodi_points_my_donate(p_campaign uuid, p_points integer, p_event_key text)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_person uuid;
  v_recent bigint;
begin
  if auth.uid() is null then raise exception 'POINTS_AUTH_REQUIRED'; end if;
  if p_campaign is null or p_points is null or p_points not between 1 and 5000
     or p_event_key is null or p_event_key !~ '^donate:[A-Za-z0-9_-]{8,120}$' then
    raise exception 'INVALID_POINT_DONATION';
  end if;
  v_person := ekodi_points_private.resolve_person_for_auth(auth.uid());
  if v_person is null then raise exception 'POINT_IDENTITY_NOT_LINKED'; end if;
  select coalesce(sum(points),0) into v_recent from public.ekodi_point_donations
    where user_id=v_person and created_at>=now()-interval '30 days';
  if v_recent + p_points > 20000 then
    return jsonb_build_object('donated',false,'reason','MONTHLY_LIMIT');
  end if;
  return ekodi_points_private.donate_points(p_campaign, v_person, p_points, p_event_key);
end;
$$;

revoke all on function public.ekodi_points_open_donation_campaigns(text),
  public.ekodi_points_my_donate(uuid,integer,text) from public, anon, authenticated;
grant execute on function public.ekodi_points_open_donation_campaigns(text),
  public.ekodi_points_my_donate(uuid,integer,text) to authenticated;
comment on function public.ekodi_points_my_donate(uuid,integer,text) is
  'Member converts own activity points into a donation pledge. Non-cash: no payout or tax receipt.';
