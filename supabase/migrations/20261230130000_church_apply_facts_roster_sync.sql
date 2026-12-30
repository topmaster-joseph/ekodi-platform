-- 교회 홈페이지 구독 신청서의 교회 주소·담임목사 + 목포노회 회원명부에서 교회 사전 구축으로 반영(2026-12-30 소유자 지시)
-- 「3은 에코디 목포노회 사이트에서 검토해줘. 교회사전은 관리자만 보고, 교회 홈페이지 구독 신청 시 신청자가 교회 주소와 담임목사를 적을 수 있게」

-- 1) 바로 구독으로 사이트가 만들어질 때, 신청서에 적은 교회 주소를 홈페이지 주소 칸에 넣는다(비어 있을 때만).
create or replace function public.homepage_sites_fill_church_address()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_addr text;
begin
  if coalesce(trim(new.address),'') = '' and new.request_id is not null then
    select nullif(left(trim(coalesce(r.options->>'church_address','')),200),'') into v_addr
      from public.homepage_subscription_requests r where r.id = new.request_id;
    if v_addr is not null then new.address := v_addr; end if;
  end if;
  return new;
end $$;
drop trigger if exists homepage_sites_fill_church_address on public.homepage_sites;
create trigger homepage_sites_fill_church_address before insert on public.homepage_sites
  for each row execute function public.homepage_sites_fill_church_address();
revoke all on function public.homepage_sites_fill_church_address() from public;

-- 2) 회원명부 열람(관리자·2중확인) 화면에서 보낸 시찰별 교회 주소·담임목사를 교회 사전 구축에 반영.
--    이름이 정확히 맞는 교회만 채우고, 명부에 값이 없는 칸은 건드리지 않는다. 출처는 제135회 정기회 회원명부.
create or replace function public.church_service_registry_sync_from_roster(p_district text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public, church_service as $$
declare x jsonb; v_name text; v_addr text; v_pastor text; v_updated int := 0; v_unmatched jsonb := '[]'::jsonb; v_seen int := 0;
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  if jsonb_typeof(p_rows) <> 'array' then return jsonb_build_object('ok',false,'error','invalid_rows'); end if;
  for x in select * from jsonb_array_elements(p_rows) limit 200 loop
    v_seen := v_seen + 1;
    v_name := left(trim(coalesce(x->>'name','')),60);
    v_addr := nullif(left(trim(coalesce(x->>'address','')),200),'');
    v_pastor := nullif(left(trim(coalesce(x->>'pastor','')),40),'');
    if v_name = '' then continue; end if;
    update church_service.registry r
       set address = coalesce(v_addr, r.address), pastor_name = coalesce(v_pastor, r.pastor_name),
           facts_source = '제135회 정기회 회원명부', facts_updated_at = now(), updated_at = now(),
           verification = case when coalesce(v_addr, r.address) is not null and coalesce(v_pastor, r.pastor_name) is not null
                               and r.verification <> 'representative_verified' then 'basic_verified' else r.verification end
     where r.district = p_district and r.name = v_name and (v_addr is not null or v_pastor is not null);
    if found then v_updated := v_updated + 1; else v_unmatched := v_unmatched || to_jsonb(v_name); end if;
  end loop;
  return jsonb_build_object('ok',true,'received',v_seen,'updated',v_updated,'unmatched',v_unmatched);
end $$;
revoke all on function public.church_service_registry_sync_from_roster(text, jsonb) from public;
grant execute on function public.church_service_registry_sync_from_roster(text, jsonb) to authenticated;

-- 3) 관리자 신청 목록에 교회 주소·담임목사(신청서에 적은 값)를 함께 보여 준다. 나머지 열은 운영 중인 정의(2026-12-30 확인)와 같다.
create or replace function public.homepage_subscription_admin_list(p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path to 'public' as $function$
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  return jsonb_build_object('ok',true,'requests',coalesce((
    select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (
      select r.id,r.created_at,r.mode,r.audience,r.plan,r.contract,r.monthly_estimate,r.display_name,r.email,r.phone,r.status,r.site_slug,s.published,
             nullif(left(r.options->>'church_address',200),'') as church_address, nullif(left(r.options->>'church_pastor',40),'') as church_pastor
      from public.homepage_subscription_requests r left join public.homepage_sites s on s.request_id=r.id
      order by r.created_at desc limit greatest(1,least(coalesce(p_limit,50),200))
    ) x),'[]'::jsonb));
end
$function$;
revoke all on function public.homepage_subscription_admin_list(integer) from public;
grant execute on function public.homepage_subscription_admin_list(integer) to authenticated;
