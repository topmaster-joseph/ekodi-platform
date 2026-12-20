-- 2026-12-20 소유자 모바일 캡처: 최고관리자가 선교회 「행사 · 신청자」(성탄 신청현황)를 열면 ACTIVITY_ADMIN_FORBIDDEN.
-- 원인: 2026-12-06 platform_admin_single_rule 이후 current_site_activity_contexts()는 최고관리자에게
-- authorization_role='platform_admin'(그리고 customer-site 사이트만)을 돌려주는데, 행사 운영자 판정은
-- tenant_admin·store_owner만 인정했다. 원칙(2026-11-29): 최고관리자 2명은 모든 사이트에서 모든 권한.
-- 판정 규칙은 하나(ekodi_platform_admin_for_auth_user)만 쓰고, 사이트 운영자 판정은 그대로 둔다.
create or replace function public.activity_is_workspace_operator(p_tenant_id uuid)
returns boolean
language sql
stable
security definer
set search_path=public,auth,pg_temp
as $$
  select auth.uid() is not null
    and (
      public.ekodi_platform_admin_for_auth_user(auth.uid())
      or exists (
        select 1
        from jsonb_array_elements(public.current_site_activity_contexts()) as ctx
        where nullif(ctx->>'tenant_id','')::uuid=p_tenant_id
          and coalesce(ctx->>'authorization_role','') in ('tenant_admin','store_owner')
      )
    );
$$;
revoke all on function public.activity_is_workspace_operator(uuid) from public, anon, authenticated;
grant execute on function public.activity_is_workspace_operator(uuid) to service_role;
notify pgrst, 'reload schema';
