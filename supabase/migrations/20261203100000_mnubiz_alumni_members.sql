-- EKODI / 국립목포대학교 경영동문회 / member roster, grades and per-field visibility
-- Rules (owner instruction 2026-12-03):
--  * 회장·총무(officer) and platform admins review dues and switch 정회원(regular) / 준회원(associate).
--  * 준회원 can see only their own record; 정회원 see other members' disclosed fields.
--  * Name is always disclosed; every other field is private until the member opts in.
--  * No member data lives in this repository; the roster is entered by officers at runtime.
create table if not exists public.mnubiz_alumni_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  email text check (email is null or (char_length(email)<=200 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  phone text not null default '' check (char_length(phone)<=30),
  company text not null default '' check (char_length(company)<=80),
  position text not null default '' check (char_length(position)<=60),
  occupation text not null default '' check (char_length(occupation)<=60),
  region text not null default '' check (char_length(region)<=60),
  degree text not null default '' check (char_length(degree)<=80),
  bio text not null default '' check (char_length(bio)<=500),
  show_company boolean not null default false,
  show_position boolean not null default false,
  show_occupation boolean not null default false,
  show_region boolean not null default false,
  show_phone boolean not null default false,
  show_email boolean not null default false,
  show_degree boolean not null default false,
  show_bio boolean not null default false,
  grade text not null default 'associate' check (grade in ('associate','regular')),
  officer_role text check (officer_role is null or officer_role in ('president','secretary')),
  dues_note text not null default '' check (char_length(dues_note)<=200),
  grade_changed_at timestamptz,
  grade_changed_by uuid references auth.users(id) on delete set null,
  profile_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists mnubiz_alumni_members_email_uq on public.mnubiz_alumni_members (lower(email)) where email is not null;
alter table public.mnubiz_alumni_members enable row level security;
-- Direct table access is closed; every read/write goes through the checked functions below.
revoke all on public.mnubiz_alumni_members from anon, authenticated, service_role;

create or replace function public.mnubiz_alumni_is_officer()
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce((select auth.uid()) is not null and (
    exists(select 1 from public.profiles p where p.user_id=(select auth.uid()) and p.platform_admin=true)
    or exists(select 1 from public.mnubiz_alumni_members m where m.user_id=(select auth.uid()) and m.officer_role is not null)
  ),false)
$$;

create or replace function public.mnubiz_alumni_row(m public.mnubiz_alumni_members)
returns jsonb language sql immutable set search_path=public,pg_temp as $$
  select jsonb_build_object('id',m.id,'name',m.name,'email',m.email,'phone',m.phone,'company',m.company,
    'position',m.position,'occupation',m.occupation,'region',m.region,'degree',m.degree,'bio',m.bio,
    'show_company',m.show_company,'show_position',m.show_position,'show_occupation',m.show_occupation,
    'show_region',m.show_region,'show_phone',m.show_phone,'show_email',m.show_email,'show_degree',m.show_degree,
    'show_bio',m.show_bio,'grade',m.grade,'officer_role',m.officer_role,'dues_note',m.dues_note,
    'grade_changed_at',m.grade_changed_at,'linked',m.user_id is not null,'profile_confirmed_at',m.profile_confirmed_at)
$$;

-- Returns the caller's own record, linking it on first login when the verified login email matches the roster email.
create or replace function public.mnubiz_alumni_me()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); mail text; rec public.mnubiz_alumni_members;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  select * into rec from public.mnubiz_alumni_members where user_id=uid;
  if not found then
    select lower(u.email) into mail from auth.users u where u.id=uid and u.email_confirmed_at is not null;
    if mail is not null then
      update public.mnubiz_alumni_members set user_id=uid, updated_at=now()
        where user_id is null and lower(email)=mail returning * into rec;
    end if;
  end if;
  return jsonb_build_object('ok',true,'member',case when rec.id is null then null else public.mnubiz_alumni_row(rec) end,
    'officer',public.mnubiz_alumni_is_officer());
end $$;

create or replace function public.mnubiz_alumni_update_me(p jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); rec public.mnubiz_alumni_members;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  update public.mnubiz_alumni_members set
    name=coalesce(nullif(btrim(p->>'name'),''),name),
    phone=coalesce(btrim(p->>'phone'),phone), company=coalesce(btrim(p->>'company'),company),
    position=coalesce(btrim(p->>'position'),position), occupation=coalesce(btrim(p->>'occupation'),occupation),
    region=coalesce(btrim(p->>'region'),region), degree=coalesce(btrim(p->>'degree'),degree), bio=coalesce(btrim(p->>'bio'),bio),
    show_company=coalesce((p->>'show_company')::boolean,show_company), show_position=coalesce((p->>'show_position')::boolean,show_position),
    show_occupation=coalesce((p->>'show_occupation')::boolean,show_occupation), show_region=coalesce((p->>'show_region')::boolean,show_region),
    show_phone=coalesce((p->>'show_phone')::boolean,show_phone), show_email=coalesce((p->>'show_email')::boolean,show_email),
    show_degree=coalesce((p->>'show_degree')::boolean,show_degree), show_bio=coalesce((p->>'show_bio')::boolean,show_bio),
    profile_confirmed_at=now(), updated_at=now()
  where user_id=uid returning * into rec;
  if not found then raise exception 'MEMBER_NOT_LINKED' using errcode='42501'; end if;
  return jsonb_build_object('ok',true,'member',public.mnubiz_alumni_row(rec));
end $$;

-- 정회원: name + only the fields each member chose to disclose. Officers: full roster for administration.
-- 준회원 and unlinked users: refused (they see only their own record via mnubiz_alumni_me).
create or replace function public.mnubiz_alumni_directory()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); officer boolean:=public.mnubiz_alumni_is_officer();
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if officer then
    return jsonb_build_object('ok',true,'scope','officer','members',coalesce((select jsonb_agg(public.mnubiz_alumni_row(m) order by m.name) from public.mnubiz_alumni_members m),'[]'::jsonb));
  end if;
  if not exists(select 1 from public.mnubiz_alumni_members where user_id=uid and grade='regular') then
    raise exception 'REGULAR_MEMBER_REQUIRED' using errcode='42501';
  end if;
  return jsonb_build_object('ok',true,'scope','regular','members',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',m.id,'name',m.name,'grade',m.grade,'officer_role',m.officer_role,
    'company',case when m.show_company then m.company end,'position',case when m.show_position then m.position end,
    'occupation',case when m.show_occupation then m.occupation end,'region',case when m.show_region then m.region end,
    'phone',case when m.show_phone then m.phone end,'email',case when m.show_email then m.email end,
    'degree',case when m.show_degree then m.degree end,'bio',case when m.show_bio then m.bio end)) order by m.name)
    from public.mnubiz_alumni_members m),'[]'::jsonb));
end $$;

create or replace function public.mnubiz_alumni_admin_set_grade(p_id uuid, p_grade text, p_note text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare rec public.mnubiz_alumni_members;
begin
  if not public.mnubiz_alumni_is_officer() then raise exception 'OFFICER_REQUIRED' using errcode='42501'; end if;
  if p_grade not in ('associate','regular') then raise exception 'INVALID_GRADE' using errcode='22023'; end if;
  if char_length(btrim(coalesce(p_note,'')))<2 then raise exception 'DUES_NOTE_REQUIRED' using errcode='22023'; end if;
  update public.mnubiz_alumni_members set grade=p_grade, dues_note=left(btrim(p_note),200), grade_changed_at=now(),
    grade_changed_by=(select auth.uid()), updated_at=now() where id=p_id returning * into rec;
  if not found then raise exception 'MEMBER_NOT_FOUND' using errcode='22023'; end if;
  return jsonb_build_object('ok',true,'member',public.mnubiz_alumni_row(rec));
end $$;

create or replace function public.mnubiz_alumni_admin_upsert(p jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare rec public.mnubiz_alumni_members; mid uuid:=nullif(p->>'id','')::uuid; mail text:=nullif(lower(btrim(p->>'email')),'');
begin
  if not public.mnubiz_alumni_is_officer() then raise exception 'OFFICER_REQUIRED' using errcode='42501'; end if;
  if mid is null then
    insert into public.mnubiz_alumni_members(name,email,phone,company,position,occupation,region,degree)
    values(btrim(p->>'name'),mail,coalesce(btrim(p->>'phone'),''),coalesce(btrim(p->>'company'),''),coalesce(btrim(p->>'position'),''),
      coalesce(btrim(p->>'occupation'),''),coalesce(btrim(p->>'region'),''),coalesce(btrim(p->>'degree'),'')) returning * into rec;
  else
    update public.mnubiz_alumni_members set name=coalesce(nullif(btrim(p->>'name'),''),name),
      email=case when p ? 'email' then mail else email end,
      phone=coalesce(btrim(p->>'phone'),phone), updated_at=now()
    where id=mid returning * into rec;
    if not found then raise exception 'MEMBER_NOT_FOUND' using errcode='22023'; end if;
  end if;
  return jsonb_build_object('ok',true,'member',public.mnubiz_alumni_row(rec));
end $$;

revoke all on function public.mnubiz_alumni_is_officer() from public, anon, authenticated, service_role;
revoke all on function public.mnubiz_alumni_row(public.mnubiz_alumni_members) from public, anon, authenticated, service_role;
revoke all on function public.mnubiz_alumni_me() from public, anon;
revoke all on function public.mnubiz_alumni_update_me(jsonb) from public, anon;
revoke all on function public.mnubiz_alumni_directory() from public, anon;
revoke all on function public.mnubiz_alumni_admin_set_grade(uuid,text,text) from public, anon;
revoke all on function public.mnubiz_alumni_admin_upsert(jsonb) from public, anon;
grant execute on function public.mnubiz_alumni_me() to authenticated;
grant execute on function public.mnubiz_alumni_update_me(jsonb) to authenticated;
grant execute on function public.mnubiz_alumni_directory() to authenticated;
grant execute on function public.mnubiz_alumni_admin_set_grade(uuid,text,text) to authenticated;
grant execute on function public.mnubiz_alumni_admin_upsert(jsonb) to authenticated;
