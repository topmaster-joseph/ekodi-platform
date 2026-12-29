-- 교회 사전 구축: 주소·담임목사를 확인한 출처와 함께 기록(2026-12-30 소유자 지시 「주소와 담임목사 확인까지 해서 업데이트 해」)
-- 원칙(EKODI-CHURCHES-006 유지): 확인되지 않은 값은 넣지 않는다. 값은 출처(예: 제135회 회원명부, 교회 직접 확인)와 함께만 저장하고,
-- 관리 화면(최고관리자 전용)에서만 보인다. 공개 페이지에는 계속 교회 이름만 게시한다.
alter table church_service.registry add column if not exists facts_source text;
alter table church_service.registry add column if not exists facts_updated_at timestamptz;

create or replace function public.church_service_registry_update(p_id bigint, p_address text, p_pastor text, p_source text)
returns jsonb language plpgsql security definer set search_path = public, church_service as $$
declare v_addr text := nullif(left(trim(coalesce(p_address,'')),200),''); v_pastor text := nullif(left(trim(coalesce(p_pastor,'')),40),'');
        v_src text := nullif(left(trim(coalesce(p_source,'')),200),'');
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  if (v_addr is not null or v_pastor is not null) and v_src is null then return jsonb_build_object('ok',false,'error','source_required'); end if;
  update church_service.registry
     set address = v_addr, pastor_name = v_pastor, facts_source = v_src, facts_updated_at = now(), updated_at = now(),
         verification = case when v_addr is not null and v_pastor is not null then 'basic_verified'
                             when verification = 'representative_verified' then verification else 'name_only' end
   where id = p_id;
  if not found then return jsonb_build_object('ok',false,'error','not_found'); end if;
  return jsonb_build_object('ok',true);
end $$;

-- 관리 화면 목록에 확인된 값과 출처를 함께 돌려준다(관리자 전용, 미리보기 비밀 주소는 여전히 제외).
create or replace function public.church_service_registry_list()
returns jsonb language plpgsql stable security definer set search_path = public, church_service as $$
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  return jsonb_build_object('ok', true, 'churches', coalesce((
    select jsonb_agg(jsonb_build_object('id', r.id, 'name', r.name, 'denomination', r.denomination,
             'denomination_detail', r.denomination_detail, 'presbytery', r.presbytery, 'district', r.district,
             'verification', r.verification, 'site_state', r.site_state, 'existing_homepage', r.existing_homepage,
             'address_known', r.address is not null, 'pastor_known', r.pastor_name is not null,
             'address', r.address, 'pastor_name', r.pastor_name, 'facts_source', r.facts_source, 'facts_updated_at', r.facts_updated_at,
             'source_url', r.source_url) order by r.presbytery, r.district, r.source_order)
      from church_service.registry r), '[]'::jsonb));
end $$;

revoke all on function public.church_service_registry_update(bigint, text, text, text) from public;
grant execute on function public.church_service_registry_update(bigint, text, text, text) to authenticated;
revoke all on function public.church_service_registry_list() from public;
grant execute on function public.church_service_registry_list() to authenticated;
