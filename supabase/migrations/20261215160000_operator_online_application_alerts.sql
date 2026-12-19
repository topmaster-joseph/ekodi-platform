-- 2026-12-15 회장 요청: 온라인 신청이 들어오면 휴대폰으로 알림(모든 온라인 신청).
-- 에코디 API 작업기(10분 주기)가 이 함수로 "구간 안에 새로 들어온 신청 건수"만 받아 운영자 휴대폰(웹 푸시)으로 알린다.
--  · 개인정보(이름·상호·연락처·이메일)는 돌려주지 않는다 — 종류·건수·마지막 시각만.
--  · 서버 전용(service_role)만 실행. 비로그인·로그인 사용자는 실행할 수 없다.
--  · 현장 QR 출석(checkin='qr')과 임원이 명부에서 직접 추가한 참석(role='proxy'), 일괄 가져오기(intake_source='import')는 온라인 신청이 아니므로 뺀다.
-- CI baseline lacks some site tables; validate the SQL body at call time (pg_dump does the same).
set check_function_bodies = off;
create or replace function public.ekodi_operator_online_applications(p_since timestamptz, p_until timestamptz)
returns jsonb language sql stable security definer set search_path='' as $$
 with b as (select greatest(p_since, p_until - interval '2 days') as s, p_until as u),
 rows as (
  -- 회원가입·정회원·사이트 이용 신청(모든 에코디 사이트)
  select 'access:'||r.site_key as kind, r.requested_at as at
    from public.site_access_requests r, b where r.requested_at > b.s and r.requested_at <= b.u
  union all
  -- 청계면상인회 정기총회 참가신청(온라인)
  select 'cgma_assembly', (e.value->>'at')::timestamptz
    from public.cgma_assembly_2026 t, jsonb_each(t.attendance) e, b
   where t.id=1 and e.value->>'choice'='참석' and coalesce(e.value->>'checkin','')<>'qr' and coalesce(e.value->>'role','')<>'proxy'
     and e.value->>'at' ~ '^\d{4}-\d{2}-\d{2}T' and (e.value->>'at')::timestamptz > b.s and (e.value->>'at')::timestamptz <= b.u
  union all
  -- 청계면상인회 AI 교육 신청
  select 'cgma_ai_edu', a.created_at from public.cgma_ai_edu_2026_applications a, b where a.created_at > b.s and a.created_at <= b.u
  union all
  -- 청계면상인회 축제 부스 신청
  select 'cgma_festival_booth', f.created_at from public.cgma_festival_2026_booth f, b where f.created_at > b.s and f.created_at <= b.u
  union all
  -- 청계면상인회 축제 쿠폰 가맹 신청(일괄 가져오기 제외)
  select 'cgma_festival_coupon', c.created_at from public.cgma_festival_2026_coupon_merchant c, b
   where c.created_at > b.s and c.created_at <= b.u and coalesce(c.intake_source,'')<>'import'
 )
 select coalesce(jsonb_agg(jsonb_build_object('kind',kind,'count',n,'latest',latest) order by latest desc),'[]'::jsonb)
   from (select kind, count(*)::int n, max(at) latest from rows group by kind) g;
$$;
revoke all on function public.ekodi_operator_online_applications(timestamptz,timestamptz) from public, anon, authenticated;
grant execute on function public.ekodi_operator_online_applications(timestamptz,timestamptz) to service_role;
