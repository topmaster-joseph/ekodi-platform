-- STORE-STAFF-EMPLOYER-001 (2026-12-28 소유자 확인): 비비큐 무안청계점과 피자마루 목포대점은 대표자와 주소가 같고
-- 사업자번호가 다르다. 근무표는 함께 쓰되 근로계약서·임금명세서·인건비는 직원의 소속 사업자로 구분한다.
-- 사업자번호는 저장소에 적지 않고 매장 관리자가 화면에서 등록한다.
create table if not exists public.store_employers (
  store_id uuid not null references public.stores(id),
  employer_key text not null check (employer_key in ('bbqcg','pizzamaru')),
  name text not null check (length(btrim(name)) between 1 and 60),
  representative text not null check (length(btrim(representative)) between 1 and 40),
  biz_no text check (biz_no is null or biz_no ~ '^[0-9]{3}-[0-9]{2}-[0-9]{5}$'),
  address text not null default '' check (length(address) <= 200),
  phone text not null default '' check (length(phone) <= 30),
  updated_at timestamptz not null default now(),
  primary key (store_id, employer_key)
);
alter table public.store_employers enable row level security;
revoke all on public.store_employers from public, anon, authenticated, service_role;
insert into public.store_employers(store_id, employer_key, name, representative, address, phone)
select s.id, v.k, v.n, '박은희', '전남 무안군 청계면 승달산길 37-1, 1층', '061-453-8295'
  from public.stores s cross join (values ('bbqcg','BBQ 무안청계점'),('pizzamaru','피자마루 목포대점')) v(k,n)
 where s.operating_space_slug='bbqcg'
on conflict (store_id, employer_key) do nothing;

alter table public.store_staff add column if not exists employer_key text not null default 'bbqcg'
  check (employer_key in ('bbqcg','pizzamaru'));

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
    employer_key=coalesce(nullif(p_staff->>'employer_key',''), employer_key),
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
  values (v_store,v_id,auth.uid(),'staff_save',jsonb_build_object('hourly_wage',v_wage,'wage_from',v_from,'status',p_staff->>'status','employer_key',p_staff->>'employer_key'));
  return v_id;
end;
$$;
revoke all on function public.store_staff_save(text,jsonb) from public, anon;
grant execute on function public.store_staff_save(text,jsonb) to authenticated;

create or replace function public.store_employers_snapshot(p_slug text)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  v_store := public.store_staff_require_store(p_slug);
  return coalesce((select jsonb_agg(to_jsonb(e) - 'store_id' - 'updated_at' order by e.employer_key) from public.store_employers e where e.store_id=v_store),'[]'::jsonb);
end;
$$;
revoke all on function public.store_employers_snapshot(text) from public, anon, service_role;
grant execute on function public.store_employers_snapshot(text) to authenticated;

create or replace function public.store_employer_save(p_slug text, p_key text, p_values jsonb)
returns void language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  v_store := public.store_staff_require_store(p_slug);
  update public.store_employers set name=btrim(p_values->>'name'), representative=btrim(p_values->>'representative'),
    biz_no=nullif(btrim(coalesce(p_values->>'biz_no','')),''), address=btrim(coalesce(p_values->>'address','')),
    phone=btrim(coalesce(p_values->>'phone','')), updated_at=now()
   where store_id=v_store and employer_key=p_key;
  if not found then raise exception 'employer_not_found' using errcode='22023'; end if;
  insert into public.store_staff_events(store_id,actor_id,action,detail) values (v_store,auth.uid(),'employer_save',p_values||jsonb_build_object('employer_key',p_key));
end;
$$;
revoke all on function public.store_employer_save(text,text,jsonb) from public, anon, service_role;
grant execute on function public.store_employer_save(text,text,jsonb) to authenticated;
