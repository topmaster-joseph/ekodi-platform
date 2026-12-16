-- EKODI-PRINT-PRICE-PRIVATE-001 (소유자 지시 2026-12-09): 외주처·원가는 내부 정보.
-- 원가표는 인쇄 관리자(print_service_operators active)만 보고 고친다. 고객과 결제 서버는
-- print_price_quote()로 판매가만 받는다. 원가·업체 데이터는 저장소에 두지 않고 운영 DB에서만 입력한다.
create table if not exists public.print_vendor_costs (
  product_key text primary key check (product_key in ('cards','flyers','banners','posters','stickers','booklets')),
  vendor_name text not null check (length(vendor_name) between 1 and 80),
  vendor_url text not null default '' check (vendor_url = '' or vendor_url ~ '^https://'),
  basis text not null check (basis in ('per_100','per_unit','per_m2')),
  unit_krw numeric(12,3) not null check (unit_krw > 0),
  min_krw integer not null default 0 check (min_krw >= 0),
  duplex_factor numeric(5,3) not null default 1 check (duplex_factor >= 1 and duplex_factor <= 3),
  source text not null default '' check (length(source) <= 400),
  updated_at timestamptz not null default now(),
  updated_by uuid
);
create table if not exists public.print_pricing_rule (
  id boolean primary key default true check (id),
  markup numeric(5,3) not null default 1.2 check (markup >= 1 and markup <= 3),
  min_margin_krw integer not null default 3000 check (min_margin_krw >= 0),
  card_fee_rate numeric(5,4) not null default 0.035 check (card_fee_rate >= 0 and card_fee_rate < 0.2),
  updated_at timestamptz not null default now()
);
insert into public.print_pricing_rule(id) values (true) on conflict (id) do nothing;

alter table public.print_vendor_costs enable row level security;
alter table public.print_pricing_rule enable row level security;
revoke all on table public.print_vendor_costs from anon, authenticated;
revoke all on table public.print_pricing_rule from anon, authenticated;
grant select, insert, update on table public.print_vendor_costs to authenticated;
grant select, update on table public.print_pricing_rule to authenticated;

create or replace function public.print_is_manager() returns boolean
language sql stable security definer set search_path = public as $$
  select exists(select 1 from public.print_service_operators o where o.user_id = auth.uid() and o.active)
$$;
revoke all on function public.print_is_manager() from public, anon;
grant execute on function public.print_is_manager() to authenticated;

drop policy if exists print_vendor_costs_manager on public.print_vendor_costs;
create policy print_vendor_costs_manager on public.print_vendor_costs for all to authenticated
  using (public.print_is_manager()) with check (public.print_is_manager());
drop policy if exists print_pricing_rule_manager on public.print_pricing_rule;
create policy print_pricing_rule_manager on public.print_pricing_rule for all to authenticated
  using (public.print_is_manager()) with check (public.print_is_manager());

-- 판매가 = max(원가합 × markup, 원가합 + 최소 마진), 원가합 = 외주 원가 ÷ (1 − 카드 수수료율), 10원 단위. 부가세 별도.
-- 관리자에게만 원가·업체를 함께 돌려준다.
create or replace function public.print_price_quote(p_product text, p_label text, p_qty integer, p_sides text default '단면')
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v public.print_vendor_costs; r public.print_pricing_rule; m text[]; area numeric; n integer; cost numeric; total numeric; sale integer;
begin
  if p_qty is null or p_qty < 1 or p_qty > 1000000 then return null; end if;
  select * into v from public.print_vendor_costs where product_key = p_product;
  if not found then return null; end if;
  select * into r from public.print_pricing_rule where id;
  if v.basis = 'per_m2' then
    m := regexp_match(coalesce(p_label,''), '(\d{2,5})\s*[×x*]\s*(\d{2,5})\s*mm', 'i');
    if m is null then return null; end if;
    area := (m[1]::numeric * m[2]::numeric) / 1000000;
    cost := area * v.unit_krw * p_qty;
  elsif v.basis = 'per_100' then
    cost := ceil(p_qty / 100.0) * v.unit_krw;
  else
    m := regexp_match(coalesce(p_label,''), '(\d+)\s*분할');
    n := coalesce(nullif(m[1],'')::integer, 1);
    cost := v.unit_krw * ceil(p_qty::numeric / greatest(n,1));
  end if;
  if p_sides = '양면' then cost := cost * v.duplex_factor; end if;
  cost := round(greatest(cost, v.min_krw) / 10) * 10;
  total := cost / (1 - r.card_fee_rate);
  sale := (round(greatest(total * r.markup, total + r.min_margin_krw) / 10) * 10)::integer;
  if public.print_is_manager() then
    return jsonb_build_object('sale', sale, 'cost', cost::integer, 'vendor', v.vendor_name, 'url', v.vendor_url, 'source', v.source);
  end if;
  return jsonb_build_object('sale', sale);
end $$;
revoke all on function public.print_price_quote(text, text, integer, text) from public;
grant execute on function public.print_price_quote(text, text, integer, text) to anon, authenticated;

-- 품목 카드의 "○○원~": 최소 원가 기준 판매가만.
create or replace function public.print_price_from() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(v.product_key,
    (round(greatest((v.min_krw / (1 - r.card_fee_rate)) * r.markup, v.min_krw / (1 - r.card_fee_rate) + r.min_margin_krw) / 10) * 10)::integer), '{}'::jsonb)
  from public.print_vendor_costs v cross join public.print_pricing_rule r where r.id and v.min_krw > 0
$$;
revoke all on function public.print_price_from() from public;
grant execute on function public.print_price_from() to anon, authenticated;
