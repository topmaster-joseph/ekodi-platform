-- CHURCH-WORSHIP-FIXED-SONGS-001 (2026-12-27 소유자 지시): 주일모임의 입례·회개·결단찬송은 매주 같은 곡으로 자동 등록한다.
--  * 오늘 이후 주일모임(service_type='sunday')의 찬양 칸에 그 자리가 비었거나 「확인필요」일 때만 채운다. 적혀 있는 곡은 바꾸지 않는다.
--  * 초안 자동 생성, 찬양설정 저장, Google 주보 동기화 등 어느 길로 저장해도 같은 규칙이 적용된다.
--  * 토요모임(에코디선교회)과 지난 모임은 바꾸지 않는다. 화면의 같은 목록: ekodi-church praise/order.js FIXED_SONGS.
create or replace function public.church_worship_fixed_songs(p_songs text)
returns text language plpgsql immutable set search_path=pg_catalog as $$
declare
  slots constant text[] := array['경배','입례','회개','말씀','결단','파송'];
  fixed constant text[] := array[null,'예수 우리 왕이여','나 주님의 기쁨되기 원하네',null,'나의 갈 길 다 가도록',null];
  lines text[]; kept text[]; line text; i int; rank int; placed boolean;
begin
  lines := array(select l from regexp_split_to_table(coalesce(p_songs,''), E'\r?\n') with ordinality t(l,n) where btrim(l)<>'' order by n);
  for i in 1..array_length(slots,1) loop
    continue when fixed[i] is null;
    continue when exists (select 1 from unnest(lines) l
      where l ~ ('^\s*'||slots[i]||'(찬송|찬양)\s*[:：]\s*\S') and l !~ '확인\s*필요');
    kept := '{}'; placed := false;
    foreach line in array lines loop
      continue when line ~ ('^\s*'||slots[i]||'(찬송|찬양)\s*[:：]');
      rank := array_position(slots, (regexp_match(line, '^\s*(\S{2})(?:찬송|찬양)\s*[:：]'))[1]);
      if not placed and rank > i then
        kept := kept || (slots[i]||'찬송: '||fixed[i]); placed := true;
      end if;
      kept := kept || line;
    end loop;
    if not placed then kept := kept || (slots[i]||'찬송: '||fixed[i]); end if;
    lines := kept;
  end loop;
  return array_to_string(lines, E'\n');
end $$;

create or replace function public.church_worship_fill_fixed_songs()
returns trigger language plpgsql set search_path=pg_catalog as $$
begin
  if new.service_type='sunday' and new.service_date >= (now() at time zone 'Asia/Seoul')::date then
    new.songs := public.church_worship_fixed_songs(new.songs);
  end if;
  return new;
end $$;
revoke all on function public.church_worship_fixed_songs(text) from public, anon;
grant execute on function public.church_worship_fixed_songs(text) to authenticated, service_role;
revoke all on function public.church_worship_fill_fixed_songs() from public, anon, authenticated;

create or replace trigger church_worship_fixed_songs
  before insert or update of songs on public.church_worship_materials
  for each row execute function public.church_worship_fill_fixed_songs();

-- 이미 만들어진 다음 주일부터의 초안도 같은 규칙으로 한 번 채운다.
update public.church_worship_materials set songs=songs
 where service_type='sunday' and service_date > (now() at time zone 'Asia/Seoul')::date
   and songs is distinct from public.church_worship_fixed_songs(songs);
