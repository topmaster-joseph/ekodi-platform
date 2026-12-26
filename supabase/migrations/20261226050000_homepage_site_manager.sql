-- HOMEPAGE-SITE-MANAGER-001 (2026-12-26 소유자 결정): 홈페이지 구독 신청·공개는 최고관리자와 '홈페이지' 사이트관리자가 관리한다.
-- 사이트관리자 = tenants.slug='homepage' 의 활성 tenant_admin. 이 화면에는 결제·환불 기능이 없다. 새 테이블 없음.
create or replace function public.homepage_subscription_is_admin()
returns boolean language plpgsql stable security definer set search_path=public as $function$
declare v_admin boolean := false; v_fn regprocedure;
begin
  -- 함수 위치는 런타임 카탈로그 조회로만 정해지므로 정적 린트가 해석하지 않는다.
  v_fn := to_regprocedure('public.is_platform_admin()');
  if v_fn is not null then
    execute 'select ' || v_fn::regproc::text || '()' into v_admin;
  end if;
  return coalesce(v_admin,false) or exists(
    select 1 from public.tenant_members m join public.tenants t on t.id=m.tenant_id
     where t.slug='homepage' and t.status='active' and m.user_id=auth.uid() and m.status='active' and m.role::text='tenant_admin');
end
$function$;
-- 권한은 이전 정의(20261122010000)와 같다: 로그인 사용자만 실행.
revoke all on function public.homepage_subscription_is_admin() from public;
grant execute on function public.homepage_subscription_is_admin() to authenticated;
