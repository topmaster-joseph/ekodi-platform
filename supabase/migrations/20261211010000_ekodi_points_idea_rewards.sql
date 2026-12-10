-- EKODI 개선 아이디어 반영 보상 (2026-12-11).
-- Owner decisions recorded in chat on 2026-12-10/11:
--   * tiered reward: small 100 P, medium 300 P, large 1000 P per adopted idea;
--   * a single super-admin confirmation pays it (exception to the second-approver
--     rule, which still applies to every other economic change).
-- Safety:
--   * only ideas sent while logged in are rewardable: the backend verified the
--     Supabase access JWT at submission time and passes that auth user id here;
--     the person is resolved with resolve_person_for_auth (never by email);
--   * one reward per idea (ledger unique event_key 'idea:<feedback id>');
--   * at most 10 idea rewards per person per 30 days;
--   * every award is appended to the tamper-evident admin audit chain.

insert into public.ekodi_point_sites(site_id,display_name,enabled,daily_cap)
values('ekodi','에코디 공통',true,1000)
on conflict(site_id) do nothing;

create or replace function public.ekodi_points_admin_award_idea(
  p_actor text, p_auth_user uuid, p_feedback text, p_tier text, p_note text default null
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor text := ekodi_points_private.assert_admin_actor(p_actor);
  v_person uuid;
  v_points integer;
  v_key text;
  v_recent integer;
  v_balance bigint;
  v_ledger bigint;
begin
  if p_feedback is null or p_feedback !~ '^fb_[A-Za-z0-9_-]{6,60}$' then raise exception 'INVALID_ADMIN_IDEA'; end if;
  if p_note is not null and length(p_note)>500 then raise exception 'INVALID_ADMIN_IDEA'; end if;
  v_points := case p_tier when 'small' then 100 when 'medium' then 300 when 'large' then 1000 else null end;
  if v_points is null then raise exception 'INVALID_ADMIN_IDEA'; end if;
  if p_auth_user is null then raise exception 'POINT_IDENTITY_NOT_LINKED'; end if;
  v_person := ekodi_points_private.resolve_person_for_auth(p_auth_user);
  if v_person is null then raise exception 'POINT_IDENTITY_NOT_LINKED'; end if;
  if not exists(select 1 from public.ekodi_point_sites where site_id='ekodi' and enabled) then
    raise exception 'POINT_SITE_DISABLED';
  end if;
  v_key := 'idea:'||p_feedback;
  perform pg_advisory_xact_lock(hashtextextended('ekodi:'||v_person::text, 0));
  insert into public.ekodi_point_wallets(site_id,user_id) values('ekodi',v_person)
    on conflict(site_id,user_id) do nothing;
  select id into v_ledger from public.ekodi_point_ledger
    where site_id='ekodi' and user_id=v_person and event_key=v_key;
  if found then
    select balance into v_balance from public.ekodi_point_wallets where site_id='ekodi' and user_id=v_person;
    return jsonb_build_object('awarded',false,'reason','DUPLICATE','ledger_id',v_ledger,'balance',v_balance);
  end if;
  if exists(select 1 from public.ekodi_point_ledger where event_key=v_key) then
    raise exception 'POINT_IDEA_ALREADY_REWARDED';
  end if;
  select count(*) into v_recent from public.ekodi_point_ledger
    where user_id=v_person and rule_id='idea_reward' and created_at>=now()-interval '30 days';
  if v_recent>=10 then raise exception 'POINT_IDEA_REWARD_LIMIT'; end if;
  insert into public.ekodi_point_ledger(site_id,user_id,amount,event_kind,rule_id,event_key,metadata)
    values('ekodi',v_person,v_points,'earn','idea_reward',v_key,
      jsonb_build_object('feedback',p_feedback,'tier',p_tier,'actor',v_actor,'note',coalesce(p_note,'')))
    returning id into v_ledger;
  update public.ekodi_point_wallets set balance=balance+v_points,updated_at=now()
    where site_id='ekodi' and user_id=v_person returning balance into v_balance;
  perform ekodi_points_private.admin_audit_append(v_actor,'idea_reward',null,
    jsonb_build_object('feedback',p_feedback,'tier',p_tier,'points',v_points,'person',v_person,'ledger_id',v_ledger));
  return jsonb_build_object('awarded',true,'points',v_points,'ledger_id',v_ledger,'balance',v_balance);
end;
$$;

revoke all on function public.ekodi_points_admin_award_idea(text,uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.ekodi_points_admin_award_idea(text,uuid,text,text,text) to service_role;
