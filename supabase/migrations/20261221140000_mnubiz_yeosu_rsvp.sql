-- Event-scoped RSVP linked to the existing alumni roster. No direct Data API access.
create table if not exists public.mnubiz_event_rsvp (
  event_key text not null check (event_key = 'yeosu-2027'),
  member_id uuid not null references public.mnubiz_alumni_members(id) on delete cascade,
  choice text not null check (choice in ('full','partial','declined')),
  days integer not null check ((choice='full' and days=7) or (choice='partial' and days between 1 and 7) or (choice='declined' and days=0)),
  updated_at timestamptz not null default now(),
  primary key (event_key,member_id)
);
alter table public.mnubiz_event_rsvp enable row level security;
revoke all on table public.mnubiz_event_rsvp from public,anon,authenticated,service_role;

create or replace function public.mnubiz_yeosu_rsvp_me()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid := (select auth.uid()); m public.mnubiz_alumni_members; response jsonb;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  select * into m from public.mnubiz_alumni_members where user_id=uid and not is_system;
  if m.id is not null then
    select jsonb_build_object('choice',r.choice,'days',r.days,'updated_at',r.updated_at) into response
      from public.mnubiz_event_rsvp r where r.event_key='yeosu-2027' and r.member_id=m.id;
  end if;
  return jsonb_build_object('allowed',m.id is not null,'name',m.name,'response',response,
    'officer',public.mnubiz_alumni_is_officer(),'closed',now()>=timestamptz '2026-12-25 00:00:00+09');
end $$;

create or replace function public.mnubiz_yeosu_rsvp_save(p_choice text,p_days integer)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid := (select auth.uid()); mid uuid; member_name text; saved_at timestamptz;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if clock_timestamp()>=timestamptz '2026-12-25 00:00:00+09' then raise exception 'RSVP_CLOSED' using errcode='22023'; end if;
  select id,name into mid,member_name from public.mnubiz_alumni_members where user_id=uid and not is_system;
  if mid is null then raise exception 'MEMBER_REQUIRED' using errcode='42501'; end if;
  if p_choice is null or p_days is null or not ((p_choice='full' and p_days=7) or (p_choice='partial' and p_days between 1 and 7) or (p_choice='declined' and p_days=0)) then
    raise exception 'INVALID_RESPONSE' using errcode='22023';
  end if;
  insert into public.mnubiz_event_rsvp(event_key,member_id,choice,days)
    values('yeosu-2027',mid,p_choice,p_days)
    on conflict(event_key,member_id) do update set choice=excluded.choice,days=excluded.days,updated_at=now()
    returning updated_at into saved_at;
  return jsonb_build_object('allowed',true,'name',member_name,'response',jsonb_build_object('choice',p_choice,'days',p_days,'updated_at',saved_at),'officer',public.mnubiz_alumni_is_officer(),'closed',false);
end $$;

create or replace function public.mnubiz_yeosu_rsvp_admin()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if (select auth.uid()) is null or not public.mnubiz_alumni_is_officer() then raise exception 'OFFICER_REQUIRED' using errcode='42501'; end if;
  return jsonb_build_object('members',coalesce((
    select jsonb_agg(jsonb_build_object('name',m.name,'linked',m.user_id is not null,'choice',coalesce(r.choice,'pending'),'days',coalesce(r.days,0)) order by m.name,m.id)
    from public.mnubiz_alumni_members m left join public.mnubiz_event_rsvp r on r.member_id=m.id and r.event_key='yeosu-2027'
    where not m.is_system
  ),'[]'::jsonb));
end $$;
revoke all on function public.mnubiz_yeosu_rsvp_me() from public,anon,authenticated,service_role;
revoke all on function public.mnubiz_yeosu_rsvp_save(text,integer) from public,anon,authenticated,service_role;
revoke all on function public.mnubiz_yeosu_rsvp_admin() from public,anon,authenticated,service_role;
grant execute on function public.mnubiz_yeosu_rsvp_me() to authenticated;
grant execute on function public.mnubiz_yeosu_rsvp_save(text,integer) to authenticated;
grant execute on function public.mnubiz_yeosu_rsvp_admin() to authenticated;
