-- SITE-AI-FLEET-INSPECTION-001 (owner approval 2026-12-31): 에코디 사이트들의 사이트AI 자체점검용 읽기 전용 역할.
-- `site_ai_auditor` lets the system verifier open the shared site admin screens. No policy or function grants it a
-- write: every write rule names tenant_admin/store_owner/platform_admin explicitly.
-- The one exception is rules that accept ANY active tenant member (private.has_tenant_access, e.g. public.stores),
-- so this role is kept out of tenant_members altogether, whatever login-sync code tries to mirror it there.
-- Additive and idempotent: no data change, no delete, no grant to anon/authenticated.

alter type public.app_role add value if not exists 'site_ai_auditor';

create or replace function public.ekodi_site_ai_auditor_never_member()
returns trigger
language plpgsql
set search_path to 'public'
as $$
begin
  return null;
end
$$;

revoke all on function public.ekodi_site_ai_auditor_never_member() from public, anon, authenticated;

create or replace trigger tenant_members_no_site_ai_auditor
  before insert or update of role on public.tenant_members
  for each row when (new.role::text = 'site_ai_auditor')
  execute function public.ekodi_site_ai_auditor_never_member();
