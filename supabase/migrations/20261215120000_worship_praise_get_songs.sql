-- EKODI-PRAISE-ORDER-002 (2026-12-15): the praise link also returns the meeting's current song list.
-- Owner instruction: the worship leader enters songs in tabs that follow the order of service.
-- The Sunday 찬양 칸 already carries fixed hymns (입례·회개·파송 …) chosen by the pastor; the link page
-- loads them into their tabs so a save rewrites the whole list instead of dropping them.
-- Only the 순서지 text of the token's own meeting is returned, as before only to a live token.

create or replace function public.worship_praise_get(p_token text)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare t public.church_worship_praise_tokens%rowtype; p public.church_worship_praise%rowtype; m record;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{40}$' or not public.worship_praise_token_ok(p_token) then
    return jsonb_build_object('ok', false, 'error', 'invalid_or_expired');
  end if;
  select * into t from public.church_worship_praise_tokens where token=p_token;
  select * into p from public.church_worship_praise where service_type=t.service_type and service_date=t.service_date;
  select service_name, title, scripture, songs, is_published into m from public.church_worship_materials
   where service_type=t.service_type and service_date=t.service_date;
  return jsonb_build_object(
    'ok', true,
    'site', case t.service_type when 'sunday' then 'church' else 'mission' end,
    'service_type', t.service_type, 'service_date', t.service_date,
    'service_name', coalesce(m.service_name, case t.service_type when 'sunday' then '에코디교회 주일모임' else '에코디 토요모임' end),
    'title', coalesce(m.title,''), 'scripture', coalesce(m.scripture,''),
    'published', coalesce(m.is_published,false),
    'songs', coalesce(m.songs,''),
    'items', p.items, 'slides_url', p.slides_url, 'contributor_name', p.contributor_name,
    'submitted_at', p.submitted_at, 'expires_at', p.expires_at);
end;
$$;
revoke all on function public.worship_praise_get(text) from public;
grant execute on function public.worship_praise_get(text) to anon, authenticated;
