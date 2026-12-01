-- #10593: cooperation is an independent, uncapped inquiry in the existing ledger, not a seat.
insert into public.activities(workspace_tenant_id,activity_key,activity_type,title,summary,starts_at,ends_at,venue,capacity,status,visibility,registration_open,metadata)
select id,'261225-christmas-cooperation','event','2026년 성탄 기관·단체 협력 문의','음식·물품 나눔, 자원봉사, 통역 및 행사 진행 협력','2026-12-25 15:00:00+09'::timestamptz,'2026-12-25 17:00:00+09'::timestamptz,'',null,'draft','private',false,jsonb_build_object('series_key','2026-christmas','session_kind','cooperation','fee_krw',0)
from public.tenants where slug='ekodimission'
on conflict(workspace_tenant_id,activity_key) do nothing;
-- #10593: Public projection of the existing canonical activity ledger.
-- No new table, no personal data, no registration activation, no direct table grant.
create or replace function public.mission_christmas_2026_public_catalog()
returns jsonb
language sql
stable
security definer
set search_path=public,pg_temp
as $$
  select jsonb_build_object('ok',true,'activities',coalesce((
    select jsonb_agg(jsonb_build_object(
      'activity_key',a.activity_key,
      'title',a.title,
      'summary',a.summary,
      'starts_at',a.starts_at,
      'ends_at',a.ends_at,
      'venue',a.venue,
      'capacity',a.capacity,
      'remaining',case when a.capacity is null then null else greatest(0,a.capacity-
        (select coalesce(sum(p.party_size),0)::integer from public.activity_participations p
          where p.activity_id=a.id and p.status in ('applied','confirmed','attended'))) end,
      'registration_open',public.activity_registration_is_open(a),
      'session_kind',a.metadata->>'session_kind',
      'venue_tentative',a.metadata->>'venue_tentative'='true'
    ) order by a.starts_at,a.activity_key)
    from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
    where t.slug='ekodimission'
      and a.metadata->>'series_key'='2026-christmas'
      and a.status in ('published','closed','archived') and a.visibility='public'
      and (a.activity_key in ('261225-christmas-worship','261225-christmas-open-table','261225-christmas-cooperation')
        or a.activity_key ~ '^2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm)$')
  ),'[]'::jsonb));
$$;
revoke all on function public.mission_christmas_2026_public_catalog() from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_public_catalog() to anon,authenticated;

create or replace function public.mission_christmas_2026_apply(p_keys text[],p_party_size integer,p_role text,p_note text,p_consent boolean,p_cancel boolean default false)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare
  v_person uuid:=private.current_person_id();
  a public.activities%rowtype;
  before_row public.activity_participations%rowtype;
  after_row public.activity_participations%rowtype;
  v_key text; v_size integer; v_used bigint; v_state text; v_role text;
  v_results jsonb:='[]'::jsonb;
begin
  if auth.uid() is null or v_person is null then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
  if not coalesce(p_cancel,false) and not coalesce(p_consent,false) then raise exception 'PRIVACY_CONSENT_REQUIRED'; end if;
  if coalesce(cardinality(p_keys),0) not between 1 and 17 or exists(select 1 from unnest(p_keys) k where k is null or k !~ '^(261225-christmas-(worship|open-table|cooperation)|2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm))$') then raise exception 'INVALID_ACTIVITY'; end if;
  if coalesce(p_party_size,0) not between 1 and 20 then raise exception 'INVALID_PARTY_SIZE'; end if;
  if coalesce(p_role,'') not in ('participant','mascot','card','interpretation','safety','support') then raise exception 'INVALID_ROLE'; end if;
  if not coalesce(p_cancel,false) and not exists(select 1 from public.person_contacts where person_id=v_person and kind in ('phone','email') and coalesce(normalized_value,'')<>'') then raise exception 'CONTACT_REQUIRED'; end if;
  if '261225-christmas-cooperation'=any(p_keys) then
    if cardinality(p_keys)<>1 then raise exception 'INVALID_ACTIVITY'; end if;
    if not coalesce(p_cancel,false) and (p_note is null or length(p_note)>500 or p_note !~ '^기관·단체: [^\n]+\n협력 내용: .+') then raise exception 'INVALID_COOPERATION'; end if;
  end if;
  -- Deterministic lock order for multi-session submissions. All-or-nothing transaction.
  for v_key in select distinct k from unnest(p_keys) k order by k loop
    select x.* into a from public.activities x join public.tenants t on t.id=x.workspace_tenant_id
    where t.slug='ekodimission' and x.activity_key=v_key and x.metadata->>'series_key'='2026-christmas' for update of x;
    if not found or not public.activity_registration_is_open(a) or a.starts_at<=now() then raise exception 'APPLICATION_CLOSED'; end if;
    select * into before_row from public.activity_participations where activity_id=a.id and person_id=v_person;
    if coalesce(p_cancel,false) then
      if before_row.id is null then continue; end if;
      if before_row.status='attended' then raise exception 'APPLICATION_CLOSED'; end if;
      update public.activity_participations set status='cancelled',cancelled_at=now(),updated_at=now()
      where id=before_row.id returning * into after_row;
    else
      if before_row.status='attended' then raise exception 'APPLICATION_CLOSED'; end if;
      v_size:=case when v_key like '%-outreach-%' or v_key='261225-christmas-cooperation' then 1 else p_party_size end;
      v_role:=case when v_key='261225-christmas-cooperation' then 'cooperation' when v_key like '%-outreach-%' then p_role else 'participant' end;
      select coalesce(sum(p.party_size),0) into v_used from public.activity_participations p
      where p.activity_id=a.id and p.person_id<>v_person and p.status in ('applied','confirmed','attended');
      v_state:='applied';
      if a.capacity is not null and v_used+v_size>a.capacity then
        if before_row.status in ('applied','confirmed') then raise exception 'CHRISTMAS_CAPACITY_EXCEEDED'; end if;
        v_state:='waitlist';
      elsif before_row.status='confirmed' then v_state:='confirmed'; end if;
      insert into public.activity_participations(activity_id,person_id,source_channel,source_ref,status,participant_role,party_size,support_notes,privacy_consent)
      values(a.id,v_person,'website','christmas_2026_member',v_state,v_role,v_size,left(coalesce(p_note,''),500),true)
      on conflict(activity_id,person_id) do update set status=excluded.status,party_size=excluded.party_size,participant_role=excluded.participant_role,support_notes=excluded.support_notes,privacy_consent=true,cancelled_at=null,updated_at=now()
      returning * into after_row;
    end if;
    perform public.activity_record_participation_audit(a.id,after_row.id,'christmas_member_change',case when before_row.id is null then null else to_jsonb(before_row) end,to_jsonb(after_row),'website');
    v_results:=v_results||jsonb_build_array(jsonb_build_object('activity_key',a.activity_key,'status',after_row.status,'party_size',after_row.party_size));
  end loop;
  return jsonb_build_object('ok',true,'applications',v_results);
end;
$$;
revoke all on function public.mission_christmas_2026_apply(text[],integer,text,text,boolean,boolean) from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_apply(text[],integer,text,text,boolean,boolean) to authenticated;
