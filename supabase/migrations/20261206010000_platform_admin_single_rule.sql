-- 2026-12-06: 헤더가 「사이트관리·전체관리」를 보여 준 계정은 관리 화면에서도 같은 판정을 받아야 한다.
-- access-api platformAdmin()과 정확히 같은 규칙을 DB에 한 번만 둔다(규칙이 둘로 갈라지지 않게).
--   1) 같은 EKODI Person에 활성·확인된 Google 로그인이 있고 그 이메일이 계정의 확인된 이메일이어야 한다.
--   2) 그 Person의 로그인 중 하나에 profiles.platform_admin = true 이거나,
--      위 Google 이메일이 최고관리자 복구 목록(access-api BOOTSTRAP_SUPER_ADMIN_EMAILS)에 있어야 한다.
create or replace function public.ekodi_platform_admin_for_auth_user(p_auth_user_id uuid)
returns boolean
language plpgsql
stable
security definer
set search_path = public, auth
as $$
declare
  v_account jsonb;
  v_person_id uuid;
  v_google_emails text[];
begin
  if p_auth_user_id is null then
    return false;
  end if;
  v_account := public.ekodi_account_for_auth_user(p_auth_user_id);
  v_person_id := nullif(v_account->>'person_id','')::uuid;
  if v_person_id is null then
    return false;
  end if;

  select coalesce(array_agg(distinct lower(li.email)), '{}')
    into v_google_emails
    from public.login_identities li
   where li.person_id = v_person_id
     and li.provider = 'google'
     and li.status = 'active'
     and li.email_verified
     and lower(li.email) in (select lower(value) from jsonb_array_elements_text(coalesce(v_account->'verified_emails','[]'::jsonb)));

  if coalesce(array_length(v_google_emails, 1), 0) = 0 then
    return false;
  end if;

  if exists (
    select 1
      from public.profiles p
     where p.platform_admin = true
       and p.user_id in (select value::uuid from jsonb_array_elements_text(coalesce(v_account->'auth_user_ids','[]'::jsonb)))
  ) then
    return true;
  end if;

  return v_google_emails && array['topmaster.joseph@gmail.com','joseph@ekodi.kr']::text[];
end
$$;

revoke all on function public.ekodi_platform_admin_for_auth_user(uuid) from public, anon, authenticated;
grant execute on function public.ekodi_platform_admin_for_auth_user(uuid) to service_role;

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

  v_platform_admin := public.ekodi_platform_admin_for_auth_user(v_user_id);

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
