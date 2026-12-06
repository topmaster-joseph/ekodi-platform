-- 2026-12-05 owner decision: 최고관리자(플랫폼 관리자)는 모든 사이트에서 모든 권한을 가진다.
-- 이미 최고관리자로 로그인한 계정은 운영공간마다 별도 운영권을 받지 않아도 바로 관리 화면을 연다.
--
-- Platform authority mirrors access-api platformAdmin(): a server-granted profiles.platform_admin
-- on one of the Person's auth users AND an active, verified Google identity on the same Person.
-- A Kakao/Naver/email-only Person can never become platform admin through this function.
-- Platform rows are marked authority_scope='platform' and platform_admin_active=true so UIs
-- (e.g. My EKODI activity list) can tell them apart from explicit site grants.
create or replace function public.current_site_activity_contexts()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_user_id uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt()->>'email',''));
  v_person_id uuid;
  v_platform_admin boolean := false;
  v_result jsonb;
begin
  if v_user_id is null or v_email = '' then
    return '[]'::jsonb;
  end if;

  select person_id
    into v_person_id
    from public.login_identities
   where auth_user_id = v_user_id
     and status = 'active'
   limit 1;

  if v_person_id is not null then
    select exists (
             select 1
               from public.profiles p
               join public.login_identities li on li.auth_user_id = p.user_id
              where li.person_id = v_person_id
                and li.status = 'active'
                and p.platform_admin = true
           )
       and exists (
             select 1
               from public.login_identities g
              where g.person_id = v_person_id
                and g.provider = 'google'
                and g.status = 'active'
                and g.email_verified
           )
      into v_platform_admin;
  end if;

  if v_platform_admin then
    select coalesce(jsonb_agg(jsonb_build_object(
      'workspace_key', 'tenant:' || t.id::text,
      'site', coalesce(nullif(t.settings->>'site_key',''), t.slug),
      'tenant_id', t.id,
      'tenant', t.slug,
      'workspace_name', t.name,
      'workspace_kind', t.kind,
      'authorization_role', 'platform_admin',
      'activity_role', 'platform_admin',
      'activity_role_label', '최고관리자',
      'authority_scope', 'platform',
      'platform_admin_active', true,
      'operating_model', coalesce(t.settings->>'operating_model','customer-site')
    ) order by t.name), '[]'::jsonb)
      into v_result
      from public.tenants t
     where coalesce(t.settings->>'operating_model','') = 'customer-site';
    return v_result;
  end if;

  with identity_scope as (
    select lower(li.email) as email
      from public.login_identities li
     where v_person_id is not null
       and li.person_id = v_person_id
       and li.status = 'active'
    union
    select v_email
  ),
  ranked as (
    select
      r.site_key,
      r.tenant_id,
      r.role::text as authorization_role,
      t.slug as tenant_slug,
      t.name as tenant_name,
      t.kind as tenant_kind,
      t.settings,
      row_number() over (
        partition by r.site_key, r.tenant_id
        order by
          case r.status when 'active' then 0 else 1 end,
          case r.role::text
            when 'tenant_admin' then 0
            when 'store_owner' then 1
            when 'store_staff' then 2
            when 'member' then 3
            else 4
          end,
          r.created_at
      ) as rn
    from public.site_access_registry r
    join identity_scope i on lower(r.email) = i.email
    join public.tenants t on t.id = r.tenant_id
   where r.status in ('pre_registered','active')
     and coalesce(t.settings->>'operating_model','') = 'customer-site'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'workspace_key', 'tenant:' || tenant_id::text,
    'site', site_key,
    'tenant_id', tenant_id,
    'tenant', tenant_slug,
    'workspace_name', tenant_name,
    'workspace_kind', tenant_kind,
    'authorization_role', authorization_role,
    'activity_role', coalesce(nullif(settings->>'default_activity_role',''), authorization_role),
    'activity_role_label', coalesce(nullif(settings->>'default_activity_role_label',''), authorization_role),
    'authority_scope', 'tenant',
    'platform_admin_active', false,
    'operating_model', coalesce(settings->>'operating_model','customer-site')
  ) order by tenant_name, site_key), '[]'::jsonb)
    into v_result
    from ranked
   where rn = 1;

  return v_result;
end
$$;

revoke execute on function public.current_site_activity_contexts() from anon;
revoke execute on function public.current_site_activity_contexts() from public;
grant execute on function public.current_site_activity_contexts() to authenticated;
grant execute on function public.current_site_activity_contexts() to service_role;
