-- TEST-ONLY schema baseline for ephemeral Local Supabase CI.
-- This file mirrors only existing production objects required to validate
-- new identity/workspace/Business OS migrations. It is never applied to production.

create extension if not exists pgcrypto with schema extensions;

do $$
begin
  create type public.app_role as enum (
    'platform_admin',
    'tenant_admin',
    'store_owner',
    'store_staff',
    'member',
    'customer'
  );
exception
  when duplicate_object then null;
end
$$;

do $$
begin
  create type public.order_status as enum (
    'draft','pending','confirmed','preparing','ready','completed','cancelled'
  );
exception
  when duplicate_object then null;
end
$$;

create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  platform_admin boolean not null default false,
  created_at timestamptz not null default now(),
  phone text
);

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  status text not null default 'active',
  created_at timestamptz not null default now(),
  kind text not null default 'association',
  settings jsonb not null default '{}'::jsonb
);

create table if not exists public.tenant_members (
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  status text not null default 'active',
  primary key (tenant_id, user_id, role)
);

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  slug text not null,
  name text not null,
  category text,
  public_address text,
  public_phone text,
  business_hours jsonb not null default '{}'::jsonb,
  public_description text,
  is_published boolean not null default false,
  order_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.store_members (
  store_id uuid not null references public.stores(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  primary key (store_id, user_id, role)
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  order_no text not null,
  customer_user_id uuid references auth.users(id) on delete set null,
  customer_name text,
  customer_phone text,
  fulfillment_type text not null default 'pickup',
  table_ref text,
  subtotal integer not null default 0,
  discount integer not null default 0,
  delivery_fee integer not null default 0,
  total integer not null default 0,
  status public.order_status not null default 'pending',
  source text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.site_access_registry (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  site_key text not null,
  tenant_id uuid references public.tenants(id) on delete cascade,
  role public.app_role not null default 'member',
  status text not null default 'active'
    check (status in ('pre_registered','active','suspended','revoked')),
  source text not null default 'manual',
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  plan text not null default 'standard',
  unique (email, site_key, tenant_id, role)
);

-- Mirrors the existing production table (created before the migration cutover);
-- 20261215160000_operator_online_application_alerts.sql reads it.
create table if not exists public.site_access_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  email text not null,
  site_key text not null,
  tenant_id uuid references public.tenants(id) on delete cascade,
  requested_role public.app_role not null default 'member',
  status text not null default 'pending'
    check (status in ('pending','approved','rejected','withdrawn')),
  applicant_note text,
  admin_note text,
  reviewed_by uuid references auth.users(id),
  requested_at timestamptz not null default now(),
  reviewed_at timestamptz,
  requested_plan text not null default 'standard',
  business_name text,
  contact_phone text,
  business_number text
);

-- Production tables created outside the repository migrations. Only the columns
-- that repository functions read or write are mirrored.
create table if not exists public.cgma_assembly_2026 (id integer primary key, revision bigint not null default 0, draft jsonb, draft_editor uuid,
  published jsonb, opinions jsonb, attendance jsonb not null default '{}'::jsonb, preparation jsonb, documents jsonb, survey_open boolean, survey_votes jsonb);
create table if not exists public.audit_logs (id bigint generated always as identity primary key, tenant_id uuid, store_id uuid, actor_user_id uuid,
  action text not null, entity_type text, entity_id text, metadata jsonb not null default '{}'::jsonb, created_at timestamptz not null default now());
alter table public.audit_logs enable row level security;
create table if not exists public.cgma_admin_audit (id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid,
  actor_kind text not null, subject text not null, subject_id text, action text not null, changes jsonb);
alter table public.cgma_admin_audit enable row level security;
-- TEST-ONLY stand-in: production returns the caller's view of the assembly row.
create or replace function public.cgma_assembly_2026_read() returns jsonb language sql stable security definer set search_path=pg_catalog as $$
  select to_jsonb(a) - 'attendance' from public.cgma_assembly_2026 a where a.id=1 $$;
revoke all on function public.cgma_assembly_2026_read() from public, anon, authenticated, service_role;
create table if not exists public.cgma_ai_edu_2026_applications (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now());
create table if not exists public.cgma_festival_2026_booth (receipt uuid primary key default gen_random_uuid(), created_at timestamptz not null default now());
create table if not exists public.cgma_festival_2026_coupon_merchant (receipt uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), intake_source text);
alter table public.cgma_assembly_2026 enable row level security;
alter table public.cgma_ai_edu_2026_applications enable row level security;
alter table public.cgma_festival_2026_booth enable row level security;
alter table public.cgma_festival_2026_coupon_merchant enable row level security;

create table if not exists public.identity_challenges (
  nonce_hash text primary key,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- Production exposes these public helpers through private, security-definer
-- implementations. The ephemeral baseline reproduces the effective access rules
-- required by migration contracts without copying production internals.
create or replace function public.has_tenant_access(p_tenant uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists(
    select 1 from public.profiles p
     where p.user_id = auth.uid() and p.platform_admin = true
  ) or exists(
    select 1 from public.tenant_members tm
     where tm.tenant_id = p_tenant
       and tm.user_id = auth.uid()
       and tm.status = 'active'
       and tm.role in ('platform_admin','tenant_admin','store_owner','store_staff','member')
  );
$$;

create or replace function public.has_store_access(p_store uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists(
    select 1 from public.profiles p
     where p.user_id = auth.uid() and p.platform_admin = true
  ) or exists(
    select 1 from public.store_members sm
     where sm.store_id = p_store and sm.user_id = auth.uid()
  ) or exists(
    select 1
      from public.stores s
      join public.tenant_members tm on tm.tenant_id = s.tenant_id
     where s.id = p_store
       and tm.user_id = auth.uid()
       and tm.status = 'active'
       and tm.role in ('platform_admin','tenant_admin')
  );
$$;

create or replace function public.has_store_private_access(p_store uuid)
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists(
    select 1 from public.profiles p
     where p.user_id = auth.uid() and p.platform_admin = true
  ) or exists(
    select 1 from public.store_members sm
     where sm.store_id = p_store
       and sm.user_id = auth.uid()
       and sm.role in ('store_owner','store_staff')
  ) or exists(
    select 1
      from public.stores s
      join public.tenant_members tm on tm.tenant_id = s.tenant_id
     where s.id = p_store
       and tm.user_id = auth.uid()
       and tm.status = 'active'
       and tm.role in ('platform_admin','tenant_admin')
  );
$$;

alter table public.profiles enable row level security;
alter table public.tenants enable row level security;
alter table public.tenant_members enable row level security;
alter table public.stores enable row level security;
alter table public.store_members enable row level security;
alter table public.orders enable row level security;
alter table public.site_access_registry enable row level security;
alter table public.site_access_requests enable row level security;
alter table public.identity_challenges enable row level security;