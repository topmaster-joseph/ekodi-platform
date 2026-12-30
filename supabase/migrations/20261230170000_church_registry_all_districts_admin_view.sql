-- 2026-12-30 소유자 지시: "관리자는 교회이름 클릭시 미리보기 할 수 있게 해. 사전에 구축하지 않은 목포노회 소속
-- 시찰회 포함 교회들도 비공개로 사전 구축하고 주소와 이름 입력해"
-- 1) 회원명부 반영(church_service_registry_sync_from_roster)이 사전 구축 목록에 없는 교회를 비공개 초안(draft)으로
--    새로 만든다. 대상은 목포노회 5개 시찰(목포·목포동·신안·신안동부·함무)뿐이고, 명부 원본은 계속 D1에만 있다.
--    교회 이름·주소·담임목사는 2중확인을 통과한 최고관리자가 반영 버튼을 누를 때만 들어온다.
-- 2) 관리자 확인용 미리보기: 교회에 보내는 링크와 달리 30분만 열리고, 교회 상태(draft→preview)를 바꾸지 않는다.
-- 3) 미리보기 화면에 명부로 확인된 주소·담임목사를 보여 준다(확인 출처가 있을 때만).

alter table church_service.preview_tokens add column if not exists admin_view boolean not null default false;

create or replace function public.church_service_registry_sync_from_roster(p_district text, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public, church_service as $$
declare x jsonb; v_name text; v_addr text; v_pastor text; v_updated int := 0; v_created int := 0; v_unmatched jsonb := '[]'::jsonb;
        v_seen int := 0; v_order int;
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok',false,'error','forbidden'); end if;
  if p_district is null or p_district !~ '^(목포|목포동|신안|신안동부|함무)시찰$' then return jsonb_build_object('ok',false,'error','invalid_district'); end if;
  if jsonb_typeof(p_rows) <> 'array' then return jsonb_build_object('ok',false,'error','invalid_rows'); end if;
  select coalesce(max(source_order), 0) into v_order from church_service.registry where presbytery = '목포노회' and district = p_district;
  for x in select * from jsonb_array_elements(p_rows) limit 200 loop
    v_seen := v_seen + 1;
    v_name := left(trim(coalesce(x->>'name','')),60);
    v_addr := nullif(left(trim(coalesce(x->>'address','')),200),'');
    v_pastor := nullif(left(trim(coalesce(x->>'pastor','')),40),'');
    if v_name = '' or v_name !~ '교회$' then continue; end if;
    update church_service.registry r
       set address = coalesce(v_addr, r.address), pastor_name = coalesce(v_pastor, r.pastor_name),
           facts_source = '제135회 정기회 회원명부', facts_updated_at = now(), updated_at = now(),
           verification = case when coalesce(v_addr, r.address) is not null and coalesce(v_pastor, r.pastor_name) is not null
                               and r.verification <> 'representative_verified' then 'basic_verified' else r.verification end
     where r.presbytery = '목포노회' and r.district = p_district and r.name = v_name;
    if found then v_updated := v_updated + 1; continue; end if;
    v_order := v_order + 1;
    insert into church_service.registry (name, presbytery, district, address, pastor_name, source_url, source_note,
                                         verification, site_state, source_order, facts_source, facts_updated_at)
    values (v_name, '목포노회', p_district, v_addr, v_pastor, 'https://ekodi.kr/mokpo-presbytery/roster/',
            '제135회 정기회 회원명부 「산하교회 주소 및 교역자 명단」(최고관리자 2중확인 열람 후 반영)',
            case when v_addr is not null and v_pastor is not null then 'basic_verified' else 'name_only' end,
            'draft', v_order, '제135회 정기회 회원명부', now())
    on conflict (presbytery, district, name) do nothing;
    if found then v_created := v_created + 1; else v_unmatched := v_unmatched || to_jsonb(v_name); end if;
  end loop;
  return jsonb_build_object('ok',true,'received',v_seen,'updated',v_updated,'created',v_created,'unmatched',v_unmatched);
end $$;
revoke all on function public.church_service_registry_sync_from_roster(text, jsonb) from public;
grant execute on function public.church_service_registry_sync_from_roster(text, jsonb) to authenticated;

-- 관리자 확인용 미리보기 링크(30분). 교회 상태는 그대로 둔다.
create or replace function public.church_service_admin_view(p_registry_id bigint)
returns jsonb language plpgsql volatile security definer set search_path = public, church_service as $$
declare v_row church_service.registry%rowtype; v_token text;
begin
  if not public.homepage_subscription_is_admin() then return jsonb_build_object('ok', false, 'error', 'forbidden'); end if;
  select * into v_row from church_service.registry where id = p_registry_id;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if v_row.site_state not in ('draft', 'preview', 'approved') then return jsonb_build_object('ok', false, 'error', 'not_previewable'); end if;
  v_token := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into church_service.preview_tokens (registry_id, token_hash, expires_at, issued_by, note, admin_view)
  values (v_row.id, sha256(convert_to(v_token, 'UTF8')), now() + interval '30 minutes', auth.uid(), '관리자 확인용', true);
  return jsonb_build_object('ok', true, 'url', 'https://ekodi.kr/churches/preview/' || v_row.private_slug || '?t=' || v_token, 'church', v_row.name);
end $$;
revoke all on function public.church_service_admin_view(bigint) from public;
grant execute on function public.church_service_admin_view(bigint) to authenticated;

create or replace function public.church_service_preview(p_slug text, p_token text)
returns jsonb language plpgsql stable security definer set search_path = public, church_service as $$
declare v jsonb;
begin
  if p_slug is null or p_token is null or p_slug !~ '^ch-[abcdefghijkmnpqrstuvwxyz23456789]{10}$' or p_token !~ '^[0-9a-f]{64}$' then return null; end if;
  select jsonb_build_object('name', r.name, 'presbytery', r.presbytery, 'district', r.district, 'denomination', r.denomination,
           'denomination_detail', r.denomination_detail, 'site_state', r.site_state, 'expires_at', t.expires_at,
           'admin_view', t.admin_view,
           'address', case when r.facts_source is not null then r.address end,
           'pastor_name', case when r.facts_source is not null then r.pastor_name end)
    into v
    from church_service.registry r
    join church_service.preview_tokens t on t.registry_id = r.id
   where r.private_slug = p_slug
     and (r.site_state in ('preview', 'approved') or (t.admin_view and r.site_state = 'draft'))
     and t.token_hash = sha256(convert_to(p_token, 'UTF8'))
     and t.revoked_at is null
     and t.expires_at > now()
   limit 1;
  return v;
end $$;
revoke all on function public.church_service_preview(text, text) from public;
grant execute on function public.church_service_preview(text, text) to anon, authenticated;
