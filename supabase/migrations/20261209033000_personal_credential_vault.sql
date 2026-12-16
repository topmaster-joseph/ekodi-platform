-- PERSONAL-CREDENTIAL-VAULT-001 stage 1 (2026-12-09): owner canary of the My EKODI account vault.
-- Ciphertext only. Encryption/decryption happens in the ekodi-my Worker with a KEK held as a
-- Worker secret; Supabase never sees a plaintext secret or the KEK. Rows are owner-scoped by RLS.
-- There is no UPDATE path: an item is replaced by delete + insert so every change is audited.

create table if not exists public.personal_vault_keys (
  owner_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  vault_id uuid not null default gen_random_uuid() unique,
  wrapped_key text not null check (length(wrapped_key) between 40 and 200),
  wrapped_iv text not null check (length(wrapped_iv) between 12 and 40),
  key_version text not null check (length(key_version) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.personal_vault_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  vault_id uuid not null references public.personal_vault_keys(vault_id) on delete cascade,
  site_url text not null default '' check (length(site_url) <= 300),
  display_name text not null check (length(display_name) between 1 and 80),
  account_label text not null default '' check (length(account_label) <= 80),
  login_hint text not null default '' check (length(login_hint) <= 160),
  secret_kind text not null default 'password' check (secret_kind in ('password','recovery_code','api_key','totp_seed','secure_note')),
  secret_ciphertext text not null check (length(secret_ciphertext) between 20 and 12000),
  secret_iv text not null check (length(secret_iv) between 12 and 40),
  schema_version smallint not null default 1,
  note text not null default '' check (length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists personal_vault_items_owner_idx on public.personal_vault_items (owner_id, created_at desc);

create table if not exists public.personal_vault_audit (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id uuid,
  action text not null check (action in ('vault_created','item_created','item_revealed','item_deleted','reveal_denied')),
  at timestamptz not null default now()
);
create index if not exists personal_vault_audit_owner_idx on public.personal_vault_audit (owner_id, at desc);

alter table public.personal_vault_keys enable row level security;
alter table public.personal_vault_items enable row level security;
alter table public.personal_vault_audit enable row level security;
revoke all on table public.personal_vault_keys, public.personal_vault_items, public.personal_vault_audit from public, anon;
grant select, insert on table public.personal_vault_keys to authenticated;
grant select, insert, delete on table public.personal_vault_items to authenticated;
grant select, insert on table public.personal_vault_audit to authenticated;

drop policy if exists personal_vault_keys_owner_select on public.personal_vault_keys;
create policy personal_vault_keys_owner_select on public.personal_vault_keys for select to authenticated using (owner_id = auth.uid());
drop policy if exists personal_vault_keys_owner_insert on public.personal_vault_keys;
create policy personal_vault_keys_owner_insert on public.personal_vault_keys for insert to authenticated with check (owner_id = auth.uid());

drop policy if exists personal_vault_items_owner_select on public.personal_vault_items;
create policy personal_vault_items_owner_select on public.personal_vault_items for select to authenticated using (owner_id = auth.uid());
drop policy if exists personal_vault_items_owner_insert on public.personal_vault_items;
create policy personal_vault_items_owner_insert on public.personal_vault_items for insert to authenticated
  with check (owner_id = auth.uid() and exists (select 1 from public.personal_vault_keys k where k.vault_id = personal_vault_items.vault_id and k.owner_id = auth.uid()));
drop policy if exists personal_vault_items_owner_delete on public.personal_vault_items;
create policy personal_vault_items_owner_delete on public.personal_vault_items for delete to authenticated using (owner_id = auth.uid());

drop policy if exists personal_vault_audit_owner_select on public.personal_vault_audit;
create policy personal_vault_audit_owner_select on public.personal_vault_audit for select to authenticated using (owner_id = auth.uid());
drop policy if exists personal_vault_audit_owner_insert on public.personal_vault_audit;
create policy personal_vault_audit_owner_insert on public.personal_vault_audit for insert to authenticated with check (owner_id = auth.uid());
