-- EKODI-PRAISE-CONTRIBUTOR-004 (2026-12-27 소유자 지시): 찬양 담당자 계정 등록.
-- 고정 주소(/ekodichurch/praise/)에서 로그인한 찬양 담당자가 날짜를 골라 찬양곡만 입력한다.
--  * 담당자는 찬양 칸만 바꾼다. 공개/비공개, 본문·주보·설교, 다른 날짜 링크 관리(새 링크·끄기)는 운영관리자만 한다.
--  * 교회(sunday)와 선교회(saturday)는 명단이 따로다. 한쪽 담당자·관리자는 다른 쪽에 아무 권한이 없다.
--  * 명단(이메일)은 저장소에 적지 않고 이 표에만 둔다. Data API로는 읽거나 쓸 수 없다.
create table if not exists public.church_praise_contributors (
  email text not null check (email = lower(btrim(email)) and email like '%_@_%'),
  service_type text not null check (service_type in ('sunday','saturday')),
  display_name text not null default '' check (length(display_name) <= 40),
  status text not null default 'active' check (status in ('active','revoked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid,
  primary key (email, service_type)
);
alter table public.church_praise_contributors enable row level security;
revoke all on public.church_praise_contributors from public, anon, authenticated, service_role;

-- 등록된 이메일이 확인된 로그인이거나, 같은 사람으로 연결된 확인된 로그인일 때만 담당자로 본다.
create or replace function public.worship_praise_can_edit(p_service_type text)
returns boolean language sql stable security definer
set search_path=pg_catalog,public as $$
  select public.worship_praise_is_admin(p_service_type) or exists (
    select 1 from public.church_praise_contributors c
    where c.service_type=p_service_type and c.status='active' and (
      exists (select 1 from auth.users u
               where u.id=(select auth.uid()) and u.email_confirmed_at is not null and lower(u.email)=c.email)
      or exists (select 1 from public.login_identities me
                  join public.login_identities v on v.person_id=me.person_id
                 where me.auth_user_id=(select auth.uid()) and me.status='active'
                   and v.status='active' and to_jsonb(v)->>'email_verified'='true' and lower(v.email)=c.email))
  )
$$;
revoke all on function public.worship_praise_can_edit(text) from public, anon;
grant execute on function public.worship_praise_can_edit(text) to authenticated;

-- 날짜 선택 화면: 오늘부터 6주의 모임. 권한이 없으면 allowed=false 만 돌려준다.
create or replace function public.worship_praise_dates(p_service_type text)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date; v_rows jsonb; v_admin boolean; v_people jsonb; v_name text;
begin
  if not public.worship_praise_can_edit(p_service_type) then return jsonb_build_object('allowed', false); end if;
  select coalesce(jsonb_agg(jsonb_build_object('service_date', m.service_date, 'title', m.title, 'songs', m.songs,
           'is_published', m.is_published, 'updated_at', m.updated_at) order by m.service_date), '[]'::jsonb)
    into v_rows from public.church_worship_materials m
   where m.service_type=p_service_type and m.service_date between v_today and v_today + 42;
  v_admin := public.worship_praise_is_admin(p_service_type);
  -- 담당자 명단은 그 사이트 운영관리자에게만 보인다.
  if v_admin then
    select coalesce(jsonb_agg(jsonb_build_object('email', c.email, 'name', c.display_name) order by c.created_at), '[]'::jsonb)
      into v_people from public.church_praise_contributors c where c.service_type=p_service_type and c.status='active';
  end if;
  select c.display_name into v_name from public.church_praise_contributors c join auth.users u on lower(u.email)=c.email
   where u.id=(select auth.uid()) and c.service_type=p_service_type and c.status='active';
  return jsonb_build_object('allowed', true, 'admin', v_admin, 'name', coalesce(v_name,''), 'rows', v_rows, 'contributors', v_people);
end;
$$;
revoke all on function public.worship_praise_dates(text) from public, anon;
grant execute on function public.worship_praise_dates(text) to authenticated;

-- 운영관리자: 자기 사이트의 찬양 담당자를 등록·해제한다. 해제해도 기록은 남긴다.
create or replace function public.worship_praise_set_contributor(p_service_type text, p_email text, p_name text, p_active boolean)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public as $$
declare v_email text := lower(btrim(coalesce(p_email,'')));
begin
  if not public.worship_praise_is_admin(p_service_type) then raise exception 'forbidden' using errcode='42501'; end if;
  if v_email !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$' or length(v_email) > 200 then raise exception 'invalid_email'; end if;
  insert into public.church_praise_contributors(email, service_type, display_name, status, updated_by)
  values (v_email, p_service_type, left(btrim(coalesce(p_name,'')),40), case when p_active then 'active' else 'revoked' end, (select auth.uid()))
  on conflict (email, service_type) do update
    set display_name=case when excluded.display_name<>'' then excluded.display_name else public.church_praise_contributors.display_name end,
        status=excluded.status, updated_at=now(), updated_by=excluded.updated_by;
  return jsonb_build_object('ok', true);
end;
$$;
revoke all on function public.worship_praise_set_contributor(text,text,text,boolean) from public, anon;
grant execute on function public.worship_praise_set_contributor(text,text,text,boolean) to authenticated;

-- 찬양 칸만 반영한다(공개된 자료 포함). 주일은 Google 주보 원본에도 쓰도록 표시한다(주보 편집과 같은 _pendingOriginal).
create or replace function public.worship_praise_apply(p_service_type text, p_service_date date, p_songs text)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public as $$
declare v_today date := (now() at time zone 'Asia/Seoul')::date; v_songs text; v_published boolean; v_mark jsonb := '{}'::jsonb;
begin
  if not public.worship_praise_can_edit(p_service_type) then raise exception 'forbidden' using errcode='42501'; end if;
  if p_service_date is null or extract(dow from p_service_date)::int <> (case p_service_type when 'sunday' then 0 else 6 end) then
    raise exception 'date_weekday_mismatch';
  end if;
  if p_service_date < v_today or p_service_date > v_today + 42 then raise exception 'date_out_of_range'; end if;
  v_songs := btrim(regexp_replace(coalesce(p_songs,''), '[\r\t]+', ' ', 'g'));
  if length(v_songs) > 2000 then raise exception 'songs_too_long'; end if;
  if p_service_type='sunday' and v_songs<>'' then
    v_mark := jsonb_build_object('_pendingOriginal', jsonb_build_object(
      'at', to_char(clock_timestamp() at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'), 'from', 'web-praise'));
  end if;
  insert into public.church_worship_materials(service_type, service_date, service_name, service_time, preacher, is_published, created_by)
  values (p_service_type, p_service_date, case p_service_type when 'sunday' then '주일모임' else '에코디 토요모임' end,
          case p_service_type when 'sunday' then '일요일 오전 11시' else '토요일 오전 11시' end, '정찬균 목사', false, (select auth.uid()))
  on conflict (service_type, service_date) do nothing;
  update public.church_worship_materials m
     set songs=v_songs, updated_at=now(),
         bulletin=case when v_mark='{}'::jsonb then m.bulletin else (coalesce(m.bulletin,'{}'::jsonb) - '_sync') || v_mark end
   where m.service_type=p_service_type and m.service_date=p_service_date
  returning m.is_published into v_published;
  return jsonb_build_object('ok', true, 'published', v_published);
end;
$$;
revoke all on function public.worship_praise_apply(text,date,text) from public, anon;
grant execute on function public.worship_praise_apply(text,date,text) to authenticated;

-- 입력 토큰: 담당자도 받을 수 있다. 기존 링크를 끊는 '새 링크'는 운영관리자만.
create or replace function public.worship_praise_issue_link(p_service_type text, p_service_date date, p_rotate boolean default false)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public as $$
declare v_token text; v_expires timestamptz;
begin
  if p_service_type not in ('sunday','saturday') then raise exception 'invalid_service_type'; end if;
  if not (case when p_rotate then public.worship_praise_is_admin(p_service_type) else public.worship_praise_can_edit(p_service_type) end) then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if extract(dow from p_service_date)::int <> (case p_service_type when 'sunday' then 0 else 6 end) then
    raise exception 'date_weekday_mismatch';
  end if;
  if p_service_date < (now() at time zone 'Asia/Seoul')::date - 1 then raise exception 'meeting_in_past'; end if;
  v_expires := ((p_service_date + 2)::timestamp) at time zone 'Asia/Seoul';
  insert into public.church_worship_praise(service_type, service_date, expires_at)
  values (p_service_type, p_service_date, v_expires)
  on conflict (service_type, service_date) do update set expires_at=excluded.expires_at, updated_at=now();
  if not coalesce(p_rotate,false) then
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
