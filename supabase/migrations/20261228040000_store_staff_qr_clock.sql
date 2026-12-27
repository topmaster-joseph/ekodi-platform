-- STORE-STAFF-CLOCK-001 (2026-12-28 소유자 지시): 매장 QR 출퇴근.
--  * 매장 QR을 찍으면 출근, 다시 찍으면 퇴근. 퇴근하면 출근한 날짜(한국시간)의 근무시간에 바로 들어간다.
--  * 처음 한 번만 관리자가 로그인 계정과 직원을 연결한다. 직원은 본인 기록만 본다.
--  * 관리자가 직접 적은 시간이 있거나, 지급완료한 달이거나, 16시간을 넘으면 덮어쓰지 않고 「확인 필요」로 남긴다.
-- 비비큐 무안청계점과 피자마루 목포대점은 같은 근무표를 쓴다(소유자 지시). 피자마루에서 열어도 비비큐 근무표가 열리며,
-- 급여 정보이므로 권한은 근무표를 가진 매장(비비큐)의 관리자만 인정한다.
create table if not exists public.store_roster_shares (
  store_id uuid primary key references public.stores(id),
  owner_store_id uuid not null references public.stores(id),
  created_at timestamptz not null default now(),
  check (store_id <> owner_store_id)
);
alter table public.store_roster_shares enable row level security;
revoke all on public.store_roster_shares from public, anon, authenticated, service_role;
insert into public.store_roster_shares(store_id, owner_store_id)
select a.id, b.id from public.stores a, public.stores b
 where a.operating_space_slug='pizzamaru' and b.operating_space_slug='bbqcg'
on conflict (store_id) do nothing;

create or replace function public.store_roster_owner(p_slug text)
returns uuid language sql stable security definer
set search_path=pg_catalog,public as $$
  select coalesce(r.owner_store_id, s.id) from public.stores s
    left join public.store_roster_shares r on r.store_id=s.id
   where lower(s.operating_space_slug)=lower(btrim(coalesce(p_slug,''))) limit 1
$$;
revoke all on function public.store_roster_owner(text) from public, anon, authenticated, service_role;

create or replace function public.store_staff_require_store(p_slug text)
returns uuid language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  v_store := public.store_roster_owner(p_slug);
  if v_store is null or not public.can_manage_store_user_site(v_store) then
    raise exception 'store_owner_or_admin_required' using errcode='42501';
  end if;
  return v_store;
end;
$$;
revoke all on function public.store_staff_require_store(text) from public, anon, authenticated, service_role;

create table if not exists public.store_clock_qr (
  store_id uuid primary key references public.stores(id),
  token text not null check (token ~ '^[0-9a-f]{40}$'),
  rotated_at timestamptz not null default now()
);
create table if not exists public.store_staff_links (
  store_id uuid not null references public.stores(id),
  user_id uuid not null references auth.users(id) on delete cascade,
  staff_id uuid references public.store_staff(id),
  request_name text not null check (length(btrim(request_name)) between 1 and 40),
  status text not null default 'pending' check (status in ('pending','linked','rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (store_id, user_id),
  check (status <> 'linked' or staff_id is not null)
);
create table if not exists public.store_staff_clocks (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id),
  staff_id uuid not null references public.store_staff(id),
  clock_in timestamptz not null,
  clock_out timestamptz,
  -- open 근무 중 · done 근무시간에 반영 · check 관리자 확인 필요 · kept 관리자가 적은 시간 유지 · void 무효
  state text not null default 'open' check (state in ('open','done','check','kept','void')),
  reason text not null default '' check (length(reason) <= 40),
  updated_at timestamptz not null default now(),
  check (clock_out is null or clock_out > clock_in),
  check (state <> 'done' or clock_out is not null)
);
create unique index if not exists store_staff_clocks_one_open on public.store_staff_clocks(staff_id) where state='open';
create index if not exists store_staff_clocks_store_idx on public.store_staff_clocks(store_id, clock_in desc);
create index if not exists store_staff_links_staff_idx on public.store_staff_links(staff_id);

alter table public.store_clock_qr enable row level security;
alter table public.store_staff_links enable row level security;
alter table public.store_staff_clocks enable row level security;
revoke all on public.store_clock_qr, public.store_staff_links, public.store_staff_clocks
  from public, anon, authenticated, service_role;

create or replace function public.store_clock_hours(p_in timestamptz, p_out timestamptz)
returns numeric language sql immutable set search_path=pg_catalog as $$
  select round(floor(extract(epoch from (p_out - p_in)) / 60)::numeric / 60, 2)
$$;
create or replace function public.store_clock_day(p_in timestamptz)
returns date language sql immutable set search_path=pg_catalog as $$ select (p_in at time zone 'Asia/Seoul')::date $$;
create or replace function public.store_clock_sum(p_staff uuid, p_day date)
returns numeric language sql stable security definer set search_path=pg_catalog,public as $$
  select coalesce(sum(public.store_clock_hours(c.clock_in,c.clock_out)),0) from public.store_staff_clocks c
   where c.staff_id=p_staff and c.state='done' and public.store_clock_day(c.clock_in)=p_day
$$;
create or replace function public.store_clock_paid(p_staff uuid, p_day date)
returns boolean language sql stable security definer set search_path=pg_catalog,public as $$
  select exists (select 1 from public.store_staff_months m where m.staff_id=p_staff and m.paid_on is not null
                  and m.month=date_trunc('month',p_day)::date)
$$;
create or replace function public.store_clock_write(p_staff uuid, p_day date)
returns void language sql security definer set search_path=pg_catalog,public as $$
  insert into public.store_staff_shifts(staff_id,work_date,hours) values (p_staff,p_day,public.store_clock_sum(p_staff,p_day))
  on conflict (staff_id,work_date) do update set hours=excluded.hours, updated_at=now()
$$;
revoke all on function public.store_clock_hours(timestamptz,timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.store_clock_day(timestamptz) from public, anon, authenticated, service_role;
revoke all on function public.store_clock_sum(uuid,date) from public, anon, authenticated, service_role;
revoke all on function public.store_clock_paid(uuid,date) from public, anon, authenticated, service_role;
revoke all on function public.store_clock_write(uuid,date) from public, anon, authenticated, service_role;

-- 직원용. action: scan(찍기) · link(처음 연결 요청) · undo(10분 안에 퇴근 취소) · status(내 기록)
create or replace function public.store_clock_me(p_slug text, p_action text, p_token text, p_name text)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public as $$
declare
  v_uid uuid := auth.uid(); v_store uuid; v_store_name text; v_link public.store_staff_links%rowtype; v_staff public.store_staff%rowtype;
  v_now timestamptz := date_trunc('second', clock_timestamp()); v_c public.store_staff_clocks%rowtype; v_event text := 'status';
  v_day date; v_prev numeric; v_have numeric; v_h numeric; v_reason text := '';
begin
  if v_uid is null or not exists (select 1 from auth.users u where u.id=v_uid and u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)) then
    raise exception 'identity_required' using errcode='42501'; end if;
  if p_action is null or p_action not in ('scan','link','undo','status') then raise exception 'invalid_action' using errcode='22023'; end if;
  select s.id, s.name into v_store, v_store_name from public.stores s where s.id=public.store_roster_owner(p_slug);
  if v_store is null then raise exception 'store_not_found' using errcode='22023'; end if;
  if p_action in ('scan','link') and not exists (select 1 from public.store_clock_qr q where q.store_id=v_store and q.token=p_token) then
    raise exception 'qr_invalid' using errcode='22023'; end if;

  select * into v_link from public.store_staff_links l where l.store_id=v_store and l.user_id=v_uid;
  if v_link.status is distinct from 'linked' then
    if p_action='link' then
      if nullif(btrim(coalesce(p_name,'')),'') is null or length(btrim(p_name)) > 40 then raise exception 'name_required' using errcode='22023'; end if;
      insert into public.store_staff_links(store_id,user_id,request_name) values (v_store,v_uid,btrim(p_name))
      on conflict (store_id,user_id) do update set request_name=excluded.request_name, status='pending', staff_id=null, updated_at=now();
      return jsonb_build_object('event','link_pending','store',v_store_name,'name',btrim(p_name));
    end if;
    return jsonb_build_object('event', case v_link.status when 'pending' then 'link_pending' when 'rejected' then 'link_rejected' else 'link_needed' end,
      'store', v_store_name, 'name', v_link.request_name);
  end if;

  select * into v_staff from public.store_staff s where s.id=v_link.staff_id and s.store_id=v_store for update;
  if v_staff.id is null or v_staff.status <> 'active' then return jsonb_build_object('event','staff_inactive','store',v_store_name); end if;

  if p_action='scan' then
    select * into v_c from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state='open';
    if v_c.id is not null and v_now - v_c.clock_in > interval '16 hours' then
      update public.store_staff_clocks set state='check', reason='no_clock_out', updated_at=now() where id=v_c.id;
      v_c := null;
    end if;
    if v_c.id is null then
      -- 방금 퇴근을 찍고 다시 찍힌 경우는 새 출근으로 보지 않는다.
      if exists (select 1 from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state in ('done','check') and c.clock_out > v_now - interval '5 minutes') then
        v_event := 'just_out';
      else
        insert into public.store_staff_clocks(store_id,staff_id,clock_in) values (v_store,v_staff.id,v_now);
        v_event := 'in';
      end if;
    elsif v_now - v_c.clock_in < interval '5 minutes' then
      v_event := 'just_in';
    else
      v_day := public.store_clock_day(v_c.clock_in); v_h := public.store_clock_hours(v_c.clock_in, v_now);
      v_prev := public.store_clock_sum(v_staff.id, v_day);
      select h.hours into v_have from public.store_staff_shifts h where h.staff_id=v_staff.id and h.work_date=v_day;
      if public.store_clock_paid(v_staff.id, v_day) then v_reason := 'month_paid';
      elsif coalesce(v_have,0) <> 0 and v_have <> v_prev then v_reason := 'manual_hours';
      elsif v_prev + v_h > 24 then v_reason := 'too_long'; end if;
      update public.store_staff_clocks set clock_out=v_now, state=case when v_reason='' then 'done' else 'check' end, reason=v_reason, updated_at=now() where id=v_c.id;
      if v_reason='' then perform public.store_clock_write(v_staff.id, v_day); end if;
      v_event := 'out';
    end if;
  elsif p_action='undo' then
    select * into v_c from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state in ('done','check') and c.clock_out > v_now - interval '10 minutes'
     order by c.clock_out desc limit 1;
    if v_c.id is null or exists (select 1 from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state='open') then
      raise exception 'undo_expired' using errcode='22023'; end if;
    v_day := public.store_clock_day(v_c.clock_in); v_prev := public.store_clock_sum(v_staff.id, v_day);
    if v_c.state='done' then
      select h.hours into v_have from public.store_staff_shifts h where h.staff_id=v_staff.id and h.work_date=v_day;
      if public.store_clock_paid(v_staff.id, v_day) or v_have is distinct from v_prev then raise exception 'undo_expired' using errcode='22023'; end if;
    end if;
    update public.store_staff_clocks set clock_out=null, state='open', reason='', updated_at=now() where id=v_c.id;
    if v_c.state='done' then perform public.store_clock_write(v_staff.id, v_day); end if;
    v_event := 'undone';
  end if;

  v_day := public.store_clock_day(v_now);
  return jsonb_build_object('event',v_event,'reason',v_reason,'store',v_store_name,'name',v_staff.name,
    'can_undo', exists (select 1 from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state in ('done','check') and c.clock_out > v_now - interval '10 minutes')
      and not exists (select 1 from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state='open'),
    'month_hours', coalesce((select sum(h.hours) from public.store_staff_shifts h where h.staff_id=v_staff.id
       and h.work_date >= date_trunc('month',v_day)::date and h.work_date < (date_trunc('month',v_day)+interval '1 month')::date),0),
    'open_since', (select c.clock_in from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state='open'),
    'records', coalesce((select jsonb_agg(r order by r->>'in' desc) from (select jsonb_build_object('in',c.clock_in,'out',c.clock_out,'state',c.state,
        'hours',case when c.clock_out is null then null else public.store_clock_hours(c.clock_in,c.clock_out) end) r
        from public.store_staff_clocks c where c.staff_id=v_staff.id and c.state<>'void' order by c.clock_in desc limit 10) q),'[]'::jsonb));
end;
$$;
revoke all on function public.store_clock_me(text,text,text,text) from public, anon, service_role;
grant execute on function public.store_clock_me(text,text,text,text) to authenticated;

-- 관리자용: QR, 연결 요청, 그 달 기록과 남은 확인 항목.
create or replace function public.store_clock_admin_snapshot(p_slug text, p_month text)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_from date;
begin
  v_store := public.store_staff_require_store(p_slug);
  if coalesce(p_month,'') !~ '^20[0-9]{2}-(0[1-9]|1[0-2])$' then raise exception 'invalid_month' using errcode='22023'; end if;
  v_from := (p_month||'-01')::date;
  return jsonb_build_object('month',p_month,
    'token',(select q.token from public.store_clock_qr q where q.store_id=v_store),
    'links',coalesce((select jsonb_agg(jsonb_build_object('user_id',l.user_id,'staff_id',l.staff_id,'name',l.request_name,'status',l.status,'email',u.email) order by l.created_at)
       from public.store_staff_links l join auth.users u on u.id=l.user_id where l.store_id=v_store and l.status<>'rejected'),'[]'::jsonb),
    'clocks',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'staff_id',c.staff_id,'in',c.clock_in,'out',c.clock_out,'state',c.state,'reason',c.reason,
        'hours',case when c.clock_out is null then null else public.store_clock_hours(c.clock_in,c.clock_out) end) order by c.clock_in desc)
       from public.store_staff_clocks c where c.store_id=v_store and c.state<>'void'
        and (c.state in ('open','check') or public.store_clock_day(c.clock_in) between v_from and (v_from+interval '1 month'-interval '1 day')::date)),'[]'::jsonb));
end;
$$;
revoke all on function public.store_clock_admin_snapshot(text,text) from public, anon, service_role;
grant execute on function public.store_clock_admin_snapshot(text,text) to authenticated;

-- 새 QR을 만들면 전에 인쇄하거나 촬영해 둔 QR은 쓸 수 없다.
create or replace function public.store_clock_qr_rotate(p_slug text)
returns text language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_token text := substr(replace(gen_random_uuid()::text||gen_random_uuid()::text,'-',''),1,40);
begin
  v_store := public.store_staff_require_store(p_slug);
  insert into public.store_clock_qr(store_id,token) values (v_store,v_token)
  on conflict (store_id) do update set token=excluded.token, rotated_at=now();
  insert into public.store_staff_events(store_id,actor_id,action) values (v_store,auth.uid(),'clock_qr_rotate');
  return v_token;
end;
$$;
revoke all on function public.store_clock_qr_rotate(text) from public, anon, service_role;
grant execute on function public.store_clock_qr_rotate(text) to authenticated;

-- p_staff_id 가 null 이면 연결을 거절하거나 해제한다.
create or replace function public.store_clock_link_set(p_slug text, p_user_id uuid, p_staff_id uuid)
returns void language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  v_store := public.store_staff_require_store(p_slug);
  if p_staff_id is not null then perform public.store_staff_require_member(v_store,p_staff_id); end if;
  update public.store_staff_links set staff_id=p_staff_id, status=case when p_staff_id is null then 'rejected' else 'linked' end, updated_at=now()
   where store_id=v_store and user_id=p_user_id;
  if not found then raise exception 'link_not_found' using errcode='22023'; end if;
  insert into public.store_staff_events(store_id,staff_id,actor_id,action,detail) values (v_store,p_staff_id,auth.uid(),'clock_link',jsonb_build_object('user_id',p_user_id));
end;
$$;
revoke all on function public.store_clock_link_set(text,uuid,uuid) from public, anon, service_role;
grant execute on function public.store_clock_link_set(text,uuid,uuid) to authenticated;

-- mode: apply(이 시각으로 근무시간 반영) · keep(직접 적은 시간 유지) · void(기록 무효)
create or replace function public.store_clock_fix(p_slug text, p_clock_id uuid, p_mode text, p_in timestamptz, p_out timestamptz)
returns void language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_c public.store_staff_clocks%rowtype; v_old date; v_new date; v_have numeric; v_prev numeric;
begin
  v_store := public.store_staff_require_store(p_slug);
  select c.* into v_c from public.store_staff_clocks c where c.id=p_clock_id and c.store_id=v_store;
  if v_c.id is null then raise exception 'clock_not_found' using errcode='22023'; end if;
  perform 1 from public.store_staff s where s.id=v_c.staff_id for update;
  select c.* into v_c from public.store_staff_clocks c where c.id=p_clock_id for update;
  v_old := public.store_clock_day(v_c.clock_in);
  if p_mode='keep' then
    if v_c.state<>'check' or v_c.clock_out is null then raise exception 'invalid_mode' using errcode='22023'; end if;
    update public.store_staff_clocks set state='kept', updated_at=now() where id=v_c.id;
  elsif p_mode='void' then
    if v_c.state='done' then
      if public.store_clock_paid(v_c.staff_id,v_old) then raise exception 'month_already_paid' using errcode='22023'; end if;
      v_prev := public.store_clock_sum(v_c.staff_id,v_old);
      select h.hours into v_have from public.store_staff_shifts h where h.staff_id=v_c.staff_id and h.work_date=v_old;
    end if;
    update public.store_staff_clocks set state='void', updated_at=now() where id=v_c.id;
    -- 그 사이 관리자가 직접 고친 시간은 그대로 둔다.
    if v_c.state='done' and v_have=v_prev then perform public.store_clock_write(v_c.staff_id,v_old); end if;
  elsif p_mode='apply' then
    if p_in is null or p_out is null or p_out <= p_in or p_out - p_in > interval '24 hours' or p_out > now() + interval '1 minute' then raise exception 'invalid_time' using errcode='22023'; end if;
    v_new := public.store_clock_day(p_in);
    if public.store_clock_paid(v_c.staff_id,v_new) or (v_c.state='done' and public.store_clock_paid(v_c.staff_id,v_old)) then raise exception 'month_already_paid' using errcode='22023'; end if;
    update public.store_staff_clocks set clock_in=p_in, clock_out=p_out, state='done', reason='', updated_at=now() where id=v_c.id;
    if public.store_clock_sum(v_c.staff_id,v_new) > 24 then raise exception 'invalid_time' using errcode='22023'; end if;
    perform public.store_clock_write(v_c.staff_id,v_new);
    if v_c.state='done' and v_old<>v_new then perform public.store_clock_write(v_c.staff_id,v_old); end if;
  else raise exception 'invalid_mode' using errcode='22023'; end if;
  insert into public.store_staff_events(store_id,staff_id,actor_id,action,detail)
  values (v_store,v_c.staff_id,auth.uid(),'clock_fix',jsonb_build_object('id',v_c.id,'mode',p_mode,'before',to_jsonb(v_c)-'store_id','in',p_in,'out',p_out));
end;
$$;
revoke all on function public.store_clock_fix(text,uuid,text,timestamptz,timestamptz) from public, anon, service_role;
grant execute on function public.store_clock_fix(text,uuid,text,timestamptz,timestamptz) to authenticated;
