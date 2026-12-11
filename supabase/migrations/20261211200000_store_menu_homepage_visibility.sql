-- EKODI store homepage menu visibility (BBQ 무안청계점 · 피자마루 목포대점 and any store user site).
-- A store owner or tenant admin hides an HQ menu item the store does not carry, or shows it again.
-- Only the canonical store_menu_items.availability flag moves between 'available' and 'hidden';
-- prices, names, platform listings, orders and payments are never touched. Unapproved drafts
-- (source_basis='pending') can not be made public through this switch. Idempotent, additive.

begin;

create table if not exists public.store_menu_visibility_events (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete restrict,
  menu_item_id uuid not null references public.store_menu_items(id) on delete restrict,
  actor_id uuid not null,
  visible boolean not null,
  previous_availability text not null,
  created_at timestamptz not null default now()
);

alter table public.store_menu_visibility_events enable row level security;
revoke all on public.store_menu_visibility_events from public, anon, authenticated, service_role;

create or replace function public.store_menu_set_homepage_visibility(
  p_slug text,
  p_menu_item_ids uuid[],
  p_visible boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $store_menu_visibility$
declare
  v_slug text := lower(trim(coalesce(p_slug,'')));
  v_store_id uuid;
  v_changed integer := 0;
  v_skipped integer := 0;
  v_item public.store_menu_items%rowtype;
  v_target text := case when coalesce(p_visible,false) then 'available' else 'hidden' end;
begin
  if auth.uid() is null then raise exception 'authentication_required' using errcode='42501'; end if;
  if p_visible is null then raise exception 'visibility_required' using errcode='22023'; end if;
  if p_menu_item_ids is null or cardinality(p_menu_item_ids) < 1 or cardinality(p_menu_item_ids) > 400
    then raise exception 'menu_items_required' using errcode='22023'; end if;

  select s.id into v_store_id
    from public.stores s
    join public.store_user_sites us on us.store_id=s.id
   where lower(s.operating_space_slug)=v_slug and us.status='active'
   limit 1;
  if v_store_id is null or not public.can_manage_store_user_site(v_store_id)
    then raise exception 'store_owner_or_admin_required' using errcode='42501'; end if;

  for v_item in
    select * from public.store_menu_items
     where store_id=v_store_id and id = any(p_menu_item_ids)
     for update
  loop
    -- Sold-out and unknown rows keep their state; drafts never become public here.
    if v_item.availability not in ('available','hidden')
       or (p_visible and v_item.source_basis='pending')
       or v_item.availability=v_target then
      v_skipped := v_skipped + 1;
      continue;
    end if;
    update public.store_menu_items set availability=v_target where id=v_item.id;
    insert into public.store_menu_visibility_events(store_id,menu_item_id,actor_id,visible,previous_availability)
      values (v_store_id,v_item.id,auth.uid(),p_visible,v_item.availability);
    v_changed := v_changed + 1;
  end loop;

  return jsonb_build_object('ok',true,'visible',p_visible,'changed',v_changed,'skipped',v_skipped);
end;
$store_menu_visibility$;

revoke all on function public.store_menu_set_homepage_visibility(text,uuid[],boolean) from public, anon;
grant execute on function public.store_menu_set_homepage_visibility(text,uuid[],boolean) to authenticated;

comment on function public.store_menu_set_homepage_visibility(text,uuid[],boolean) is
  'Store owner/tenant admin hides or shows canonical menu items on the public store homepage and QR menu. No price, listing, order or payment change.';

commit;
