-- Read-only postflight for PERSONAL-CREDENTIAL-VAULT-001 stage 1. Returns booleans only.
select jsonb_build_object(
  'keys_rls', (select relrowsecurity from pg_class where oid = 'public.personal_vault_keys'::regclass),
  'items_rls', (select relrowsecurity from pg_class where oid = 'public.personal_vault_items'::regclass),
  'audit_rls', (select relrowsecurity from pg_class where oid = 'public.personal_vault_audit'::regclass),
  'anon_no_items', not has_table_privilege('anon', 'public.personal_vault_items', 'select'),
  'no_update', not has_table_privilege('authenticated', 'public.personal_vault_items', 'update'),
  'members_rls', (select relrowsecurity from pg_class where oid = 'public.personal_vault_members'::regclass),
  'anon_no_members', not has_table_privilege('anon', 'public.personal_vault_members', 'select'),
  'no_plaintext_column', not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'personal_vault_items' and column_name in ('password','secret','plaintext'))
) as result;
