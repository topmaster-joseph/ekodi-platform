-- ACTIVITY-APPLICANTS-001 (대표 지시 2026-12-25): 활동 신청 화면의 「신청현황」.
-- 누구나 부를 수 있으므로 가리기는 반드시 이 함수 안에서 끝낸다. 번호·가린 이름·가린 휴대폰 번호·건수만 나간다.
-- 신청서에 「가린 목록 공개」 안내가 실리기 전(2026-12-28 00:00 KST 이전)의 신청은 이름 없이 건수로만 센다.
-- 동역·협력 문의는 행사 참가가 아니므로 metadata.publicApplicants=false 로 제외한다.
create or replace function public.activity_mask_name(p_name text)
returns text language sql immutable set search_path=public,pg_temp as $$
  select case char_length(btrim(coalesce(p_name,'')))
    when 0 then '' when 1 then '○'
    when 2 then left(btrim(p_name),1)||'○'
    else left(btrim(p_name),1)||repeat('○',char_length(btrim(p_name))-2)||right(btrim(p_name),1) end;
$$;
revoke all on function public.activity_mask_name(text) from public,anon,authenticated;

create or replace function public.activity_mask_phone(p_phone text)
returns text language sql immutable set search_path=public,pg_temp as $$
  select case when d ~ '^01[016789][0-9]{7,8}$' then left(d,3)||'-'||repeat('*',char_length(d)-7)||'-'||right(d,4) else '' end
  from (select regexp_replace(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g'),'^820?','0') as d) s;
$$;
revoke all on function public.activity_mask_phone(text) from public,anon,authenticated;

create or replace function public.activity_public_applicants(p_workspace_slug text,p_activity_key text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_notice constant timestamptz:='2026-12-28 00:00:00+09';
begin
  select x.* into a from public.activities x join public.tenants t on t.id=x.workspace_tenant_id
  where t.slug=lower(btrim(coalesce(p_workspace_slug,''))) and x.activity_key=p_activity_key
    and x.visibility='public' and x.status in ('published','closed','archived')
    and coalesce(x.metadata->>'publicApplicants','true')<>'false';
  if a.id is null then return jsonb_build_object('ok',false,'error','activity_not_found'); end if;
  return (
    with source as (
      select p.id,p.submitted_at,greatest(p.submitted_at,coalesce(d.consent_at,p.submitted_at))>=v_notice as noticed,
        coalesce(nullif(btrim(d.applicant_name),''),pe.display_name) as name,
        coalesce(nullif(btrim(d.phone),''),(select c.value from public.person_contacts c where c.person_id=p.person_id and c.kind='phone' order by c.is_primary desc,c.created_at limit 1)) as phone
      from public.activity_participations p
      left join public.people pe on pe.id=p.person_id
      left join public.mission_trip_application_details d on d.participation_id=p.id
      where p.activity_id=a.id and p.status<>'cancelled'
    ), named as (
      select row_number() over(order by submitted_at,id) as no,public.activity_mask_name(name) as name,public.activity_mask_phone(phone) as phone
      from source where noticed
    )
    select jsonb_build_object('ok',true,'total',(select count(*) from source),'unnamed',(select count(*) from source where not noticed),
      'rows',coalesce((select jsonb_agg(jsonb_build_object('no',no,'name',name,'phone',phone) order by no) from named),'[]'::jsonb))
  );
end; $$;
revoke all on function public.activity_public_applicants(text,text) from public;
grant execute on function public.activity_public_applicants(text,text) to anon,authenticated;
comment on function public.activity_public_applicants(text,text) is
  'Intentional public exception: masked applicant list (sequence, masked name, masked mobile) and counts only. Email, notes, party size, status, times and ids are never returned.';

update public.activities set metadata=coalesce(metadata,'{}'::jsonb)||'{"publicApplicants":false}'::jsonb
where activity_key in ('261028-together-partners','261225-christmas-cooperation') and coalesce(metadata->>'publicApplicants','')<>'false';
