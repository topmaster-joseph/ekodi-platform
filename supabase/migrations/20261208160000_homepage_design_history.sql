-- EKODI-CHURCHES-004 (2026-12-08, issue #11544 phase 3): design version history for every homepage site
-- (church sites included). Before: one-step "previous design" only. After: the last 30 saved designs per
-- site can be listed, restored to any of them, and a design can be copied to another site the same person
-- manages. Content is untouched: only homepage_sites.design changes.
-- Every restore/copy goes through public.homepage_design_save, so plan limits, validation, optimistic
-- revision checks and homepage_can_manage stay the single authority. The table has RLS on and no
-- policies: it is reachable only through the security-definer functions below.

create table if not exists public.homepage_design_history (
  id bigint generated always as identity primary key,
  slug text not null,
  revision integer not null,
  design jsonb not null,
  saved_at timestamptz not null default now(),
  saved_by uuid,
  unique (slug, revision)
);
alter table public.homepage_design_history enable row level security;
revoke all on table public.homepage_design_history from public, anon, authenticated, service_role;
create index if not exists homepage_design_history_slug_idx on public.homepage_design_history (slug, revision desc);

create or replace function public.homepage_design_history_capture()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.design is distinct from old.design and new.design is not null and new.design <> '{}'::jsonb then
    insert into public.homepage_design_history (slug, revision, design, saved_by)
    values (new.slug, new.design_revision, new.design, auth.uid())
    on conflict (slug, revision) do nothing;
    delete from public.homepage_design_history h
     where h.slug = new.slug
       and h.revision not in (select revision from public.homepage_design_history where slug = new.slug order by revision desc limit 30);
  end if;
  return new;
end $$;
revoke all on function public.homepage_design_history_capture() from public;

drop trigger if exists homepage_design_history_capture on public.homepage_sites;
create trigger homepage_design_history_capture
  after update of design on public.homepage_sites
  for each row execute function public.homepage_design_history_capture();

create or replace function public.homepage_design_history_list(p_slug text)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_slug text := lower(trim(p_slug));
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object('ok', true, 'versions', coalesce((
    select jsonb_agg(jsonb_build_object('revision', h.revision, 'saved_at', h.saved_at,
             'field', h.design->>'field', 'index', h.design->'index', 'theme', h.design->'theme') order by h.revision desc)
      from public.homepage_design_history h where h.slug = v_slug), '[]'::jsonb));
end $$;

create or replace function public.homepage_design_restore_revision(p_slug text, p_revision integer, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_slug text := lower(trim(p_slug)); v_design jsonb;
begin
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select design into v_design from public.homepage_design_history where slug = v_slug and revision = p_revision;
  if v_design is null then return jsonb_build_object('ok', false, 'error', 'revision_not_found'); end if;
  return public.homepage_design_save(v_slug, v_design - 'version', p_expected_revision, false);
end $$;

create or replace function public.homepage_design_copy(p_from_slug text, p_to_slug text, p_expected_revision integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_from text := lower(trim(p_from_slug)); v_to text := lower(trim(p_to_slug)); v_design jsonb;
begin
  if v_from = v_to then return jsonb_build_object('ok', false, 'error', 'same_site'); end if;
  if not public.homepage_can_manage(v_from) or not public.homepage_can_manage(v_to) then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  select design into v_design from public.homepage_sites where slug = v_from;
  if v_design is null or v_design = '{}'::jsonb then return jsonb_build_object('ok', false, 'error', 'no_design'); end if;
  return public.homepage_design_save(v_to, v_design - 'version', p_expected_revision, false);
end $$;

revoke all on function public.homepage_design_history_list(text) from public;
revoke all on function public.homepage_design_restore_revision(text, integer, integer) from public;
revoke all on function public.homepage_design_copy(text, text, integer) from public;
grant execute on function public.homepage_design_history_list(text) to authenticated;
grant execute on function public.homepage_design_restore_revision(text, integer, integer) to authenticated;
grant execute on function public.homepage_design_copy(text, text, integer) to authenticated;
