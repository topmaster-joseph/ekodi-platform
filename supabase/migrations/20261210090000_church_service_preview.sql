-- EKODI-CHURCHES-007 (2026-12-10, owner approval "승인"): representative preview links for pre-built
-- private church sites (church type of the homepage subscription).
-- - Issuing/revoking is limited to the platform homepage-subscription administrator.
-- - A link token is 256 bits from two gen_random_uuid() values; only its SHA-256 is stored, so the
--   database never holds a usable link. Lifetime 1..14 days, revocable per church.
-- - church_service_preview(slug, token) is the only anonymous entry point. It returns the church's
--   public-safe fields (name, presbytery, district, denomination) for a valid, unexpired, unrevoked
--   token and NULL otherwise, so a wrong slug and a wrong token look the same.
-- - Address, pastor and contact are never returned here.

create table if not exists church_service.preview_tokens (
  id bigint generated always as identity primary key,
  registry_id bigint not null references church_service.registry(id) on delete cascade,
  token_hash bytea not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  issued_by uuid,
  note text,
  created_at timestamptz not null default now()
);
alter table church_service.preview_tokens enable row level security;
revoke all on table church_service.preview_tokens from public, anon, authenticated, service_role;
create index if not exists preview_tokens_registry_idx on church_service.preview_tokens (registry_id);

create or replace function public.church_service_issue_preview(p_registry_id bigint, p_days integer default 7, p_note text default null)
returns jsonb language plpgsql volatile security definer set search_path = public, church_service as $$
declare v_row church_service.registry%rowtype; v_token text; v_days int := least(greatest(coalesce(p_days, 7), 1), 14); v_exp timestamptz;
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select * into v_row from church_service.registry where id = p_registry_id for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_row.site_state not in ('draft', 'preview', 'approved') then return jsonb_build_object('ok', false, 'error', 'not_previewable'); end if;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  v_exp := now() + make_interval(days => v_days);
  insert into church_service.preview_tokens (registry_id, token_hash, expires_at, issued_by, note)
  values (v_row.id, sha256(convert_to(v_token, 'UTF8')), v_exp, auth.uid(), left(nullif(trim(coalesce(p_note, '')), ''), 200));
  update church_service.registry set site_state = case when site_state = 'draft' then 'preview' else site_state end, updated_at = now() where id = v_row.id;
  return jsonb_build_object('ok', true, 'url', 'https://ekodi.kr/churches/preview/' || v_row.private_slug || '?t=' || v_token, 'expires_at', v_exp, 'church', v_row.name);
end $$;

create or replace function public.church_service_revoke_previews(p_registry_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, church_service as $$
declare v_count int;
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  update church_service.preview_tokens set revoked_at = now() where registry_id = p_registry_id and revoked_at is null;
  get diagnostics v_count = row_count;
  return jsonb_build_object('ok', true, 'revoked', v_count);
end $$;

create or replace function public.church_service_preview(p_slug text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public, church_service as $$
declare v jsonb;
begin
  if p_slug is null or p_token is null or p_slug !~ '^ch-[abcdefghijkmnpqrstuvwxyz23456789]{10}$' or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select jsonb_build_object('name', r.name, 'presbytery', r.presbytery, 'district', r.district, 'denomination', r.denomination,
           'denomination_detail', r.denomination_detail, 'site_state', r.site_state, 'expires_at', t.expires_at)
    into v
    from church_service.registry r
    join church_service.preview_tokens t on t.registry_id = r.id
   where r.private_slug = p_slug
     and r.site_state in ('preview', 'approved')
     and t.token_hash = sha256(convert_to(p_token, 'UTF8'))
     and t.revoked_at is null
     and t.expires_at > now()
   limit 1;
  return v;
end $$;

revoke all on function public.church_service_issue_preview(bigint, integer, text) from public;
revoke all on function public.church_service_revoke_previews(bigint) from public;
revoke all on function public.church_service_preview(text, text) from public;
grant execute on function public.church_service_issue_preview(bigint, integer, text) to authenticated;
grant execute on function public.church_service_revoke_previews(bigint) to authenticated;
grant execute on function public.church_service_preview(text, text) to anon, authenticated;
