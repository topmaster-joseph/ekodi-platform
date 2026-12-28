-- STORE-TABLE-ORDER-001 (2026-12-28 소유자 지시): 테이블 QR 주문접수(결제 없음).
--  * 손님은 로그인 없이 주문한다. 가격과 판매 여부는 매장 메뉴 원장으로 다시 계산하며 손님이 보낸 금액은 비교에만 쓴다.
--  * 매장이 「주문 받기」를 켠 동안에만 받는다(처음에는 꺼짐). 이름·전화번호는 받지 않는다.
--  * 손님은 자기 휴대폰에만 있는 주문 열쇠로 자기 주문만 보고, 자리를 옮기고, 접수 전에만 취소한다. 원장에는 열쇠의 해시만 둔다.
--  * 「결제확인」은 매장 직원이 누른 기록이다. 결제를 처리하거나 증명하지 않는다.
create table if not exists public.store_order_settings (
  store_id uuid primary key references public.stores(id),
  accepting boolean not null default false,
  table_count integer not null default 12 check (table_count between 1 and 99),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table if not exists public.store_table_orders (
  order_id uuid primary key references public.orders(id),
  store_id uuid not null references public.stores(id),
  key_hash text not null unique check (key_hash ~ '^[0-9a-f]{64}$'),
  day date not null,
  day_no integer not null,
  table_first text not null,
  has_alcohol boolean not null default false,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  paid_checked_at timestamptz,
  paid_checked_by uuid,
  closed_at timestamptz,
  unique (store_id, day, day_no)
);
create index if not exists store_table_orders_recent on public.store_table_orders(store_id, created_at desc);
create table if not exists public.store_table_order_events (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders(id),
  actor uuid,
  action text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index if not exists store_table_order_events_order on public.store_table_order_events(order_id);
alter table public.store_order_settings enable row level security;
alter table public.store_table_orders enable row level security;
alter table public.store_table_order_events enable row level security;
revoke all on public.store_order_settings from public, anon, authenticated, service_role;
revoke all on public.store_table_orders from public, anon, authenticated, service_role;
revoke all on public.store_table_order_events from public, anon, authenticated, service_role;
insert into public.store_order_settings(store_id)
select s.id from public.stores s where s.operating_space_slug in ('bbqcg','pizzamaru')
on conflict (store_id) do nothing;

-- 한 주문의 손님·직원 공용 보기. 내부 전용.
create or replace function public.store_table_order_view(p_order uuid)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v jsonb;
begin
  select jsonb_build_object('no',t.day_no,'status',o.status::text,'table',o.table_ref,'table_first',t.table_first,'total',o.total,
    'created_at',t.created_at,'accepted_at',t.accepted_at,'paid_at',t.paid_checked_at,'closed_at',t.closed_at,'alcohol',t.has_alcohol,
    'items',coalesce((select jsonb_agg(jsonb_build_object('name',i.item_name,'quantity',i.quantity,'line_total',i.line_total) order by i.item_name) from public.order_items i where i.order_id=o.id),'[]'::jsonb))
    into v from public.orders o join public.store_table_orders t on t.order_id=o.id where o.id=p_order;
  return v;
end;
$$;
revoke all on function public.store_table_order_view(uuid) from public, anon, authenticated, service_role;

create or replace function public.store_table_order_open(p_slug text)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v jsonb;
begin
  select jsonb_build_object('open',c.accepting,'tables',c.table_count) into v
    from public.stores s join public.store_order_settings c on c.store_id=s.id
   where s.operating_space_slug=p_slug and s.is_published;
  return coalesce(v, jsonb_build_object('open',false,'tables',0));
end;
$$;
revoke all on function public.store_table_order_open(text) from public, service_role;
grant execute on function public.store_table_order_open(text) to anon, authenticated;

create or replace function public.store_table_order_submit(p_slug text, p_key text, p_table text, p_items jsonb, p_total integer)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public as $$
declare
  v_store public.stores%rowtype; v_set public.store_order_settings%rowtype; v_hash text; v_id uuid; v_now timestamptz := clock_timestamp();
  v_day date := (clock_timestamp() at time zone 'Asia/Seoul')::date; v_no integer; v_total bigint; v_lines integer; v_found integer; v_alcohol boolean;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'invalid_key' using errcode='22023'; end if;
  v_hash := encode(sha256(convert_to(p_key,'UTF8')),'hex');
  select s.* into v_store from public.stores s where s.operating_space_slug=p_slug and s.is_published;
  if v_store.id is null then raise exception 'store_not_found' using errcode='22023'; end if;
  -- 같은 매장의 주문은 한 줄로 세운다(주문번호·한도 계산).
  select c.* into v_set from public.store_order_settings c where c.store_id=v_store.id for update;
  -- 통신이 끊겨 다시 보낸 같은 주문은 새로 만들지 않는다.
  select t.order_id into v_id from public.store_table_orders t where t.key_hash=v_hash and t.store_id=v_store.id;
  if v_id is not null then return public.store_table_order_view(v_id) || jsonb_build_object('created',false); end if;
  if v_set.store_id is null or not v_set.accepting then raise exception 'not_accepting' using errcode='22023'; end if;
  if p_table is null or p_table !~ '^[1-9][0-9]?$' or p_table::integer > v_set.table_count then raise exception 'invalid_table' using errcode='22023'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 40 then raise exception 'invalid_items' using errcode='22023'; end if;
  if exists (select 1 from jsonb_array_elements(p_items) x where jsonb_typeof(x) <> 'object'
      or coalesce(x->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or coalesce(x->>'q','') !~ '^([1-9]|1[0-9]|20)$') then
    raise exception 'invalid_items' using errcode='22023'; end if;
  if (select count(*) from public.store_table_orders t where t.store_id=v_store.id and t.created_at > v_now - interval '1 minute') >= 15
     or (select count(*) from public.store_table_orders t join public.orders o on o.id=t.order_id where t.store_id=v_store.id and o.status='pending' and t.created_at > v_now - interval '12 hours') >= 40
     or (select count(*) from public.store_table_orders t join public.orders o on o.id=t.order_id where t.store_id=v_store.id and o.status='pending' and o.table_ref=p_table and t.created_at > v_now - interval '12 hours') >= 5 then
    raise exception 'too_many' using errcode='22023'; end if;

  with want as (select (x->>'id')::uuid id, sum((x->>'q')::integer)::integer q from jsonb_array_elements(p_items) x group by 1),
  got as (select w.q, m.base_price, m.category from want w join public.store_menu_items m on m.id=w.id and m.store_id=v_store.id
     where m.availability='available' and m.verified_at is not null and m.base_price between 1 and 500000 and w.q <= 20
       and m.source_basis in ('brand_official','platform_verified','operator_verified','pos_verified'))
  select (select count(*) from want), count(*), coalesce(sum(q::bigint*base_price),0), coalesce(bool_or(category ~ '주류'),false) into v_lines, v_found, v_total, v_alcohol from got;
  if v_lines <> v_found then raise exception 'item_changed' using errcode='22023'; end if;
  if v_total > 5000000 then raise exception 'invalid_items' using errcode='22023'; end if;
  if p_total is distinct from v_total::integer then raise exception 'price_changed' using errcode='22023'; end if;

  select coalesce(max(t.day_no),0)+1 into v_no from public.store_table_orders t where t.store_id=v_store.id and t.day=v_day;
  insert into public.orders(tenant_id,store_id,order_no,fulfillment_type,table_ref,subtotal,discount,delivery_fee,total,status,source)
  values (v_store.tenant_id,v_store.id,'T'||to_char(v_day,'YYYYMMDD')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),'table',p_table,v_total,0,0,v_total,'pending','qr_table')
  returning id into v_id;
  insert into public.order_items(order_id,menu_item_id,item_name,unit_price,quantity,option_snapshot,line_total)
  select v_id,null,m.canonical_name,m.base_price,w.q,jsonb_build_object('store_menu_item_id',m.id,'category',m.category),m.base_price*w.q
    from (select (x->>'id')::uuid id, sum((x->>'q')::integer)::integer q from jsonb_array_elements(p_items) x group by 1) w
    join public.store_menu_items m on m.id=w.id;
  insert into public.store_table_orders(order_id,store_id,key_hash,day,day_no,table_first,has_alcohol,created_at) values (v_id,v_store.id,v_hash,v_day,v_no,p_table,v_alcohol,v_now);
  insert into public.store_table_order_events(order_id,action,detail) values (v_id,'guest_submit',p_table);
  return public.store_table_order_view(v_id) || jsonb_build_object('created',true);
end;
$$;
revoke all on function public.store_table_order_submit(text,text,text,jsonb,integer) from public, service_role;
grant execute on function public.store_table_order_submit(text,text,text,jsonb,integer) to anon, authenticated;

-- 손님: status(보기) · move(자리 이동) · cancel(접수 전 취소)
create or replace function public.store_table_order_guest(p_key text, p_action text, p_table text)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_id uuid; v_store uuid; v_status text; v_table text; v_max integer; v_changed boolean := false;
begin
  if p_key is null or p_key !~ '^[0-9a-f]{64}$' then raise exception 'invalid_key' using errcode='22023'; end if;
  if p_action is null or p_action not in ('status','move','cancel') then raise exception 'invalid_action' using errcode='22023'; end if;
  select t.order_id,t.store_id into v_id,v_store from public.store_table_orders t
   where t.key_hash=encode(sha256(convert_to(p_key,'UTF8')),'hex') and t.created_at > now() - interval '24 hours';
  if v_id is null then raise exception 'order_not_found' using errcode='22023'; end if;
  if p_action <> 'status' then
    select o.status::text,o.table_ref into v_status,v_table from public.orders o where o.id=v_id for update;
    if p_action='move' then
      select c.table_count into v_max from public.store_order_settings c where c.store_id=v_store;
      if p_table is null or p_table !~ '^[1-9][0-9]?$' or p_table::integer > v_max then raise exception 'invalid_table' using errcode='22023'; end if;
      if v_status not in ('pending','confirmed') then raise exception 'order_closed' using errcode='22023'; end if;
      if v_table <> p_table then
        if (select count(*) from public.store_table_order_events e where e.order_id=v_id and e.action='guest_move') >= 10 then raise exception 'too_many' using errcode='22023'; end if;
        update public.orders set table_ref=p_table,updated_at=now() where id=v_id;
        insert into public.store_table_order_events(order_id,action,detail) values (v_id,'guest_move',v_table||'>'||p_table);
        v_changed := true;
      end if;
    else
      if v_status='cancelled' then null;
      elsif v_status <> 'pending' then raise exception 'already_accepted' using errcode='22023';
      else
        update public.orders set status='cancelled',updated_at=now() where id=v_id;
        update public.store_table_orders set closed_at=now() where order_id=v_id;
        insert into public.store_table_order_events(order_id,action) values (v_id,'guest_cancel');
        v_changed := true;
      end if;
    end if;
  end if;
  return public.store_table_order_view(v_id) || jsonb_build_object('changed',v_changed,'moved_from',coalesce(v_table,''),
    'slug',(select s.operating_space_slug from public.stores s where s.id=v_store));
end;
$$;
revoke all on function public.store_table_order_guest(text,text,text) from public, service_role;
grant execute on function public.store_table_order_guest(text,text,text) to anon, authenticated;

create or replace function public.store_order_require_staff(p_store uuid)
returns void language plpgsql stable security definer
set search_path=pg_catalog,public as $$
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_store is null or not private.has_store_private_access(p_store) then raise exception 'store_staff_required' using errcode='42501'; end if;
end;
$$;
revoke all on function public.store_order_require_staff(uuid) from public, anon, authenticated, service_role;

-- 내가 볼 수 있는 매장의 주문: 처리 중인 주문과 오늘 끝난 주문.
create or replace function public.store_order_inbox()
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_stores jsonb; v_orders jsonb;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('slug',s.operating_space_slug,'name',s.name,'accepting',c.accepting,'tables',c.table_count) order by s.operating_space_slug),'[]'::jsonb) into v_stores
    from public.store_order_settings c join public.stores s on s.id=c.store_id where private.has_store_private_access(c.store_id);
  if v_stores='[]'::jsonb then raise exception 'store_staff_required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(public.store_table_order_view(x.order_id) || jsonb_build_object('id',x.order_id,'slug',x.slug) order by x.created_at desc),'[]'::jsonb) into v_orders
    from (select t.order_id,t.created_at,s.operating_space_slug slug from public.store_table_orders t join public.orders o on o.id=t.order_id join public.stores s on s.id=t.store_id
      where private.has_store_private_access(t.store_id) and t.created_at > now() - interval '24 hours'
        and (o.status in ('pending','confirmed') or t.day=(now() at time zone 'Asia/Seoul')::date) order by t.created_at desc limit 200) x;
  return jsonb_build_object('stores',v_stores,'orders',v_orders,'now',now());
end;
$$;
revoke all on function public.store_order_inbox() from public, anon, service_role;
grant execute on function public.store_order_inbox() to authenticated;

create or replace function public.store_order_act(p_order uuid, p_action text, p_table text)
returns jsonb language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid; v_status text; v_table text; v_max integer;
begin
  select t.store_id into v_store from public.store_table_orders t where t.order_id=p_order;
  perform public.store_order_require_staff(v_store);
  select o.status::text,o.table_ref into v_status,v_table from public.orders o where o.id=p_order for update;
  if p_action='accept' and v_status='pending' then
    update public.orders set status='confirmed',updated_at=now() where id=p_order;
    update public.store_table_orders set accepted_at=now() where order_id=p_order;
  elsif p_action='done' and v_status='confirmed' then
    update public.orders set status='completed',updated_at=now() where id=p_order;
    update public.store_table_orders set closed_at=now() where order_id=p_order;
  elsif p_action='cancel' and v_status in ('pending','confirmed') then
    update public.orders set status='cancelled',updated_at=now() where id=p_order;
    update public.store_table_orders set closed_at=now() where order_id=p_order;
  elsif p_action='reopen' and v_status in ('completed','cancelled') then
    update public.orders set status='confirmed',updated_at=now() where id=p_order;
    update public.store_table_orders set closed_at=null, accepted_at=coalesce(accepted_at,now()) where order_id=p_order;
  elsif p_action='paid' and v_status <> 'cancelled' then
    update public.store_table_orders set paid_checked_at=coalesce(paid_checked_at,now()), paid_checked_by=coalesce(paid_checked_by,auth.uid()) where order_id=p_order;
  elsif p_action='unpaid' then
    update public.store_table_orders set paid_checked_at=null, paid_checked_by=null where order_id=p_order;
  elsif p_action='move' and v_status in ('pending','confirmed') then
    select c.table_count into v_max from public.store_order_settings c where c.store_id=v_store;
    if p_table is null or p_table !~ '^[1-9][0-9]?$' or p_table::integer > v_max then raise exception 'invalid_table' using errcode='22023'; end if;
    update public.orders set table_ref=p_table,updated_at=now() where id=p_order;
  elsif p_action is null or p_action not in ('accept','done','cancel','reopen','paid','move') then
    raise exception 'invalid_action' using errcode='22023';
  else
    raise exception 'state_changed' using errcode='22023';
  end if;
  insert into public.store_table_order_events(order_id,actor,action,detail) values (p_order,auth.uid(),'staff_'||p_action,case when p_action='move' then v_table||'>'||p_table else '' end);
  return public.store_table_order_view(p_order);
end;
$$;
revoke all on function public.store_order_act(uuid,text,text) from public, anon, service_role;
grant execute on function public.store_order_act(uuid,text,text) to authenticated;

create or replace function public.store_order_accepting_set(p_slug text, p_on boolean)
returns void language plpgsql security definer
set search_path=pg_catalog,public as $$
declare v_store uuid;
begin
  select s.id into v_store from public.stores s join public.store_order_settings c on c.store_id=s.id where s.operating_space_slug=p_slug;
  perform public.store_order_require_staff(v_store);
  if p_on is null then raise exception 'invalid_action' using errcode='22023'; end if;
  update public.store_order_settings set accepting=p_on, updated_at=now(), updated_by=auth.uid() where store_id=v_store;
end;
$$;
revoke all on function public.store_order_accepting_set(text,boolean) from public, anon, service_role;
grant execute on function public.store_order_accepting_set(text,boolean) to authenticated;
