-- EKODI / 국립목포대학교 경영동문회 / 회원공간
--  * 동문 네트워크: 로그인한 계정만 조회, 상호와 업종·업태만 저장·표시(이름·연락처 없음).
--  * 회원명부: 로그인 + 추가 인증(총무가 회원에게 전달하는 회원 인증코드). 테이블은 직접 조회 불가,
--    security definer 함수만 인증코드 해시(bcrypt)를 검증한 뒤 명부를 돌려준다. 실패는 15분 5회·하루 15회로 제한.
--  * 인증코드 원문은 저장소·로그에 남기지 않는다(해시는 운영 SQL로 별도 설정).
-- 근거: 경영동문회운영세부규칙(지도교수 윤철호 · 회장 임동섭 · 총무 정찬균), 경영동문회회칙(안),
--       2026_MNU_성과발표회_및_학술회의_전체일정(제주, 2026.8.17~19) 참여자.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.mnubiz_alumni_business (
  id uuid primary key default gen_random_uuid(),
  sort_order integer not null default 100,
  business_name text not null unique check (char_length(business_name) between 1 and 60),
  business_type text not null default '' check (char_length(business_type)<=80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mnubiz_alumni_business enable row level security;
revoke all on public.mnubiz_alumni_business from anon, authenticated;
grant select on public.mnubiz_alumni_business to authenticated;
drop policy if exists mnubiz_alumni_business_read on public.mnubiz_alumni_business;
create policy mnubiz_alumni_business_read on public.mnubiz_alumni_business for select to authenticated using (true);

create table if not exists public.mnubiz_alumni_roster (
  id uuid primary key default gen_random_uuid(),
  sort_order integer not null default 100,
  name text not null unique check (char_length(name) between 1 and 40),
  role_label text not null check (role_label in ('지도교수','동문회 회장','동문회 총무','회원')),
  title text not null default '' check (char_length(title)<=60),
  events text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mnubiz_alumni_roster enable row level security;
revoke all on public.mnubiz_alumni_roster from anon, authenticated, service_role;

create table if not exists public.mnubiz_roster_access (
  id integer primary key default 1 check (id=1),
  code_hash text,
  updated_at timestamptz not null default now()
);
alter table public.mnubiz_roster_access enable row level security;
revoke all on public.mnubiz_roster_access from anon, authenticated, service_role;
insert into public.mnubiz_roster_access(id) values (1) on conflict (id) do nothing;

create table if not exists public.mnubiz_roster_attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  ok boolean not null,
  attempted_at timestamptz not null default now()
);
create index if not exists mnubiz_roster_attempts_user_idx on public.mnubiz_roster_attempts(user_id,attempted_at desc);
alter table public.mnubiz_roster_attempts enable row level security;
revoke all on public.mnubiz_roster_attempts from anon, authenticated, service_role;

create or replace function public.mnubiz_roster_unlock(p_code text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  uid uuid := auth.uid();
  stored text;
  v_ok boolean;
begin
  if uid is null then raise exception 'login_required' using errcode='28000'; end if;
  if (select count(*) from public.mnubiz_roster_attempts a where a.user_id=uid and not a.ok and a.attempted_at>now()-interval '15 minutes')>=5
     or (select count(*) from public.mnubiz_roster_attempts a where a.user_id=uid and not a.ok and a.attempted_at>now()-interval '1 day')>=15 then
    raise exception 'too_many_attempts' using errcode='P0001';
  end if;
  select r.code_hash into stored from public.mnubiz_roster_access r where r.id=1;
  if stored is null then raise exception 'not_configured' using errcode='P0001'; end if;
  v_ok := coalesce(length(p_code) between 4 and 64, false) and extensions.crypt(p_code, stored)=stored;
  insert into public.mnubiz_roster_attempts(user_id,ok) values (uid,v_ok);
  if not v_ok then return jsonb_build_object('ok',false); end if;
  return jsonb_build_object('ok',true,'members',coalesce((
    select jsonb_agg(jsonb_build_object('name',name,'role',role_label,'title',title,'events',events) order by sort_order,name)
    from public.mnubiz_alumni_roster),'[]'::jsonb));
end $$;
revoke all on function public.mnubiz_roster_unlock(text) from public, anon;
grant execute on function public.mnubiz_roster_unlock(text) to authenticated;

insert into public.mnubiz_alumni_roster (sort_order,name,role_label,title,events) values
  (10,'윤철호','지도교수','국립목포대학교 경영학과 교수',array['jeju-2026']),
  (20,'임동섭','동문회 회장','학술교수',array['jeju-2026']),
  (30,'정찬균','동문회 총무','경영학 박사',array['jeju-2026']),
  (40,'정영록','회원','JA교수',array['jeju-2026']),
  (50,'채희성','회원','학술교수',array['jeju-2026']),
  (60,'최병천','회원','박사',array['jeju-2026']),
  (70,'곽창원','회원','박사',array['jeju-2026'])
on conflict (name) do update set sort_order=excluded.sort_order, role_label=excluded.role_label, title=excluded.title,
  events=array(select distinct unnest(public.mnubiz_alumni_roster.events||excluded.events)), updated_at=now();

insert into public.mnubiz_alumni_business (sort_order,business_name,business_type) values
  (10,'에코디비즈(EKODIBIZ)','무역(하드웨어 조달·수출) · AI 상권마케팅 서비스')
on conflict (business_name) do update set business_type=excluded.business_type, sort_order=excluded.sort_order, updated_at=now();
