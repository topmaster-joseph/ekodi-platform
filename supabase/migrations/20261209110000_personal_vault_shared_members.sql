-- PERSONAL-CREDENTIAL-VAULT-001 stage 2 (2026-12-09): one vault shared by named members
-- (owner-approved: the two top administrators share the same vault contents).
-- Members are matched by the verified e-mail in their own Supabase session. Only the vault
-- owner can add or remove members. Ciphertext only, still no UPDATE path.

create table if not exists public.personal_vault_members (
  vault_id uuid not null references public.personal_vault_keys(vault_id) on delete cascade,
  member_email text not null check (member_email = lower(member_email) and member_email ~ '^[^[:space:]@,]+@[^[:space:]@,]+\.[a-z]{2,}$' and length(member_email) <= 254),
  added_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (vault_id, member_email)
);
alter table public.personal_vault_members enable row level security;
revoke all on table public.personal_vault_members from public, anon;
grant select, insert, delete on table public.personal_vault_members to authenticated;

create or replace function public.personal_vault_can_access(target_vault uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.personal_vault_keys k where k.vault_id = target_vault and k.owner_id = auth.uid())
      or exists (select 1 from public.personal_vault_members m where m.vault_id = target_vault
                 and m.member_email = lower(coalesce(auth.jwt() ->> 'email', '')) and m.member_email <> '');
$$;
revoke all on function public.personal_vault_can_access(uuid) from public, anon;
grant execute on function public.personal_vault_can_access(uuid) to authenticated;

create or replace function public.personal_vault_is_owner(target_vault uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.personal_vault_keys k where k.vault_id = target_vault and k.owner_id = auth.uid());
$$;
revoke all on function public.personal_vault_is_owner(uuid) from public, anon;
grant execute on function public.personal_vault_is_owner(uuid) to authenticated;

drop policy if exists personal_vault_members_select on public.personal_vault_members;
create policy personal_vault_members_select on public.personal_vault_members for select to authenticated
  using (public.personal_vault_is_owner(vault_id) or member_email = lower(coalesce(auth.jwt() ->> 'email', '')));
drop policy if exists personal_vault_members_owner_insert on public.personal_vault_members;
create policy personal_vault_members_owner_insert on public.personal_vault_members for insert to authenticated
  with check (public.personal_vault_is_owner(vault_id) and added_by = auth.uid());
drop policy if exists personal_vault_members_owner_delete on public.personal_vault_members;
create policy personal_vault_members_owner_delete on public.personal_vault_members for delete to authenticated
  using (public.personal_vault_is_owner(vault_id));

-- Keys and items become readable by vault members; writes stay inside an accessible vault.
drop policy if exists personal_vault_keys_owner_select on public.personal_vault_keys;
create policy personal_vault_keys_owner_select on public.personal_vault_keys for select to authenticated
  using (public.personal_vault_can_access(vault_id));

drop policy if exists personal_vault_items_owner_select on public.personal_vault_items;
create policy personal_vault_items_owner_select on public.personal_vault_items for select to authenticated
  using (public.personal_vault_can_access(vault_id));
drop policy if exists personal_vault_items_owner_insert on public.personal_vault_items;
create policy personal_vault_items_owner_insert on public.personal_vault_items for insert to authenticated
  with check (owner_id = auth.uid() and public.personal_vault_can_access(vault_id));
drop policy if exists personal_vault_items_owner_delete on public.personal_vault_items;
create policy personal_vault_items_owner_delete on public.personal_vault_items for delete to authenticated
  using (public.personal_vault_can_access(vault_id));

alter table public.personal_vault_audit drop constraint if exists personal_vault_audit_action_check;
alter table public.personal_vault_audit add constraint personal_vault_audit_action_check
  check (action in ('vault_created','item_created','item_revealed','item_deleted','reveal_denied','member_added','member_removed'));
