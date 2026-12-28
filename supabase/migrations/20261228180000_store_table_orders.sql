-- STORE-TABLE-ORDERS-001 (2026-12-28 소유자 지시): 테이블 QR 주문을 매장 화면에서 받는다.
--  * 매장 기기가 「주문 받기」를 켜고 화면을 열어 둔 동안(최근 90초 안에 신호)만 손님이 주문을 보낼 수 있다.
--  * 금액은 손님이 보낸 값을 쓰지 않고 매장 메뉴 원장(store_menu_items)의 확인된 가격으로 다시 계산한다.
--  * 온라인 결제가 아니다. paid_at 은 직원이 직접 확인했다는 기록일 뿐이다. 손님 이름·전화번호는 받지 않는다.
create table if not exists public.store_table_order_desks (
  store_id uuid primary key references public.stores(id),
  table_count smallint not null default 12 check (table_count between 1 and 99),
  live_at timestamptz
);
create table if not exists public.store_table_orders (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id),
  -- 손님 휴대폰이 만든 임의 값. 같은 주문의 중복 전송을 막고, 손님이 자기 주문만 보게 하는 열쇠로 쓴다.
  guest_key uuid not null unique,
  work_day date not null,
  seq integer not null check (seq > 0),
  table_no smallint not null check (table_no between 1 and 99),
  moved_from smallint check (moved_from between 1 and 99),
  items jsonb not null check (jsonb_typeof(items)='array'),
  total integer not null check (total > 0),
  status text not null default 'new' check (status in ('new','accepted','done','cancelled')),
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  unique (store_id, work_day, seq)
);
alter table public.store_table_order_desks enable row level security;
alter table public.store_table_orders enable row level security;
revoke all on public.store_table_order_desks, public.store_table_orders from public, anon, authenticated, service_role;
insert into public.store_table_order_desks(store_id, table_count)
select id, 12 from public.stores where operating_space_slug in ('bbqcg','pizzamaru') on conflict (store_id) do nothing;

-- 새벽 영업을 같은 날로 묶는다(한국시간 오전 5시 기준).
create or replace function public.store_table_order_day() returns date language sql stable
set search_path=pg_catalog as $$ select ((now() at time zone 'Asia/Seoul') - interval '5 hours')::date $$;
create or replace function public.store_table_order_json(o public.store_table_orders) returns jsonb language sql stable
set search_path=pg_catalog,public as $$
  select jsonb_build_object('seq',o.seq,'table',o.table_no,'from',o.moved_from,'items',o.items,'total',o.total,
    'status',o.status,'paid_at',o.paid_at,'created_at',o.created_at)
$$;
revoke all on function public.store_table_order_day() from public, anon, authenticated, service_role;
revoke all on function public.store_table_order_json(public.store_table_orders) from public, anon, authenticated, service_role;

-- 손님: 지금 주문을 보낼 수 있는지
create or replace function public.store_table_order_open(p_slug text) returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select coalesce((select d.live_at > now() - interval '90 seconds' from public.store_table_order_desks d
    join public.stores s on s.id=d.store_id where s.operating_space_slug=lower(btrim(coalesce(p_slug,'')))),false)
$$;
revoke all on function public.store_table_order_open(text) from public, anon, authenticated, service_role;
grant execute on function public.store_table_order_open(text) to anon, authenticated;

-- 손님: 주문 보내기
create or replace function public.store_table_order_send(p_slug text, p_table integer, p_items jsonb, p_key uuid)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_desk public.store_table_order_desks%rowtype; v_o public.store_table_orders%rowtype; v_day date := public.store_table_order_day();
  v_items jsonb; v_total bigint; v_asked integer; v_priced integer;
begin
  if p_key is null then raise exception 'order_key_required' using errcode='22023'; end if;
  select d.* into v_desk from public.store_table_order_desks d join public.stores s on s.id=d.store_id
   where s.operating_space_slug=lower(btrim(coalesce(p_slug,'')));
  if v_desk.store_id is null then raise exception 'desk_closed' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('store_table_orders:'||v_desk.store_id::text,0));
  select * into v_o from public.store_table_orders where guest_key=p_key;
  if found then
    if v_o.store_id<>v_desk.store_id then raise exception 'order_key_required' using errcode='22023'; end if;
    return public.store_table_order_json(v_o);
  end if;
  if not public.store_table_order_open(p_slug) then raise exception 'desk_closed' using errcode='22023'; end if;
  if p_table is null or p_table not between 1 and v_desk.table_count then raise exception 'table_required' using errcode='22023'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 50 then raise exception 'items_invalid' using errcode='22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x)<>'object'
      or coalesce(x->>'id','') !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' or coalesce(x->>'n','') !~ '^([1-9]|1[0-9]|20)$') then
    raise exception 'items_invalid' using errcode='22023'; end if;
  -- 장난·오작동 방지: 확인 전 주문은 테이블당 5건, 매장 전체 10분에 60건까지
  if (select count(*) from public.store_table_orders where store_id=v_desk.store_id and table_no=p_table and status='new' and work_day=v_day) >= 5
    or (select count(*) from public.store_table_orders where store_id=v_desk.store_id and created_at > now()-interval '10 minutes') >= 60 then
    raise exception 'too_many_orders' using errcode='22023'; end if;
  with asked as (select (x->>'id')::uuid id, least(sum((x->>'n')::int),20)::int n, min(o) o from jsonb_array_elements(p_items) with ordinality t(x,o) group by 1),
  priced as (select a.o, a.n, m.canonical_name, m.base_price from asked a join public.store_menu_items m on m.id=a.id and m.store_id=v_desk.store_id
    where m.availability='available' and m.verified_at is not null and m.base_price between 1 and 500000
      and m.source_basis in ('brand_official','platform_verified','operator_verified','pos_verified'))
  select (select count(*) from asked), count(*), sum(n::bigint*base_price),
    jsonb_agg(jsonb_build_object('name',canonical_name,'n',n,'price',base_price) order by o) into v_asked, v_priced, v_total, v_items from priced;
  if v_asked<>v_priced or v_total is null then raise exception 'menu_changed' using errcode='22023'; end if;
  if v_total > 5000000 then raise exception 'items_invalid' using errcode='22023'; end if;
  insert into public.store_table_orders(store_id,guest_key,work_day,seq,table_no,items,total)
  values (v_desk.store_id,p_key,v_day,(select coalesce(max(seq),0)+1 from public.store_table_orders where store_id=v_desk.store_id and work_day=v_day),p_table,v_items,v_total)
  returning * into v_o;
  return public.store_table_order_json(v_o);
end $$;
revoke all on function public.store_table_order_send(text,integer,jsonb,uuid) from public, anon, authenticated, service_role;
grant execute on function public.store_table_order_send(text,integer,jsonb,uuid) to anon, authenticated;

-- 손님: 내 주문 보기(status) · 자리 이동(move) · 매장이 확인하기 전 취소(cancel). 열쇠를 가진 주문만 다룬다.
create or replace function public.store_table_order_mine(p_keys uuid[], p_action text, p_table integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_day date := public.store_table_order_day();
begin
  if p_keys is null or cardinality(p_keys) not between 1 and 20 then return '[]'::jsonb; end if;
  if p_action='move' then
    update public.store_table_orders o set moved_from=nullif(coalesce(o.moved_from,o.table_no),p_table), table_no=p_table, updated_at=now()
      from public.store_table_order_desks d
     where d.store_id=o.store_id and o.guest_key=any(p_keys) and o.work_day=v_day and p_table between 1 and d.table_count and o.table_no<>p_table
       and (o.status in ('new','accepted') or (o.status='done' and o.paid_at is null));
  elsif p_action='cancel' then
    update public.store_table_orders set status='cancelled', updated_at=now()
     where guest_key=any(p_keys) and work_day=v_day and status='new' and paid_at is null;
  end if;
  return coalesce((select jsonb_agg(public.store_table_order_json(o)||jsonb_build_object('key',o.guest_key) order by o.created_at)
    from public.store_table_orders o where o.guest_key=any(p_keys) and o.work_day=v_day),'[]'::jsonb);
end $$;
revoke all on function public.store_table_order_mine(uuid[],text,integer) from public, anon, authenticated, service_role;
grant execute on function public.store_table_order_mine(uuid[],text,integer) to anon, authenticated;

-- 매장: 내가 관리하는 매장의 오늘 주문. p_live 에 든 매장은 「주문 받는 중」 신호를 남기고, p_stop 은 바로 닫는다.
create or replace function public.store_table_order_board(p_live text[], p_stop text[])
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_day date := public.store_table_order_day();
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if not exists (select 1 from public.store_table_order_desks d where public.can_manage_store_user_site(d.store_id)) then
    raise exception 'store_owner_or_admin_required' using errcode='42501'; end if;
  update public.store_table_order_desks d set live_at=null from public.stores s
   where s.id=d.store_id and s.operating_space_slug=any(coalesce(p_stop,'{}')) and d.live_at is not null and public.can_manage_store_user_site(d.store_id);
  update public.store_table_order_desks d set live_at=now() from public.stores s
   where s.id=d.store_id and s.operating_space_slug=any(coalesce(p_live,'{}')) and (d.live_at is null or d.live_at < now()-interval '20 seconds')
     and public.can_manage_store_user_site(d.store_id);
  return (select jsonb_agg(jsonb_build_object('slug',s.operating_space_slug,'name',s.name,'tables',d.table_count,
      'open',coalesce(d.live_at > now()-interval '90 seconds',false),
      'orders',coalesce((select jsonb_agg(public.store_table_order_json(o)||jsonb_build_object('id',o.id) order by o.created_at)
        from public.store_table_orders o where o.store_id=d.store_id and o.work_day=v_day),'[]'::jsonb)) order by s.operating_space_slug)
    from public.store_table_order_desks d join public.stores s on s.id=d.store_id where public.can_manage_store_user_site(d.store_id));
end $$;
revoke all on function public.store_table_order_board(text[],text[]) from public, anon, authenticated, service_role;
grant execute on function public.store_table_order_board(text[],text[]) to authenticated;

-- 매장: 접수(accept) · 전달 완료(done) · 취소(cancel) · 되돌리기(reopen) · 결제확인(paid/unpaid) · 자리 이동(move)
create or replace function public.store_table_order_update(p_id uuid, p_action text, p_table integer)
returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare v_o public.store_table_orders%rowtype; v_count smallint;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select * into v_o from public.store_table_orders where id=p_id for update;
  if v_o.id is null or not public.can_manage_store_user_site(v_o.store_id) then raise exception 'store_owner_or_admin_required' using errcode='42501'; end if;
  if p_action='accept' and v_o.status='new' then v_o.status:='accepted';
  elsif p_action='done' and v_o.status in ('new','accepted') then v_o.status:='done';
  elsif p_action='cancel' and v_o.status<>'cancelled' then
    if v_o.paid_at is not null then raise exception 'paid_order' using errcode='22023'; end if;
    v_o.status:='cancelled';
  elsif p_action='reopen' and v_o.status in ('done','cancelled') then v_o.status:='accepted';
  elsif p_action='paid' and v_o.status<>'cancelled' then v_o.paid_at:=coalesce(v_o.paid_at,now());
  elsif p_action='unpaid' and v_o.paid_at is not null then v_o.paid_at:=null;
  elsif p_action='move' then
    select table_count into v_count from public.store_table_order_desks where store_id=v_o.store_id;
    if p_table is null or p_table not between 1 and v_count or v_o.status='cancelled' then raise exception 'table_required' using errcode='22023'; end if;
    v_o.moved_from:=nullif(coalesce(v_o.moved_from,v_o.table_no),p_table); v_o.table_no:=p_table;
  else raise exception 'order_changed' using errcode='22023'; end if;
  update public.store_table_orders set status=v_o.status, paid_at=v_o.paid_at, moved_from=v_o.moved_from, table_no=v_o.table_no,
    updated_at=now(), updated_by=auth.uid() where id=v_o.id returning * into v_o;
  return public.store_table_order_json(v_o)||jsonb_build_object('id',v_o.id);
end $$;
revoke all on function public.store_table_order_update(uuid,text,integer) from public, anon, authenticated, service_role;
grant execute on function public.store_table_order_update(uuid,text,integer) to authenticated;
