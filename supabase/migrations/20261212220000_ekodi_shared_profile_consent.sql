-- EKODI / 헌법 3A-3 (v1.27.13, 2026-12-12) 통합인증 = 에코디 ID만, 추가정보는 동의 기반 공유
-- * 공통 프로필(ekodi_person_profiles)은 본인만 읽고 고친다. 어떤 사이트도 직접 읽지 못한다.
-- * 사이트는 본인이 그 사이트·그 항목에 동의한 값만 받는다(ekodi_profile_share_consents).
-- * 동의는 철회할 때까지 유지되고, 본인이 공통 프로필을 고치면 동의한 항목만 그 사이트에 반영된다.
-- * 철회하면 이후 반영이 즉시 멈춘다. 이미 사이트에 있는 정보는 그 사이트 회원정보로 남고 그 사이트에서 고치거나 지울 수 있다.
-- * 동의 화면 고지 5항목(개인정보 보호법 제17조②): 제공받는 자·목적·항목·보유기간·거부권과 불이익.
-- * 민감정보·고유식별정보·주민등록번호는 이 공유 대상에 없다. 관리자 역할도 본인의 선택을 우회하지 못한다.
-- 1차 시범 사이트: 국립목포대학교 경영동문회(mnubiz).

create table if not exists public.ekodi_person_profiles (
  person_id uuid primary key references public.people(id) on delete cascade,
  name text not null default '' check (char_length(name)<=40),
  phone text not null default '' check (phone='' or phone ~ '^01[016789]-?[0-9]{3,4}-?[0-9]{4}$'),
  birth_date date check (birth_date is null or birth_date between date '1900-01-01' and current_date),
  address text not null default '' check (char_length(address)<=200),
  region text not null default '' check (char_length(region)<=60),
  occupation text not null default '' check (char_length(occupation)<=60),
  company text not null default '' check (char_length(company)<=80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.ekodi_person_profiles enable row level security;
revoke all on public.ekodi_person_profiles from anon, authenticated, service_role;

-- 사이트별 고지 내용(운영주체가 다르면 서로 제3자). 허용 항목 밖은 동의 자체가 거부된다.
create table if not exists public.ekodi_profile_share_sites (
  site_key text primary key check (site_key ~ '^[a-z0-9-]{2,40}$'),
  recipient text not null,
  purpose text not null,
  retention text not null,
  refusal_notice text not null,
  allowed_fields text[] not null,
  notice_version text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.ekodi_profile_share_sites enable row level security;
revoke all on public.ekodi_profile_share_sites from anon, authenticated, service_role;

insert into public.ekodi_profile_share_sites(site_key,recipient,purpose,retention,refusal_notice,allowed_fields,notice_version)
values('mnubiz','국립목포대학교 경영동문회(회장·총무)','동문회 회원 등록·본인 확인, 회원 명단 관리, 모임·회비 안내',
  '동문회 탈퇴 또는 동의 철회 시까지(철회하면 이후 공통 프로필 반영이 멈추며, 동문회에 남은 정보는 회원 정보에서 직접 고치거나 삭제를 요청할 수 있습니다)',
  '동의하지 않아도 에코디 로그인과 무료 이용에는 불이익이 없습니다. 다만 동문회 가입에 필요한 이름·휴대폰은 직접 입력해야 합니다.',
  array['name','phone','birth_date','address','region','occupation','company'],'mnubiz-2026-12-12')
on conflict (site_key) do update set recipient=excluded.recipient, purpose=excluded.purpose, retention=excluded.retention,
  refusal_notice=excluded.refusal_notice, allowed_fields=excluded.allowed_fields, notice_version=excluded.notice_version, updated_at=now();

create table if not exists public.ekodi_profile_share_consents (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references public.people(id) on delete cascade,
  site_key text not null references public.ekodi_profile_share_sites(site_key),
  field text not null check (field in ('name','phone','birth_date','address','region','occupation','company')),
  notice_version text not null,
  granted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create unique index if not exists ekodi_profile_share_consents_active_uq
  on public.ekodi_profile_share_consents(person_id,site_key,field) where withdrawn_at is null;
alter table public.ekodi_profile_share_consents enable row level security;
revoke all on public.ekodi_profile_share_consents from anon, authenticated, service_role;

create table if not exists public.ekodi_profile_share_log (
  id bigint generated always as identity primary key,
  person_id uuid not null references public.people(id) on delete cascade,
  site_key text not null,
  action text not null check (action in ('grant','withdraw','sync')),
  fields text[] not null default '{}',
  notice_version text,
  created_at timestamptz not null default now()
);
alter table public.ekodi_profile_share_log enable row level security;
revoke all on public.ekodi_profile_share_log from anon, authenticated, service_role;

create or replace function public.ekodi_profile_person()
returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
declare pid uuid;
begin
  if (select auth.uid()) is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  select public.current_person_id() into pid;
  if pid is null then raise exception 'PERSON_REQUIRED' using errcode='42501'; end if;
  return pid;
end $$;

create or replace function public.ekodi_profile_json(p public.ekodi_person_profiles)
returns jsonb language sql immutable set search_path=public,pg_temp as $$
  select jsonb_build_object('name',coalesce(p.name,''),'phone',coalesce(p.phone,''),'birth_date',to_char(p.birth_date,'YYYY-MM-DD'),
    'address',coalesce(p.address,''),'region',coalesce(p.region,''),'occupation',coalesce(p.occupation,''),'company',coalesce(p.company,''))
$$;

-- 동의한 항목만 사이트 회원정보에 반영한다(사이트별 어댑터). 지금은 경영동문회만.
create or replace function public.ekodi_profile_sync_site(p_person uuid, p_site text)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare prof public.ekodi_person_profiles; f text[]; n integer:=0; digits text;
begin
  select * into prof from public.ekodi_person_profiles where person_id=p_person;
  if not found then return 0; end if;
  select coalesce(array_agg(c.field),'{}') into f from public.ekodi_profile_share_consents c
    where c.person_id=p_person and c.site_key=p_site and c.withdrawn_at is null;
  if cardinality(f)=0 then return 0; end if;
  if p_site='mnubiz' then
    digits:=regexp_replace(prof.phone,'\D','','g');
    update public.mnubiz_alumni_members m set
      name=case when 'name'=any(f) and btrim(prof.name)<>'' then btrim(prof.name) else m.name end,
      phone=case when 'phone'=any(f) and digits<>'' then regexp_replace(digits,'^(\d{3})(\d{3,4})(\d{4})$','\1-\2-\3') else m.phone end,
      birth_date=case when 'birth_date'=any(f) and prof.birth_date is not null and prof.birth_date<=date '2015-12-31' then prof.birth_date else m.birth_date end,
      address=case when 'address'=any(f) and prof.address<>'' then prof.address else m.address end,
      region=case when 'region'=any(f) and prof.region<>'' then prof.region else m.region end,
      occupation=case when 'occupation'=any(f) and prof.occupation<>'' then prof.occupation else m.occupation end,
      company=case when 'company'=any(f) and prof.company<>'' then prof.company else m.company end,
      updated_at=now()
    where m.user_id in (select li.auth_user_id from public.login_identities li where li.person_id=p_person and li.status='active');
    get diagnostics n=row_count;
  end if;
  if n>0 then insert into public.ekodi_profile_share_log(person_id,site_key,action,fields) values(p_person,p_site,'sync',f); end if;
  return n;
end $$;

create or replace function public.ekodi_profile_me()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare pid uuid:=public.ekodi_profile_person(); prof public.ekodi_person_profiles;
begin
  select * into prof from public.ekodi_person_profiles where person_id=pid;
  return jsonb_build_object('ok',true,'profile',case when prof.person_id is null then null else public.ekodi_profile_json(prof) end,
    'consents',coalesce((select jsonb_object_agg(s.site_key,s.fields) from (
      select c.site_key, jsonb_agg(c.field order by c.field) fields from public.ekodi_profile_share_consents c
      where c.person_id=pid and c.withdrawn_at is null group by c.site_key) s),'{}'::jsonb));
end $$;

-- 본인 공통 프로필 저장. 동의가 살아 있는 사이트에만, 동의한 항목만 반영한다.
create or replace function public.ekodi_profile_save(p jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid:=public.ekodi_profile_person(); prof public.ekodi_person_profiles; s text; digits text;
begin
  digits:=regexp_replace(coalesce(p->>'phone',''),'\D','','g');
  if digits<>'' and digits !~ '^01[016789][0-9]{7,8}$' then raise exception 'PHONE_INVALID' using errcode='22023'; end if;
  insert into public.ekodi_person_profiles(person_id) values(pid) on conflict (person_id) do nothing;
  update public.ekodi_person_profiles set
    name=case when p ? 'name' then left(btrim(coalesce(p->>'name','')),40) else name end,
    phone=case when p ? 'phone' then case when digits='' then '' else regexp_replace(digits,'^(\d{3})(\d{3,4})(\d{4})$','\1-\2-\3') end else phone end,
    birth_date=case when p ? 'birth_date' then nullif(p->>'birth_date','')::date else birth_date end,
    address=case when p ? 'address' then left(btrim(coalesce(p->>'address','')),200) else address end,
    region=case when p ? 'region' then left(btrim(coalesce(p->>'region','')),60) else region end,
    occupation=case when p ? 'occupation' then left(btrim(coalesce(p->>'occupation','')),60) else occupation end,
    company=case when p ? 'company' then left(btrim(coalesce(p->>'company','')),80) else company end,
    updated_at=now()
  where person_id=pid returning * into prof;
  for s in select distinct c.site_key from public.ekodi_profile_share_consents c where c.person_id=pid and c.withdrawn_at is null loop
    perform public.ekodi_profile_sync_site(pid,s);
  end loop;
  return jsonb_build_object('ok',true,'profile',public.ekodi_profile_json(prof));
end $$;

-- 동의 화면: 고지 5항목 + 본인 공통 프로필 값 + 현재 동의 항목.
create or replace function public.ekodi_profile_share_notice(p_site text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare pid uuid:=public.ekodi_profile_person(); site public.ekodi_profile_share_sites; prof public.ekodi_person_profiles;
begin
  select * into site from public.ekodi_profile_share_sites where site_key=p_site and enabled;
  if not found then raise exception 'SITE_NOT_SHARING' using errcode='22023'; end if;
  select * into prof from public.ekodi_person_profiles where person_id=pid;
  return jsonb_build_object('ok',true,'site',site.site_key,'recipient',site.recipient,'purpose',site.purpose,
    'items',to_jsonb(site.allowed_fields),'retention',site.retention,'refusal',site.refusal_notice,'notice_version',site.notice_version,
    'profile',case when prof.person_id is null then null else public.ekodi_profile_json(prof) end,
    'consented',coalesce((select jsonb_agg(c.field order by c.field) from public.ekodi_profile_share_consents c
      where c.person_id=pid and c.site_key=site.site_key and c.withdrawn_at is null),'[]'::jsonb));
end $$;

-- 동의 항목을 정확히 p_fields로 맞춘다(새 항목 동의, 빠진 항목 철회). 빈 배열이면 전부 철회.
create or replace function public.ekodi_profile_consent(p_site text, p_fields text[], p_notice_version text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare pid uuid:=public.ekodi_profile_person(); site public.ekodi_profile_share_sites; want text[]; added text[]; removed text[]; synced integer:=0;
begin
  select * into site from public.ekodi_profile_share_sites where site_key=p_site and enabled;
  if not found then raise exception 'SITE_NOT_SHARING' using errcode='22023'; end if;
  want:=coalesce((select array_agg(distinct x) from unnest(coalesce(p_fields,'{}')) x),'{}');
  if not want <@ site.allowed_fields then raise exception 'FIELD_NOT_ALLOWED' using errcode='22023'; end if;
  if cardinality(want)>0 and p_notice_version is distinct from site.notice_version then raise exception 'NOTICE_OUTDATED' using errcode='22023'; end if;
  with w as (update public.ekodi_profile_share_consents set withdrawn_at=now()
    where person_id=pid and site_key=p_site and withdrawn_at is null and not (field=any(want)) returning field)
  select coalesce(array_agg(field),'{}') into removed from w;
  with g as (insert into public.ekodi_profile_share_consents(person_id,site_key,field,notice_version)
    select pid,p_site,x,site.notice_version from unnest(want) x
    where not exists(select 1 from public.ekodi_profile_share_consents c where c.person_id=pid and c.site_key=p_site and c.field=x and c.withdrawn_at is null)
    returning field)
  select coalesce(array_agg(field),'{}') into added from g;
  if cardinality(added)>0 then insert into public.ekodi_profile_share_log(person_id,site_key,action,fields,notice_version) values(pid,p_site,'grant',added,site.notice_version); end if;
  if cardinality(removed)>0 then insert into public.ekodi_profile_share_log(person_id,site_key,action,fields,notice_version) values(pid,p_site,'withdraw',removed,site.notice_version); end if;
  if cardinality(want)>0 then synced:=public.ekodi_profile_sync_site(pid,p_site); end if;
  return jsonb_build_object('ok',true,'site',p_site,'consented',to_jsonb(want),'added',to_jsonb(added),'removed',to_jsonb(removed),'synced',synced);
end $$;

revoke all on function public.ekodi_profile_person() from public, anon, authenticated, service_role;
revoke all on function public.ekodi_profile_json(public.ekodi_person_profiles) from public, anon, authenticated, service_role;
revoke all on function public.ekodi_profile_sync_site(uuid,text) from public, anon, authenticated, service_role;
revoke all on function public.ekodi_profile_me() from public, anon;
revoke all on function public.ekodi_profile_save(jsonb) from public, anon;
revoke all on function public.ekodi_profile_share_notice(text) from public, anon;
revoke all on function public.ekodi_profile_consent(text,text[],text) from public, anon;
grant execute on function public.ekodi_profile_me() to authenticated;
grant execute on function public.ekodi_profile_save(jsonb) to authenticated;
grant execute on function public.ekodi_profile_share_notice(text) to authenticated;
grant execute on function public.ekodi_profile_consent(text,text[],text) to authenticated;
