-- Minimal stand-in for the Supabase objects the mission trip migration depends on.
-- Used only by test/mission-trip-module.test.mjs against a disposable local PostgreSQL.
do $$ begin
  if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
  if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
  if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
end $$;
create schema auth; create schema private;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid',true),'')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('test.role',true),''),'anon') $$;
create table public.tenants(id uuid primary key default gen_random_uuid(),slug text unique not null);
create table public.people(id uuid primary key default gen_random_uuid(),display_name text);
create table public.login_identities(person_id uuid references public.people(id),auth_user_id uuid unique,status text default 'active');
create function private.current_person_id() returns uuid language sql stable security definer set search_path=public,auth as $$
  select li.person_id from public.login_identities li where li.auth_user_id=auth.uid() and li.status='active' limit 1 $$;
grant usage on schema private,auth to authenticated,anon;
grant execute on function private.current_person_id() to authenticated;
create table public.activities(id uuid primary key default gen_random_uuid(),workspace_tenant_id uuid not null references public.tenants(id),activity_key text not null,
  activity_type text not null default 'event',title text not null,summary text not null default '',starts_at timestamptz,ends_at timestamptz,venue text not null default '',
  capacity integer check (capacity is null or capacity>0),status text not null default 'draft' check (status in ('draft','review','published','closed','archived')),
  visibility text not null default 'private' check (visibility in ('private','workspace','public')),registration_open boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,created_by uuid,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),unique(workspace_tenant_id,activity_key));
create table public.activity_participations(id uuid primary key default gen_random_uuid(),activity_id uuid not null references public.activities(id) on delete cascade,
  person_id uuid not null references public.people(id),source_channel text not null default 'website' check (source_channel in ('website','qr','google_form','admin','import','api')),
  source_ref text not null default '',status text not null default 'applied' check (status in ('applied','waitlist','confirmed','attended','no_show','cancelled')),
  participant_role text not null default 'participant',party_size integer not null default 1 check (party_size between 1 and 20),companions jsonb not null default '[]'::jsonb,
  language text not null default 'ko',dietary_notes text not null default '',support_notes text not null default '',privacy_consent boolean not null default false,
  submitted_at timestamptz not null default now(),cancelled_at timestamptz,updated_at timestamptz not null default now(),unique(activity_id,person_id));
create table public.audit_rows(action text);
create function public.activity_is_workspace_operator(p_tenant_id uuid) returns boolean language sql stable as $$
  select auth.uid() is not null and coalesce(current_setting('test.operator',true),'')='on' $$;
create function public.activity_record_participation_audit(p_activity_id uuid,p_participation_id uuid,p_action text,p_before jsonb,p_after jsonb,p_source_channel text)
returns void language sql security definer as $$ insert into public.audit_rows values(p_action) $$;
create function public.activity_registration_is_open(p_activity public.activities) returns boolean language sql stable as $$
  select p_activity.status='published' and p_activity.visibility='public' and p_activity.registration_open and (p_activity.ends_at is null or p_activity.ends_at>now()) $$;
create function public.activity_block_closed_public_registration() returns trigger language plpgsql security definer as $$
declare v public.activities%rowtype; begin
  if new.source_channel in ('admin','import') then return new; end if;
  select * into v from public.activities where id=new.activity_id;
  if not found or not public.activity_registration_is_open(v) then raise exception 'APPLICATION_CLOSED'; end if; return new; end $$;
create trigger activity_public_registration_close_guard before insert or update on public.activity_participations for each row execute function public.activity_block_closed_public_registration();
insert into public.tenants(slug) values('ekodimission'),('ekodi-church');
