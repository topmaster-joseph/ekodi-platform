-- EKODI / MNU Business Alumni / 회원 생년월일·주소 항목 (2026-12-03)
-- 회원이 본인 정보에서 생년월일·주소를 확인·수정하고 항목마다 공개 여부를 고른다. 기본은 비공개.
-- 정회원 명부에는 본인이 공개한 항목만, 회장·총무에게는 관리용으로 전체가 보인다(기존 원칙과 같음).
-- 소유자 결정(2026-12-03 20:47): 이름과 연락처(휴대폰)는 회원 간 필수 공개, 그 밖의 항목은 모두 본인이 선택.
alter table public.mnubiz_alumni_members add column if not exists birth_date date;
alter table public.mnubiz_alumni_members add column if not exists address text not null default '';
alter table public.mnubiz_alumni_members add column if not exists show_birth_date boolean not null default false;
alter table public.mnubiz_alumni_members add column if not exists show_address boolean not null default false;
do $$ begin
  if not exists(select 1 from pg_constraint where conname='mnubiz_alumni_members_birth_date_range') then
    alter table public.mnubiz_alumni_members add constraint mnubiz_alumni_members_birth_date_range
      check (birth_date is null or birth_date between date '1900-01-01' and date '2015-12-31');
  end if;
  if not exists(select 1 from pg_constraint where conname='mnubiz_alumni_members_address_len') then
    alter table public.mnubiz_alumni_members add constraint mnubiz_alumni_members_address_len check (char_length(address)<=200);
  end if;
end $$;
alter table public.mnubiz_alumni_members alter column show_phone set default true;
update public.mnubiz_alumni_members set show_phone=true where not show_phone;

create or replace function public.mnubiz_alumni_row(m public.mnubiz_alumni_members)
returns jsonb language sql immutable set search_path=public,pg_temp as $$
  select jsonb_build_object('id',m.id,'name',m.name,'email',m.email,'phone',m.phone,'company',m.company,
    'position',m.position,'occupation',m.occupation,'region',m.region,'degree',m.degree,'bio',m.bio,
    'birth_date',to_char(m.birth_date,'YYYY-MM-DD'),'address',m.address,
    'show_company',m.show_company,'show_position',m.show_position,'show_occupation',m.show_occupation,
    'show_region',m.show_region,'show_phone',m.show_phone,'show_email',m.show_email,'show_degree',m.show_degree,
    'show_bio',m.show_bio,'show_birth_date',m.show_birth_date,'show_address',m.show_address,
    'grade',m.grade,'officer_role',m.officer_role,'dues_note',m.dues_note,
    'grade_changed_at',m.grade_changed_at,'linked',m.user_id is not null,'profile_confirmed_at',m.profile_confirmed_at)
$$;

create or replace function public.mnubiz_alumni_update_me(p jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); rec public.mnubiz_alumni_members; bd text:=nullif(btrim(p->>'birth_date'),'');
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if bd is not null and bd !~ '^\d{4}-\d{2}-\d{2}$' then raise exception 'INVALID_BIRTH_DATE' using errcode='22023'; end if;
  update public.mnubiz_alumni_members set
    name=coalesce(nullif(btrim(p->>'name'),''),name),
    phone=coalesce(btrim(p->>'phone'),phone), company=coalesce(btrim(p->>'company'),company),
    position=coalesce(btrim(p->>'position'),position), occupation=coalesce(btrim(p->>'occupation'),occupation),
    region=coalesce(btrim(p->>'region'),region), degree=coalesce(btrim(p->>'degree'),degree), bio=coalesce(btrim(p->>'bio'),bio),
    address=coalesce(btrim(p->>'address'),address),
    birth_date=case when p ? 'birth_date' then bd::date else birth_date end,
    show_company=coalesce((p->>'show_company')::boolean,show_company), show_position=coalesce((p->>'show_position')::boolean,show_position),
    show_occupation=coalesce((p->>'show_occupation')::boolean,show_occupation), show_region=coalesce((p->>'show_region')::boolean,show_region),
    show_phone=true, show_email=coalesce((p->>'show_email')::boolean,show_email),
    show_degree=coalesce((p->>'show_degree')::boolean,show_degree), show_bio=coalesce((p->>'show_bio')::boolean,show_bio),
    show_birth_date=coalesce((p->>'show_birth_date')::boolean,show_birth_date), show_address=coalesce((p->>'show_address')::boolean,show_address),
    profile_confirmed_at=now(), updated_at=now()
  where user_id=uid returning * into rec;
  if not found then raise exception 'MEMBER_NOT_LINKED' using errcode='42501'; end if;
  return jsonb_build_object('ok',true,'member',public.mnubiz_alumni_row(rec));
end $$;

create or replace function public.mnubiz_alumni_directory()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); officer boolean:=public.mnubiz_alumni_is_officer();
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if officer then
    return jsonb_build_object('ok',true,'scope','officer','members',coalesce((select jsonb_agg(public.mnubiz_alumni_row(m) order by m.name) from public.mnubiz_alumni_members m where not m.is_system),'[]'::jsonb));
  end if;
  if not exists(select 1 from public.mnubiz_alumni_members where user_id=uid and grade='regular') then
    raise exception 'REGULAR_MEMBER_REQUIRED' using errcode='42501';
  end if;
  return jsonb_build_object('ok',true,'scope','regular','members',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
    'id',m.id,'name',m.name,'grade',m.grade,'officer_role',m.officer_role,
    'company',case when m.show_company then m.company end,'position',case when m.show_position then m.position end,
    'occupation',case when m.show_occupation then m.occupation end,'region',case when m.show_region then m.region end,
    'phone',m.phone,'email',case when m.show_email then m.email end,
    'degree',case when m.show_degree then m.degree end,'bio',case when m.show_bio then m.bio end,
    'birth_date',case when m.show_birth_date then to_char(m.birth_date,'YYYY-MM-DD') end,
    'address',case when m.show_address then m.address end)) order by m.name)
    from public.mnubiz_alumni_members m where not m.is_system),'[]'::jsonb));
end $$;

revoke all on function public.mnubiz_alumni_row(public.mnubiz_alumni_members) from public, anon, authenticated, service_role;
revoke all on function public.mnubiz_alumni_update_me(jsonb) from public, anon;
grant execute on function public.mnubiz_alumni_update_me(jsonb) to authenticated;
revoke all on function public.mnubiz_alumni_directory() from public, anon;
grant execute on function public.mnubiz_alumni_directory() to authenticated;
