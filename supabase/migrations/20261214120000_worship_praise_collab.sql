-- EKODI worship praise collaboration links (EKODI-PRAISE-COLLAB-001, 2026-12-14).
-- Owner instruction: the person who prepares the songs works through a dedicated link —
-- enters the order and song titles, links the Google Slides file for the whole service flow,
-- and/or uploads one image per song. Same structure for 에코디교회(주일모임, sunday) and
-- 에코디선교회(토요모임, saturday).
--
-- Principles:
--  * The link carries a random token issued only by that site's tenant_admin
--    (sunday → site_key church, saturday → site_key mission). No account is needed to use it.
--  * A link is bound to one meeting (service_type + service_date), expires the day after the
--    meeting, and is invalidated when a manager issues a new one (rotation) or revokes it.
--  * Submissions never publish anything. While the meeting row is still unpublished, the song
--    list is copied into church_worship_materials.songs so the 순서지/주보·PPT generators see it;
--    the manager still presses '최종 검토 완료 · 공개'. Published rows are never touched.
--  * Song images live in a private bucket under the token's folder, 5 MB, jpeg/png/webp,
--    at most 40 files per link. Link holders upload but never list or read; only managers read.

create table if not exists public.church_worship_praise (
  service_type text not null check (service_type in ('sunday','saturday')),
  service_date date not null,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items)='array'),
  slides_url text not null default '',
  contributor_name text not null default '',
  submitted_at timestamptz,
  submit_count integer not null default 0,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now(),
  primary key (service_type, service_date)
);

create table if not exists public.church_worship_praise_tokens (
  token text primary key check (token ~ '^[a-f0-9]{40}$'),
  service_type text not null,
  service_date date not null,
  issued_by uuid references auth.users(id) on delete set null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  foreign key (service_type, service_date)
    references public.church_worship_praise(service_type, service_date) on delete cascade
);
create index if not exists church_worship_praise_tokens_service
  on public.church_worship_praise_tokens(service_type, service_date);

alter table public.church_worship_praise enable row level security;
alter table public.church_worship_praise_tokens enable row level security;
revoke all on public.church_worship_praise from anon, authenticated;
-- Tokens are read only through the security-definer functions below; no Data API role reads them.
revoke all on public.church_worship_praise_tokens from anon, authenticated, service_role;

-- Manager check for one meeting type.
create or replace function public.worship_praise_is_admin(p_service_type text)
returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select exists (
    select 1 from public.site_access_registry r
    where lower(r.email)=lower(coalesce((select auth.jwt())->>'email',''))
      and r.site_key = case p_service_type when 'sunday' then 'church' when 'saturday' then 'mission' end
      and r.status='active' and r.role::text='tenant_admin'
  )
$$;
revoke all on function public.worship_praise_is_admin(text) from public, anon;
grant execute on function public.worship_praise_is_admin(text) to authenticated;

drop policy if exists "worship praise managers read" on public.church_worship_praise;
create policy "worship praise managers read" on public.church_worship_praise
  for select to authenticated using ((select public.worship_praise_is_admin(service_type)));
grant select on public.church_worship_praise to authenticated;

-- A live token: issued, not revoked, meeting link not expired.
create or replace function public.worship_praise_token_ok(p_token text)
returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select exists (
    select 1 from public.church_worship_praise_tokens t
    join public.church_worship_praise p using (service_type, service_date)
    where t.token=p_token and t.revoked_at is null and p.expires_at>now()
  )
$$;
revoke all on function public.worship_praise_token_ok(text) from public;
grant execute on function public.worship_praise_token_ok(text) to anon, authenticated;

-- Upload gate used by the storage policy: live token and fewer than 40 files in its folder.
create or replace function public.worship_praise_upload_ok(p_token text)
returns boolean language sql stable security definer
set search_path=pg_catalog,public,storage as $$
  select public.worship_praise_token_ok(p_token)
     and (select count(*) from storage.objects o
          where o.bucket_id='worship-praise' and o.name like p_token||'/%') < 40
$$;
revoke all on function public.worship_praise_upload_ok(text) from public;
grant execute on function public.worship_praise_upload_ok(text) to anon, authenticated;

-- Storage read gate: managers of the meeting the folder belongs to, only. Link holders do not
-- get read access: a token-based read policy would let anyone list the bucket and learn every
-- live token from the folder names.
create or replace function public.worship_praise_folder_readable(p_folder text)
returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select exists (select 1 from public.church_worship_praise_tokens t
                 where t.token=p_folder and public.worship_praise_is_admin(t.service_type))
$$;
revoke all on function public.worship_praise_folder_readable(text) from public, anon;
grant execute on function public.worship_praise_folder_readable(text) to authenticated;

-- Manager: get (or rotate) the link for a meeting.
create or replace function public.worship_praise_issue_link(p_service_type text, p_service_date date, p_rotate boolean default false)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public as $$
declare v_token text; v_expires timestamptz;
begin
  if p_service_type not in ('sunday','saturday') then raise exception 'invalid_service_type'; end if;
  if not public.worship_praise_is_admin(p_service_type) then raise exception 'forbidden' using errcode='42501'; end if;
  if extract(dow from p_service_date)::int <> (case p_service_type when 'sunday' then 0 else 6 end) then
    raise exception 'date_weekday_mismatch';
  end if;
  if p_service_date < (now() at time zone 'Asia/Seoul')::date - 1 then raise exception 'meeting_in_past'; end if;
  v_expires := ((p_service_date + 2)::timestamp) at time zone 'Asia/Seoul';
  insert into public.church_worship_praise(service_type, service_date, expires_at)
  values (p_service_type, p_service_date, v_expires)
  on conflict (service_type, service_date) do update set expires_at=excluded.expires_at, updated_at=now();
  if not p_rotate then
    select token into v_token from public.church_worship_praise_tokens
     where service_type=p_service_type and service_date=p_service_date and revoked_at is null
     order by issued_at desc limit 1;
  end if;
  if v_token is null then
    update public.church_worship_praise_tokens set revoked_at=now()
     where service_type=p_service_type and service_date=p_service_date and revoked_at is null;
    v_token := encode(extensions.gen_random_bytes(20),'hex');
    insert into public.church_worship_praise_tokens(token, service_type, service_date, issued_by)
    values (v_token, p_service_type, p_service_date, (select auth.uid()));
  end if;
  return jsonb_build_object('token', v_token, 'expires_at', v_expires);
end;
$$;
revoke all on function public.worship_praise_issue_link(text,date,boolean) from public, anon;
grant execute on function public.worship_praise_issue_link(text,date,boolean) to authenticated;

-- Manager: stop the current link without issuing a new one.
create or replace function public.worship_praise_revoke_link(p_service_type text, p_service_date date)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public as $$
declare n int;
begin
  if not public.worship_praise_is_admin(p_service_type) then raise exception 'forbidden' using errcode='42501'; end if;
  update public.church_worship_praise_tokens set revoked_at=now()
   where service_type=p_service_type and service_date=p_service_date and revoked_at is null;
  get diagnostics n = row_count;
  return jsonb_build_object('revoked', n);
end;
$$;
revoke all on function public.worship_praise_revoke_link(text,date) from public, anon;
grant execute on function public.worship_praise_revoke_link(text,date) to authenticated;

-- Link holder: what this link is for and what has been entered so far.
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
  select service_name, title, scripture, is_published into m from public.church_worship_materials
   where service_type=t.service_type and service_date=t.service_date;
  return jsonb_build_object(
    'ok', true,
    'site', case t.service_type when 'sunday' then 'church' else 'mission' end,
    'service_type', t.service_type, 'service_date', t.service_date,
    'service_name', coalesce(m.service_name, case t.service_type when 'sunday' then '에코디교회 주일모임' else '에코디 토요모임' end),
    'title', coalesce(m.title,''), 'scripture', coalesce(m.scripture,''),
    'published', coalesce(m.is_published,false),
    'items', p.items, 'slides_url', p.slides_url, 'contributor_name', p.contributor_name,
    'submitted_at', p.submitted_at, 'expires_at', p.expires_at);
end;
$$;
revoke all on function public.worship_praise_get(text) from public;
grant execute on function public.worship_praise_get(text) to anon, authenticated;

-- Link holder: save the order, titles, slides link and image references.
create or replace function public.worship_praise_submit(p_token text, p_items jsonb, p_slides_url text default '', p_contributor text default '')
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,storage as $$
declare t public.church_worship_praise_tokens%rowtype; p public.church_worship_praise%rowtype;
  it jsonb; clean jsonb := '[]'::jsonb; v_section text; v_title text; v_note text; v_image text;
  v_songs text := ''; v_prev text := null; v_line text := ''; v_applied boolean := false; v_slides text;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{40}$' or not public.worship_praise_token_ok(p_token) then
    raise exception 'invalid_or_expired' using errcode='42501';
  end if;
  select * into t from public.church_worship_praise_tokens where token=p_token;
  select * into p from public.church_worship_praise where service_type=t.service_type and service_date=t.service_date for update;
  if p.submit_count >= 300 then raise exception 'too_many_submissions'; end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' then raise exception 'items_must_be_array'; end if;
  if jsonb_array_length(p_items) > 20 then raise exception 'too_many_items'; end if;
  v_slides := btrim(coalesce(p_slides_url,''));
  if v_slides<>'' and (length(v_slides)>500 or v_slides !~ '^https://(docs|drive)\.google\.com/[^\s<>"'']+$') then
    raise exception 'slides_url_must_be_google';
  end if;
  for it in select value from jsonb_array_elements(p_items) loop
    if jsonb_typeof(it)<>'object' then raise exception 'item_must_be_object'; end if;
    v_section := left(btrim(regexp_replace(coalesce(it->>'section',''),'[\r\n\t]+',' ','g')),20);
    v_title := left(btrim(regexp_replace(coalesce(it->>'title',''),'[\r\n\t]+',' ','g')),120);
    v_note := left(btrim(regexp_replace(coalesce(it->>'note',''),'[\r\n\t]+',' ','g')),200);
    v_image := nullif(btrim(coalesce(it->>'image_path','')),'');
    if v_title='' and v_image is null then continue; end if;
    if v_image is not null then
      if v_image !~ '^[a-f0-9]{40}/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp)$'
         or not exists (select 1 from public.church_worship_praise_tokens x
                        where x.token=split_part(v_image,'/',1)
                          and x.service_type=t.service_type and x.service_date=t.service_date)
         or not exists (select 1 from storage.objects o where o.bucket_id='worship-praise' and o.name=v_image) then
        raise exception 'image_not_found';
      end if;
    end if;
    clean := clean || jsonb_build_array(jsonb_build_object('section',v_section,'title',v_title,'note',v_note,'image_path',v_image));
  end loop;

  update public.church_worship_praise
     set items=clean, slides_url=v_slides,
         contributor_name=left(btrim(regexp_replace(coalesce(p_contributor,''),'[\r\n\t]+',' ','g')),40),
         submitted_at=now(), submit_count=submit_count+1, updated_at=now()
   where service_type=t.service_type and service_date=t.service_date;

  -- Song list text for the 순서지/주보·PPT: consecutive items with the same section share a line.
  for it in select value from jsonb_array_elements(clean) loop
    v_section := it->>'section'; v_title := it->>'title';
    if v_title='' then continue; end if;
    if v_prev is not null and v_section<>'' and v_section=v_prev then
      v_line := v_line||', '||v_title;
    else
      if v_line<>'' then v_songs := v_songs||case when v_songs='' then '' else E'\n' end||v_line; end if;
      v_line := case when v_section<>'' then v_section||': '||v_title else v_title end;
    end if;
    v_prev := v_section;
  end loop;
  if v_line<>'' then v_songs := v_songs||case when v_songs='' then '' else E'\n' end||v_line; end if;

  update public.church_worship_materials
     set songs=v_songs, updated_at=now()
   where service_type=t.service_type and service_date=t.service_date and is_published=false;
  v_applied := found;
  return jsonb_build_object('ok', true, 'items', jsonb_array_length(clean), 'songs_applied', v_applied, 'songs', v_songs);
end;
$$;
revoke all on function public.worship_praise_submit(text,jsonb,text,text) from public;
grant execute on function public.worship_praise_submit(text,jsonb,text,text) to anon, authenticated;

-- Private image bucket.
insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('worship-praise','worship-praise', false, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "worship praise link uploads" on storage.objects;
create policy "worship praise link uploads" on storage.objects for insert to anon, authenticated
with check (
  bucket_id='worship-praise'
  and array_length(storage.foldername(name),1)=1
  and name ~ '^[a-f0-9]{40}/[A-Za-z0-9_-]{8,64}\.(jpg|png|webp)$'
  and public.worship_praise_upload_ok((storage.foldername(name))[1])
);
drop policy if exists "worship praise read" on storage.objects;
create policy "worship praise read" on storage.objects for select to authenticated
using (bucket_id='worship-praise' and public.worship_praise_folder_readable((storage.foldername(name))[1]));
