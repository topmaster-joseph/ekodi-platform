-- HOMEPAGE-OWNER-CANCEL-001 (2026-12-28 소유자 지시): 홈페이지 구독자가 마이페이지에서 직접 해지를 신청한다.
-- 이 함수가 하는 일은 두 가지뿐이다: 해지 신청을 기록하고, 홈페이지 공개를 멈춘다.
-- 결제는 건드리지 않는다. 자동결제가 있으면 운영자가 사이트관리에서 '해지 신청' 건을 보고 직접 멈춘다.
-- 데이터는 지우지 않는다(헌법 3A-2: 해지 후에도 본인 데이터에 대한 정당한 접근을 유지).

alter table public.homepage_subscription_requests add column if not exists cancel_requested_at timestamptz;
alter table public.homepage_subscription_requests add column if not exists cancel_reason text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'homepage_requests_cancel_reason_len') then
    alter table public.homepage_subscription_requests
      add constraint homepage_requests_cancel_reason_len check (cancel_reason is null or char_length(cancel_reason) <= 500);
  end if;
end $$;

create or replace function public.homepage_owner_cancel_request(p_slug text, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_reason text := nullif(left(trim(coalesce(p_reason, '')), 500), '');
  v_request uuid;
  v_status text;
begin
  if auth.uid() is null then return jsonb_build_object('ok', false, 'error', 'login_required'); end if;
  if v_slug !~ '^hp-[a-z0-9]{8}$' then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if not public.homepage_can_manage(v_slug) then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select s.request_id, r.status into v_request, v_status
    from public.homepage_sites s join public.homepage_subscription_requests r on r.id = s.request_id
   where s.slug = v_slug;
  if v_request is null then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_status = 'cancelled' then
    return jsonb_build_object('ok', true, 'already', true, 'status', 'cancelled', 'published', false, 'billing', 'unchanged');
  end if;
  update public.homepage_subscription_requests
     set status = 'cancelled', cancel_requested_at = now(), cancel_reason = v_reason
   where id = v_request;
  update public.homepage_sites set published = false, updated_at = now() where slug = v_slug;
  return jsonb_build_object('ok', true, 'status', 'cancelled', 'published', false, 'billing', 'unchanged',
    'cancel_requested_at', now());
end
$$;

revoke all on function public.homepage_owner_cancel_request(text, text) from public;
grant execute on function public.homepage_owner_cancel_request(text, text) to authenticated;
