-- 2027-01-01 EKODI 동행: 로그인 전 화면에 보여 줄 공개 행사·모임 목록(소유자 승인).
-- 제목·날짜·지역·참가비·대상 나이만 내보낸다. 설명, 장소 안내, 신청 수, 운영자·신청자 정보는 포함하지 않는다.
-- 테이블 권한은 그대로 닫아 두고 이 읽기 전용 함수만 연다. 되돌리기: drop function public.singles_public_events();
create or replace function public.singles_public_events()
returns table(kind text,title text,region text,starts_at timestamptz,schedule_note text,fee_krw integer,min_age smallint)
language sql stable security definer set search_path='' as $$
 select e.kind,e.title,e.region,e.starts_at,e.schedule_note,e.fee_krw,e.min_age
 from public.singles_events e
 where e.state='published' and (e.kind='group' or e.starts_at>now())
 order by e.starts_at limit 30
$$;
revoke all on function public.singles_public_events() from public;
grant execute on function public.singles_public_events() to anon,authenticated,service_role;
