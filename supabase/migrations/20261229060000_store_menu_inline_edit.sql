-- STORE-MENU-INLINE-001 (2026-12-29 소유자 지시): 메뉴 목록에서 바로 등록·수정·삭제한다.
-- 매장 점주·사이트 관리자만 쓴다. 지운 메뉴는 숨기고 표시만 남겨 되돌릴 수 있으며, 모든 변경은 이전 값과 함께 기록한다.
-- 주문·결제·배달앱 원장은 건드리지 않는다. 추가형.

alter table public.store_menu_items add column if not exists removed_at timestamptz;

create table if not exists public.store_menu_edit_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id),
  menu_item_id uuid not null references public.store_menu_items(id),
  actor_id uuid not null,
  action text not null check (action in ('created','edited','removed','restored')),
  before_item jsonb,
  after_item jsonb,
  created_at timestamptz not null default now()
);
create index if not exists store_menu_edit_events_item_idx on public.store_menu_edit_events(menu_item_id, created_at desc);
alter table public.store_menu_edit_events enable row level security;
revoke all on public.store_menu_edit_events from public, anon, authenticated, service_role;

create or replace function public.store_menu_require_store(p_slug text)
returns uuid language plpgsql stable security definer set search_path = pg_catalog, public as $fn$
declare v_store uuid;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  select s.id into v_store from public.stores s join public.store_user_sites us on us.store_id=s.id
   where lower(s.operating_space_slug)=lower(btrim(coalesce(p_slug,''))) and us.status='active' limit 1;
  if v_store is null or not public.can_manage_store_user_site(v_store) then
    raise exception 'store_owner_or_admin_required' using errcode='42501';
  end if;
  return v_store;
end;
$fn$;

create or replace function public.store_menu_item_save(p_slug text, p_item_id uuid, p_item jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $fn$
declare
  v_store uuid := public.store_menu_require_store(p_slug);
  v_name text := btrim(coalesce(p_item->>'name',''));
  v_category text := nullif(btrim(coalesce(p_item->>'category','')),'');
  v_desc text := nullif(btrim(coalesce(p_item->>'description','')),'');
  v_raw text := nullif(btrim(coalesce(p_item->>'price','')),'');
  v_price integer;
  v_visible boolean := coalesce(p_item->>'visible','') = 'true';
  v_old public.store_menu_items%rowtype;
  v_new public.store_menu_items%rowtype;
begin
  if length(v_name) not between 1 and 100 or length(coalesce(v_category,''))>60 or length(coalesce(v_desc,''))>300 then
    raise exception 'invalid_menu_text' using errcode='22023'; end if;
  if v_raw is not null then
    if v_raw !~ '^[0-9]{1,6}$' or v_raw::integer not between 1 and 500000 then raise exception 'invalid_menu_price' using errcode='22023'; end if;
    v_price := v_raw::integer;
  end if;
  if v_visible and v_price is null then raise exception 'menu_price_required' using errcode='22023'; end if;

  perform pg_advisory_xact_lock(hashtextextended(v_store::text||':menu',0));
  if exists(select 1 from public.store_menu_items m where m.store_id=v_store and m.removed_at is null
      and lower(btrim(m.canonical_name))=lower(v_name) and m.id is distinct from p_item_id) then
    raise exception 'menu_name_exists' using errcode='23505'; end if;

  if p_item_id is null then
    insert into public.store_menu_items(store_id,canonical_name,category,description,base_price,availability,source_basis,verified_at)
    values(v_store,v_name,v_category,v_desc,v_price,case when v_visible then 'available' else 'hidden' end,
      case when v_price is null then 'pending' else 'operator_verified' end,case when v_price is null then null else now() end)
    returning * into v_new;
  else
    select * into v_old from public.store_menu_items m where m.id=p_item_id and m.store_id=v_store and m.removed_at is null for update;
    if v_old.id is null then raise exception 'menu_item_not_found' using errcode='P0002'; end if;
    update public.store_menu_items m set canonical_name=v_name,category=v_category,description=v_desc,base_price=v_price,
      -- 품절은 화면에서 표시를 켜 두어도 품절로 남는다.
      availability=case when not v_visible then 'hidden' when v_old.availability='sold_out' then 'sold_out' else 'available' end,
      source_basis=case when v_price is null then 'pending' else 'operator_verified' end,
      verified_at=case when v_price is null then null else now() end,updated_at=now()
     where m.id=v_old.id returning * into v_new;
  end if;
  insert into public.store_menu_edit_events(store_id,menu_item_id,actor_id,action,before_item,after_item)
  values(v_store,v_new.id,auth.uid(),case when p_item_id is null then 'created' else 'edited' end,
    case when v_old.id is null then null else to_jsonb(v_old) end,to_jsonb(v_new));
  return jsonb_build_object('ok',true,'id',v_new.id);
end;
$fn$;

create or replace function public.store_menu_item_remove(p_slug text, p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $fn$
declare v_store uuid := public.store_menu_require_store(p_slug); v_old public.store_menu_items%rowtype;
begin
  select * into v_old from public.store_menu_items m where m.id=p_item_id and m.store_id=v_store and m.removed_at is null for update;
  if v_old.id is null then raise exception 'menu_item_not_found' using errcode='P0002'; end if;
  -- hidden + pending: 다른 화면의 「다시 표시」나 일괄 표시로도 고객에게 되살아나지 않는다.
  update public.store_menu_items set availability='hidden',source_basis='pending',verified_at=null,removed_at=now(),updated_at=now() where id=v_old.id;
  insert into public.store_menu_edit_events(store_id,menu_item_id,actor_id,action,before_item) values(v_store,v_old.id,auth.uid(),'removed',to_jsonb(v_old));
  return jsonb_build_object('ok',true,'id',v_old.id);
end;
$fn$;

create or replace function public.store_menu_item_restore(p_slug text, p_item_id uuid)
returns jsonb language plpgsql security definer set search_path = pg_catalog, public as $fn$
declare v_store uuid := public.store_menu_require_store(p_slug); v_row public.store_menu_items%rowtype; v_before jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended(v_store::text||':menu',0));
  select * into v_row from public.store_menu_items m where m.id=p_item_id and m.store_id=v_store and m.removed_at is not null for update;
  if v_row.id is null then raise exception 'menu_item_not_found' using errcode='P0002'; end if;
  if exists(select 1 from public.store_menu_items m where m.store_id=v_store and m.removed_at is null and lower(btrim(m.canonical_name))=lower(btrim(v_row.canonical_name))) then
    raise exception 'menu_name_exists' using errcode='23505'; end if;
  select e.before_item into v_before from public.store_menu_edit_events e where e.menu_item_id=v_row.id and e.action='removed' order by e.created_at desc limit 1;
  update public.store_menu_items set availability=v_before->>'availability',source_basis=v_before->>'source_basis',
    verified_at=(v_before->>'verified_at')::timestamptz,removed_at=null,updated_at=now() where id=v_row.id;
  insert into public.store_menu_edit_events(store_id,menu_item_id,actor_id,action,after_item) values(v_store,v_row.id,auth.uid(),'restored',v_before);
  return jsonb_build_object('ok',true,'id',v_row.id);
end;
$fn$;

-- 관리 화면 목록에서 지운 메뉴를 뺀다(그 밖의 내용은 그대로).
CREATE OR REPLACE FUNCTION public.store_operating_space_snapshot(p_operating_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'auth'
AS $function$
declare
  v_slug text := lower(trim(coalesce(p_operating_slug,'')));
  v_store record;
  v_role text;
  v_result jsonb;
begin
  if auth.uid() is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select s.* into v_store
    from public.stores s
   where lower(s.operating_space_slug) = v_slug
   limit 1;

  if v_store.id is null then
    raise exception 'workspace_not_found' using errcode = '22023';
  end if;
  if not public.has_store_private_access(v_store.id) then
    raise exception 'workspace_access_required' using errcode = '42501';
  end if;

  select coalesce(
    (select sm.role::text from public.store_members sm
      where sm.store_id = v_store.id and sm.user_id = auth.uid()
      order by case sm.role::text when 'store_owner' then 0 when 'store_staff' then 1 else 9 end
      limit 1),
    (select tm.role::text from public.tenant_members tm
      where tm.tenant_id = v_store.tenant_id and tm.user_id = auth.uid() and tm.status = 'active'
      order by case tm.role::text when 'platform_admin' then 0 when 'tenant_admin' then 1 else 9 end
      limit 1),
    'member'
  ) into v_role;

  select jsonb_build_object(
    'workspace_id', v_store.id,
    'slug', v_store.operating_space_slug,
    'name', v_store.name,
    'kind', 'store',
    'role', v_role,
    'store', jsonb_build_object(
      'id', v_store.id,
      'store_slug', v_store.slug,
      'name', v_store.name,
      'category', v_store.category,
      'address', v_store.public_address,
      'phone', v_store.public_phone,
      'business_hours', coalesce(v_store.business_hours,'{}'::jsonb),
      'description', v_store.public_description,
      'order_enabled', v_store.order_enabled
    ),
    'channels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'provider', c.provider,
        'display_name', c.display_name,
        'platform_store_name', c.platform_store_name,
        'connection_status', c.connection_status,
        'source_kind', c.source_kind,
        'minimum_order_amount', c.minimum_order_amount,
        'delivery_fee_min', c.delivery_fee_min,
        'delivery_fee_max', c.delivery_fee_max,
        'business_hours', c.business_hours,
        'last_synced_at', c.last_synced_at,
        'verified_at', c.verified_at
      ) order by c.display_name)
      from public.store_channel_profiles c
      where c.store_id = v_store.id
    ), '[]'::jsonb),
    'menu', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', m.id,
        'name', m.canonical_name,
        'category', m.category,
        'description', m.description,
        'base_price', m.base_price,
        'options', m.options,
        'image_url', m.image_url,
        'availability', m.availability,
        'source_basis', m.source_basis,
        'listings', coalesce((
          select jsonb_agg(jsonb_build_object(
            'provider', l.provider,
            'external_item_ref', l.external_item_ref,
            'name', l.listing_name,
            'description', l.listing_description,
            'price', l.listed_price,
            'options', l.options,
            'availability', l.availability,
            'source_kind', l.source_kind,
            'captured_at', l.captured_at,
            'last_synced_at', l.last_synced_at
          ) order by l.provider, l.listing_name)
          from public.store_channel_menu_listings l
          where l.store_id = v_store.id and l.menu_item_id = m.id
        ), '[]'::jsonb)
      ) order by coalesce(m.category,''), m.canonical_name)
      from public.store_menu_items m
      where m.store_id = v_store.id and m.removed_at is null
    ), '[]'::jsonb),
    'unmapped_channel_listings', coalesce((
      select jsonb_agg(jsonb_build_object(
        'provider', l.provider,
        'external_item_ref', l.external_item_ref,
        'name', l.listing_name,
        'price', l.listed_price,
        'availability', l.availability,
        'source_kind', l.source_kind,
        'captured_at', l.captured_at,
        'last_synced_at', l.last_synced_at
      ) order by l.provider, l.listing_name)
      from public.store_channel_menu_listings l
      where l.store_id = v_store.id and l.menu_item_id is null
    ), '[]'::jsonb),
    'summary', jsonb_build_object(
      'canonical_menu_count', (select count(*) from public.store_menu_items m where m.store_id = v_store.id and m.removed_at is null),
      'platform_listing_count', (select count(*) from public.store_channel_menu_listings l where l.store_id = v_store.id),
      'connected_channel_count', (select count(*) from public.store_channel_profiles c where c.store_id = v_store.id and c.connection_status in ('ready','active'))
    ),
    'data_policy', jsonb_build_object(
      'canonical_source', 'ekodi_store_menu_master',
      'external_channel_policy', 'official-contract-only',
      'synthetic_menu_data', false,
      'price_change_requires_human_approval', true
    )
  ) into v_result;

  return v_result;
end
$function$;

-- 운영의 기존 권한과 같다.
revoke all on function public.store_operating_space_snapshot(text) from public, anon;
grant execute on function public.store_operating_space_snapshot(text) to authenticated;
revoke all on function public.store_menu_require_store(text) from public, anon, authenticated, service_role;
revoke all on function public.store_menu_item_save(text,uuid,jsonb) from public, anon, service_role;
revoke all on function public.store_menu_item_remove(text,uuid) from public, anon, service_role;
revoke all on function public.store_menu_item_restore(text,uuid) from public, anon, service_role;
grant execute on function public.store_menu_item_save(text,uuid,jsonb) to authenticated;
grant execute on function public.store_menu_item_remove(text,uuid) to authenticated;
grant execute on function public.store_menu_item_restore(text,uuid) to authenticated;
