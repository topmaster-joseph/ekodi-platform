-- 목포노회 선교부: 제111회기 총회세계선교부 정책협의회(2026-12-15) 일정·참가자 등록.
-- Data only and additive: one scheduled meeting row and one event roster row (event_key 'pck-wm-policy-2026').
-- Phones never live in this repository; administrators enter them on the site. Public reads stay masked
-- through organization_event_roster_public.
-- Rollback: delete from organization_event_rosters where event_key='pck-wm-policy-2026' and the tenant is mokpo-mission;
--           delete the meeting row with the title below for the same tenant.
-- Some databases never received organization_event_rosters (20261105210000); create it the same way, if missing.
create table if not exists public.organization_event_rosters(
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  event_key text not null check (event_key ~ '^[a-z0-9-]{3,60}$'),
  seq integer not null check (seq between 1 and 200),
  dept text not null check (dept in ('선교부','국내선교부','전도부')),
  role text not null check (role in ('부장','서기','회계','총무','부원','기타')),
  person_name text not null check (length(trim(person_name)) between 1 and 40),
  clergy text not null check (clergy in ('목사','장로')),
  church_name text not null check (length(trim(church_name)) between 1 and 60),
  phone text not null default '' check (phone = '' or phone ~ '^[0-9-]{9,20}$'),
  attend text not null check (attend in ('O','X')),
  updated_at timestamptz not null default now(),
  unique (tenant_id, event_key, seq)
);
comment on table public.organization_event_rosters is 'Administrator-entered event rosters. Phone is projected publicly only masked.';
alter table public.organization_event_rosters enable row level security;
revoke all on public.organization_event_rosters from public, anon, authenticated, service_role;

insert into public.organization_meetings(tenant_id, term_id, held_at, title, venue, attendance_public, status)
select t.id,
       (select id from public.organization_terms where tenant_id = t.id and status = 'current' order by starts_on desc nulls last limit 1),
       timestamptz '2026-12-15 10:30:00+09',
       '제111회기 총회세계선교부 정책협의회 (참가: 김찬구 선교부장)',
       '한국교회100주년기념관 1층 그레이스홀',
       false, 'scheduled'
from public.tenants t
where t.slug = 'mokpo-mission'
  and not exists (select 1 from public.organization_meetings m
                  where m.tenant_id = t.id and m.title like '제111회기 총회세계선교부 정책협의회%');

insert into public.organization_event_rosters(tenant_id, event_key, seq, dept, role, person_name, clergy, church_name, attend)
select t.id, 'pck-wm-policy-2026', 1, '선교부', '부장', '김찬구', '목사', '안좌대리교회', 'O'
from public.tenants t
where t.slug = 'mokpo-mission'
on conflict (tenant_id, event_key, seq) do nothing;
