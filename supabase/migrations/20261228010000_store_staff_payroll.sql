-- STORE-STAFF-PAYROLL-001 (2026-12-28 소유자 지시): 매장 직원 근무시간·시급·월급여·인건비율 관리.
--  * 매장 관리자(store_owner, 그 매장 tenant_admin)만 읽고 쓴다. 표는 Data API로 직접 열리지 않는다.
--  * 주민등록번호·계좌번호는 받지 않는다. 직원 명단·관리자 이메일은 저장소에 적지 않는다.
--  * 지급완료로 표시한 달의 근무시간은 지급 표시를 풀기 전에는 바꿀 수 없다.
create table if not exists public.store_staff (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id),
  name text not null check (length(btrim(name)) between 1 and 40),
  duty text not null default '' check (length(duty) <= 40),
  status text not null default 'active' check (status in ('active','left')),
  started_on date,
  ended_on date,
  weekly_hours numeric(4,1) check (weekly_hours is null or weekly_hours between 0 and 52),
  weekly_holiday_pay boolean not null default true,
  deduction_rate numeric(5,2) not null default 0 check (deduction_rate between 0 and 50),
  contract_signed_on date,
  health_cert_expires_on date,
  memo text not null default '' check (length(memo) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists store_staff_store_idx on public.store_staff(store_id, status);

create table if not exists public.store_staff_wages (
  staff_id uuid not null references public.store_staff(id),
  effective_from date not null,
  hourly_wage integer not null check (hourly_wage between 1 and 1000000),
  updated_at timestamptz not null default now(),
  primary key (staff_id, effective_from)
);

create table if not exists public.store_staff_shifts (
  staff_id uuid not null references public.store_staff(id),
  work_date date not null,
  hours numeric(4,2) not null check (hours >= 0 and hours <= 24),
  updated_at timestamptz not null default now(),
  primary key (staff_id, work_date)
);

create table if not exists public.store_staff_months (
  staff_id uuid not null references public.store_staff(id),
  month date not null check (extract(day from month) = 1),
  adjust_hours numeric(5,2) not null default 0 check (adjust_hours between -200 and 200),
  adjust_amount integer not null default 0 check (adjust_amount between -10000000 and 10000000),
  note text not null default '' check (length(note) <= 200),
  paid_on date,
  paid_amount integer check (paid_amount is null or paid_amount between 0 and 100000000),
  updated_at timestamptz not null default now(),
  primary key (staff_id, month)
);

create table if not exists public.store_labor_months (
  store_id uuid not null references public.stores(id),
  month date not null check (extract(day from month) = 1),
  sales_amount bigint not null check (sales_amount between 0 and 100000000000),
  updated_at timestamptz not null default now(),
  primary key (store_id, month)
);

create table if not exists public.store_staff_events (
  id bigint generated always as identity primary key,
  store_id uuid not null references public.stores(id),
  staff_id uuid,
  actor_id uuid,
  action text not null,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists store_staff_events_store_idx on public.store_staff_events(store_id, created_at desc);

alter table public.store_staff enable row level security;
alter table public.store_staff_wages enable row level security;
alter table public.store_staff_shifts enable row level security;
alter table public.store_staff_months enable row level security;
alter table public.store_labor_months enable row level security;
alter table public.store_staff_events enable row level security;
revoke all on public.store_staff, public.store_staff_wages, public.store_staff_shifts,
  public.store_staff_months, public.store_labor_months, public.store_staff_events
  from public, anon, authenticated, service_role;

-- 매장 관리자 확인. 아니면 예외. 내부 함수라 누구에게도 실행 권한을 주지 않는다.
create or replace function public.store_staff_require_store(p_slug text)
returns uuid language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select s.id into v_store from public.stores s
   where lower(s.operating_space_slug)=lower(btrim(coalesce(p_slug,''))) limit 1;
  if v_store is null or not public.can_manage_store_user_site(v_store) then
    raise exception 'store_owner_or_admin_required' using errcode='42501';
  end if;
  return v_store;
end;
$$;
revoke all on function public.store_staff_require_store(text) from public, anon, authenticated;

create or replace function public.store_staff_require_member(p_store uuid, p_staff_id uuid)
returns void language plpgsql stable security definer
set search_path=pg_catalog,public as $$
begin
  if not exists (select 1 from public.store_staff s where s.id=p_staff_id and s.store_id=p_store) then
    raise exception 'staff_not_found' using errcode='42501';
  end if;
end;
$$;
revoke all on function public.store_staff_require_member(uuid,uuid) from public, anon, authenticated;

-- 한 해 전체(앞뒤 7일 포함: 주휴 주간 계산용)를 한 번에 돌려준다.
create or replace function public.store_staff_year_snapshot(p_slug text, p_year integer)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_from date; v_to date;
begin
  v_store := public.store_staff_require_store(p_slug);
  if p_year is null or p_year not between 2020 and 2100 then raise exception 'invalid_year' using errcode='22023'; end if;
  v_from := make_date(p_year,1,1) - 7; v_to := make_date(p_year,12,31) + 7;
  return jsonb_build_object('year', p_year,
    'staff', coalesce((select jsonb_agg(to_jsonb(s) - 'store_id' - 'created_at' || jsonb_build_object(
        'wages', coalesce((select jsonb_agg(jsonb_build_object('from', w.effective_from, 'wage', w.hourly_wage) order by w.effective_from)
                             from public.store_staff_wages w where w.staff_id=s.id), '[]'::jsonb),
        'shifts', coalesce((select jsonb_object_agg(h.work_date::text, h.hours)
                             from public.store_staff_shifts h where h.staff_id=s.id and h.work_date between v_from and v_to), '{}'::jsonb),
        'months', coalesce((select jsonb_object_agg(to_char(m.month,'YYYY-MM'), to_jsonb(m) - 'staff_id' - 'month' - 'updated_at')
                             from public.store_staff_months m where m.staff_id=s.id and extract(year from m.month)=p_year), '{}'::jsonb)
      ) order by s.status, s.created_at) from public.store_staff s where s.store_id=v_store), '[]'::jsonb),
    'sales', coalesce((select jsonb_object_agg(to_char(l.month,'YYYY-MM'), l.sales_amount)
                         from public.store_labor_months l where l.store_id=v_store and extract(year from l.month)=p_year), '{}'::jsonb));
end;
$$;
revoke all on function public.store_staff_year_snapshot(text,integer) from public, anon;
grant execute on function public.store_staff_year_snapshot(text,integer) to authenticated;

create or replace function public.store_staff_save(p_slug text, p_staff jsonb)
returns uuid language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_id uuid := nullif(p_staff->>'id','')::uuid; v_wage integer; v_from date;
begin
  v_store := public.store_staff_require_store(p_slug);
  if nullif(btrim(coalesce(p_staff->>'name','')),'') is null then raise exception 'name_required' using errcode='22023'; end if;
  if (p_staff->>'memo') ~ '[0-9]{6}\s*-\s*[0-9]{7}' then raise exception 'resident_number_not_allowed' using errcode='22023'; end if;
  if v_id is null then
    if (select count(*) from public.store_staff where store_id=v_store) >= 200 then raise exception 'staff_limit' using errcode='22023'; end if;
    insert into public.store_staff(store_id,name) values (v_store, btrim(p_staff->>'name')) returning id into v_id;
  else
    perform public.store_staff_require_member(v_store, v_id);
  end if;
  update public.store_staff set
    name=btrim(p_staff->>'name'), duty=btrim(coalesce(p_staff->>'duty','')),
    status=coalesce(nullif(p_staff->>'status',''),'active'),
    started_on=nullif(p_staff->>'started_on','')::date, ended_on=nullif(p_staff->>'ended_on','')::date,
    weekly_hours=nullif(p_staff->>'weekly_hours','')::numeric,
    weekly_holiday_pay=coalesce((p_staff->>'weekly_holiday_pay')::boolean, true),
    deduction_rate=coalesce(nullif(p_staff->>'deduction_rate','')::numeric, 0),
    contract_signed_on=nullif(p_staff->>'contract_signed_on','')::date,
    health_cert_expires_on=nullif(p_staff->>'health_cert_expires_on','')::date,
    memo=btrim(coalesce(p_staff->>'memo','')), updated_at=now()
  where id=v_id;
  v_wage := nullif(p_staff->>'hourly_wage','')::integer;
  v_from := nullif(p_staff->>'wage_from','')::date;
  if v_wage is not null then
    if v_from is null then raise exception 'wage_from_required' using errcode='22023'; end if;
    insert into public.store_staff_wages(staff_id,effective_from,hourly_wage) values (v_id,v_from,v_wage)
    on conflict (staff_id,effective_from) do update set hourly_wage=excluded.hourly_wage, updated_at=now();
  end if;
  insert into public.store_staff_events(store_id,staff_id,actor_id,action,detail)
  values (v_store,v_id,auth.uid(),'staff_save',jsonb_build_object('hourly_wage',v_wage,'wage_from',v_from,'status',p_staff->>'status'));
  return v_id;
end;
$$;
revoke all on function public.store_staff_save(text,jsonb) from public, anon;
grant execute on function public.store_staff_save(text,jsonb) to authenticated;

-- p_entries: [{"date":"2026-12-01","hours":5}]. hours 0 또는 null 은 그날 근무 없음(0시간)으로 기록한다.
create or replace function public.store_staff_shifts_save(p_slug text, p_staff_id uuid, p_entries jsonb)
returns integer language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_count integer;
begin
  v_store := public.store_staff_require_store(p_slug);
  perform public.store_staff_require_member(v_store, p_staff_id);
  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) not between 1 and 2000 then
    raise exception 'entries_required' using errcode='22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_entries) e
              join public.store_staff_months m on m.staff_id=p_staff_id and m.paid_on is not null
               and m.month=date_trunc('month',(e->>'date')::date)::date) then
    raise exception 'month_already_paid' using errcode='22023'; end if;
  insert into public.store_staff_shifts(staff_id,work_date,hours)
  select p_staff_id, d, h from (
    select distinct on ((e->>'date')::date) (e->>'date')::date d, coalesce(nullif(e->>'hours','')::numeric,0) h
      from jsonb_array_elements(p_entries) with ordinality x(e,n) order by (e->>'date')::date, n desc) q
  on conflict (staff_id,work_date) do update set hours=excluded.hours, updated_at=now();
  get diagnostics v_count = row_count;
  insert into public.store_staff_events(store_id,staff_id,actor_id,action,detail)
  values (v_store,p_staff_id,auth.uid(),'shifts_save',p_entries);
  return v_count;
end;
$$;
revoke all on function public.store_staff_shifts_save(text,uuid,jsonb) from public, anon;
grant execute on function public.store_staff_shifts_save(text,uuid,jsonb) to authenticated;

create or replace function public.store_staff_month_save(p_slug text, p_staff_id uuid, p_month text, p_values jsonb)
returns void language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_month date;
begin
  v_store := public.store_staff_require_store(p_slug);
  perform public.store_staff_require_member(v_store, p_staff_id);
  if coalesce(p_month,'') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'invalid_month' using errcode='22023'; end if;
  v_month := (p_month||'-01')::date;
  -- 지급된 달의 조정값은 지급 표시를 푸는 저장이 아니면 바꿀 수 없다.
  if nullif(p_values->>'paid_on','') is not null and exists (select 1 from public.store_staff_months m
      where m.staff_id=p_staff_id and m.month=v_month and m.paid_on is not null) then
    raise exception 'month_already_paid' using errcode='22023'; end if;
  if nullif(p_values->>'paid_on','') is not null and nullif(p_values->>'paid_amount','') is null then
    raise exception 'paid_amount_required' using errcode='22023'; end if;
  insert into public.store_staff_months(staff_id,month,adjust_hours,adjust_amount,note,paid_on,paid_amount)
  values (p_staff_id, v_month, coalesce(nullif(p_values->>'adjust_hours','')::numeric,0),
          coalesce(nullif(p_values->>'adjust_amount','')::integer,0), btrim(coalesce(p_values->>'note','')),
          nullif(p_values->>'paid_on','')::date,
          case when nullif(p_values->>'paid_on','') is null then null else (p_values->>'paid_amount')::integer end)
  on conflict (staff_id,month) do update set adjust_hours=excluded.adjust_hours, adjust_amount=excluded.adjust_amount,
    note=excluded.note, paid_on=excluded.paid_on, paid_amount=excluded.paid_amount, updated_at=now();
  insert into public.store_staff_events(store_id,staff_id,actor_id,action,detail)
  values (v_store,p_staff_id,auth.uid(),'month_save',p_values||jsonb_build_object('month',p_month));
end;
$$;
revoke all on function public.store_staff_month_save(text,uuid,text,jsonb) from public, anon;
grant execute on function public.store_staff_month_save(text,uuid,text,jsonb) to authenticated;

create or replace function public.store_labor_sales_save(p_slug text, p_month text, p_sales bigint)
returns void language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  v_store := public.store_staff_require_store(p_slug);
  if coalesce(p_month,'') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'invalid_month' using errcode='22023'; end if;
  insert into public.store_labor_months(store_id,month,sales_amount) values (v_store,(p_month||'-01')::date,p_sales)
  on conflict (store_id,month) do update set sales_amount=excluded.sales_amount, updated_at=now();
  insert into public.store_staff_events(store_id,actor_id,action,detail)
  values (v_store,auth.uid(),'sales_save',jsonb_build_object('month',p_month,'sales',p_sales));
end;
$$;
revoke all on function public.store_labor_sales_save(text,text,bigint) from public, anon;
grant execute on function public.store_labor_sales_save(text,text,bigint) to authenticated;
