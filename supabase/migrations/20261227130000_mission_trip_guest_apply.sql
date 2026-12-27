-- MISSION-TRIP-GUEST-APPLY-001 (소유자 지시 2026-12-27): 선교여행 참가신청은 로그인 없이도 받는다. 성명과 연락처는 필수.
-- 비회원은 신청 접수만 할 수 있고 조회·수정·취소는 할 수 없다. 확인되지 않은 연락처로 기존 회원(people)을 찾거나 바꾸지 않는다.
-- 같은 연락처의 신청이 이미 있으면 새로 만들지 않되, 그 사실을 응답으로 드러내지 않는다(남의 신청 여부를 알아낼 수 없게).
create or replace function public.mission_trip_guest_apply(p_slug text,p_form jsonb,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; r public.activity_participations%rowtype; v_person uuid; v_size int; v_used bigint; v_name text; v_phone text; v_digits text; v_email text;
begin
  if auth.uid() is not null then raise exception 'GUEST_ONLY'; end if;
  if coalesce((p_form->>'consent')::boolean,false)=false then raise exception 'PRIVACY_CONSENT_REQUIRED'; end if;
  v_name:=btrim(coalesce(p_form->>'name',''));v_phone:=btrim(coalesce(p_form->>'phone',''));v_email:=btrim(coalesce(p_form->>'email',''));
  v_digits:=regexp_replace(regexp_replace(v_phone,'[^0-9]','','g'),'^820?','0');
  if char_length(v_name) not between 2 and 40 then raise exception 'NAME_REQUIRED'; end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' or char_length(v_digits) not between 9 and 15 then raise exception 'PHONE_INVALID'; end if;
  if v_email<>'' and v_email !~ '^[^[:space:]@]{1,64}@[^[:space:]@]{1,190}\.[^[:space:]@]{2,}$' then raise exception 'EMAIL_INVALID'; end if;
  if coalesce(p_form->>'type','participant') not in ('participant','staff','family','partner') then raise exception 'TYPE_INVALID'; end if;
  if coalesce(p_form->>'room','any') not in ('twin','single','family','any') then raise exception 'ROOM_INVALID'; end if;
  v_size:=1+coalesce((p_form->>'companions')::int,0);
  if v_size not between 1 and 6 then raise exception 'COMPANIONS_INVALID'; end if;
  -- The activity row lock serializes the duplicate, rate and capacity checks below.
  select x.* into a from public.activities x join public.tenants t on t.id=x.workspace_tenant_id
  where t.slug=coalesce(nullif(p_workspace,''),'ekodimission') and x.metadata->>'series_key'='mission-trip' and x.metadata->>'trip_slug'=p_slug for update of x;
  if a.id is null or not public.mission_trip_visible(a) then raise exception 'TRIP_NOT_FOUND'; end if;
  if not public.activity_registration_is_open(a) then raise exception 'APPLICATION_CLOSED'; end if;
  if (select count(*) from public.activity_participations where activity_id=a.id and source_ref='mission_trip_guest' and submitted_at>now()-interval '1 hour')>=20 then raise exception 'GUEST_RATE_LIMIT'; end if;
  if exists(select 1 from public.activity_participations p join public.mission_trip_application_details d on d.participation_id=p.id
    where p.activity_id=a.id and p.status<>'cancelled' and regexp_replace(regexp_replace(d.phone,'[^0-9]','','g'),'^820?','0')=v_digits) then
    return jsonb_build_object('ok',true,'guest',true);
  end if;
  select coalesce(sum(party_size),0) into v_used from public.activity_participations where activity_id=a.id and status in ('applied','confirmed','attended');
  insert into public.people(display_name) values(v_name) returning id into v_person;
  insert into public.activity_participations(activity_id,person_id,source_channel,source_ref,status,participant_role,party_size,dietary_notes,support_notes,privacy_consent)
  values(a.id,v_person,'website','mission_trip_guest',case when a.capacity is not null and v_used+v_size>a.capacity then 'waitlist' else 'applied' end,
    'participant',v_size,left(coalesce(p_form->>'diet',''),300),left(coalesce(p_form->>'note',''),500),true) returning * into r;
  insert into public.mission_trip_application_details(participation_id,applicant_name,phone,email,church,application_type,room_preference,role_wish)
  values(r.id,v_name,v_phone,left(v_email,254),left(coalesce(p_form->>'church',''),80),coalesce(p_form->>'type','participant'),coalesce(p_form->>'room','any'),left(coalesce(p_form->>'roleWish',''),80));
  perform public.activity_record_participation_audit(a.id,r.id,'mission_trip_guest_apply',null,to_jsonb(r),'website');
  return jsonb_build_object('ok',true,'guest',true);
end; $$;
revoke all on function public.mission_trip_guest_apply(text,jsonb,text) from public,authenticated;
grant execute on function public.mission_trip_guest_apply(text,jsonb,text) to anon;
comment on function public.mission_trip_guest_apply(text,jsonb,text) is
  'Intentional public mission trip application RPC: insert-only, consent and name/phone required, rate limited, never reads or changes existing people, never reveals an existing application.';
