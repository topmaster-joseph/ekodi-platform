-- #10593: guest intake without granting anonymous access to existing identities.
-- Participation remains in the existing Activity ledger. Auxiliary private receipt
-- stores only unverified contact and ownership proof; it is not a second roster.
create table private.christmas_2026_guest_receipts (
 guest_person_id uuid primary key references public.people(id) on delete restrict,
 email text not null check(length(email)<=254),
 phone text not null default '' check(length(phone)<=40),
 receipt_hash text not null unique check(length(receipt_hash)=64),
 created_txid bigint not null,
 created_at timestamptz not null default now(),
 claimed_person_id uuid references public.people(id) on delete restrict,
 claimed_txid bigint,
 claimed_at timestamptz
);
alter table private.christmas_2026_guest_receipts enable row level security;
revoke all on private.christmas_2026_guest_receipts from public,anon,authenticated,service_role;
create index christmas_2026_guest_email_time_idx on private.christmas_2026_guest_receipts(email,created_at desc);

-- A claim is a transfer of ownership, not a change to attendance or capacity.
-- Verify exact row transition and one-transaction receipt authorization.
create function private.christmas_2026_is_claim_transition(p_old public.activity_participations,p_new public.activity_participations)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce(auth.role()='authenticated' and auth.uid() is not null
  and p_old.source_ref='christmas_2026_guest' and p_new.source_ref='christmas_2026_member'
  and p_new.person_id=private.current_person_id()
  and (to_jsonb(p_old)-'person_id'-'source_ref'-'updated_at')=(to_jsonb(p_new)-'person_id'-'source_ref'-'updated_at')
  and exists(select 1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
    where a.id=p_old.activity_id and a.metadata->>'series_key'='2026-christmas' and t.slug='ekodimission')
  and exists(select 1 from private.christmas_2026_guest_receipts g
    where g.guest_person_id=p_old.person_id and g.claimed_person_id=p_new.person_id
      and g.claimed_txid=txid_current()),false);
$$;
revoke all on function private.christmas_2026_is_claim_transition(public.activity_participations,public.activity_participations) from public,anon,authenticated,service_role;

-- Preserve existing closure checks everywhere, except the verified ownership-only
-- transfer. Closed event status still cannot be changed through self-service.
create or replace function public.activity_block_closed_public_registration()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare v_activity public.activities%rowtype;
begin
 if new.source_channel in ('admin','import') then return new; end if;
 if tg_op='UPDATE' then
  if private.christmas_2026_is_claim_transition(old,new) then return new; end if;
 end if;
 select * into v_activity from public.activities where id=new.activity_id;
 if not found or not public.activity_registration_is_open(v_activity) then raise exception 'APPLICATION_CLOSED'; end if;
 return new;
end; $$;
revoke all on function public.activity_block_closed_public_registration() from public;

-- #10593: authenticated self-service on the existing Activity ledger.
-- No guest impersonation, separate participant store, public activation or new table.
create or replace function public.mission_christmas_2026_identity_guard()
returns trigger language plpgsql security definer
set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_person uuid;
begin
  select * into a from public.activities where id=new.activity_id;
  if not found or a.metadata->>'series_key' is distinct from '2026-christmas' then return new; end if;
  if not exists(select 1 from public.tenants t where t.id=a.workspace_tenant_id and t.slug='ekodimission') then return new; end if;
  -- Direct trusted database maintenance is not an HTTP client; PostgREST callers
  -- always carry a JWT role. Never authorize via user-supplied source_channel.
  if coalesce(auth.role(),'') not in ('anon','authenticated','service_role') then
    if session_user in ('postgres','supabase_admin') then return new; end if;
    raise exception 'CHRISTMAS_AUTH_REQUIRED';
  end if;
  -- Only a receipt created inside this transaction permits a guest INSERT.
  if tg_op='INSERT' and auth.role()='anon' and auth.uid() is null
    and new.source_channel='website' and new.source_ref='christmas_2026_guest'
    and new.status in ('applied','waitlist') and new.privacy_consent
    and exists(select 1 from private.christmas_2026_guest_receipts g
      where g.guest_person_id=new.person_id and g.created_txid=txid_current()
        and g.claimed_person_id is null) then return new; end if;
  if tg_op='UPDATE' then
    if private.christmas_2026_is_claim_transition(old,new) then return new; end if;
  end if;
  if auth.role()='service_role' then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
  if auth.uid() is null then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
  if public.activity_is_workspace_operator(a.workspace_tenant_id) then return new; end if;
  v_person:=private.current_person_id();
  if v_person is null or v_person<>new.person_id then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
  if new.source_channel<>'website' then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
  if tg_op='UPDATE' and (old.person_id<>new.person_id or old.activity_id<>new.activity_id) then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
  return new;
end;
$$;
revoke all on function public.mission_christmas_2026_identity_guard() from public,anon,authenticated,service_role;
drop trigger if exists mission_christmas_2026_identity_guard on public.activity_participations;
create trigger mission_christmas_2026_identity_guard before insert or update on public.activity_participations
for each row execute function public.mission_christmas_2026_identity_guard();

create or replace function public.mission_christmas_2026_guest_apply(
 p_keys text[],p_name text,p_email text,p_phone text,p_party_size integer,p_role text,p_note text,p_consent boolean,p_website text default ''
) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_person uuid; v_receipt text; v_email text:=lower(trim(coalesce(p_email,''))); v_phone text:=trim(coalesce(p_phone,''));
 v_name text:=trim(coalesce(p_name,'')); v_key text; a public.activities%rowtype;
 v_size integer; v_limit integer; v_used bigint; v_status text; v_role text;
 v_row public.activity_participations%rowtype; v_results jsonb:='[]'::jsonb;
begin
 if auth.role() is distinct from 'anon' or auth.uid() is not null then raise exception 'CHRISTMAS_GUEST_ONLY'; end if;
 if not coalesce(p_consent,false) then raise exception 'PRIVACY_CONSENT_REQUIRED'; end if;
 if coalesce(p_website,'')<>'' then raise exception 'INVALID_FIELDS'; end if;
 if length(v_name) not between 1 and 80 or length(v_email)>254 or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or length(v_phone)>40 or (v_phone<>'' and regexp_replace(v_phone,'[^0-9]','','g') !~ '^[0-9]{8,20}$') then raise exception 'INVALID_FIELDS'; end if;
 if coalesce(cardinality(p_keys),0) not between 1 and 17 or exists(select 1 from unnest(p_keys) k where k is null or k !~ '^(261225-christmas-(worship|open-table|cooperation)|2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm))$') then raise exception 'INVALID_ACTIVITY'; end if;
 if coalesce(p_party_size,0) not between 1 and 20 or coalesce(p_role,'') not in ('participant','mascot','card','interpretation','safety','support') or length(coalesce(p_note,''))>500 then raise exception 'INVALID_FIELDS'; end if;
 if '261225-christmas-cooperation'=any(p_keys) and (cardinality(p_keys)<>1 or coalesce(p_note,'') !~ '^기관·단체: [^\n]+\n협력 내용: .+') then raise exception 'INVALID_COOPERATION'; end if;
 -- Rate bound at the DB boundary even when a caller bypasses the site gateway.
 perform pg_advisory_xact_lock(hashtextextended('christmas-guest:'||v_email,0));
 if (select count(*) from private.christmas_2026_guest_receipts where email=v_email and created_at>now()-interval '1 day')>=3 then raise exception 'GUEST_RATE_LIMIT'; end if;
 -- Never resolve or mutate an existing Person from unverified guest contact.
 insert into public.people(display_name,status) values(v_name,'active') returning id into v_person;
 v_receipt:=encode(extensions.gen_random_bytes(24),'hex');
 insert into private.christmas_2026_guest_receipts(guest_person_id,email,phone,receipt_hash,created_txid)
 values(v_person,v_email,v_phone,encode(extensions.digest(v_receipt,'sha256'),'hex'),txid_current());
 for v_key in select distinct k from unnest(p_keys) k order by k loop
  select x.* into a from public.activities x join public.tenants t on t.id=x.workspace_tenant_id
   where t.slug='ekodimission' and x.activity_key=v_key and x.metadata->>'series_key'='2026-christmas' for update of x;
  if not found or not public.activity_registration_is_open(a) or a.starts_at<=now() then raise exception 'APPLICATION_CLOSED'; end if;
  v_size:=case when v_key like '%-outreach-%' or v_key='261225-christmas-cooperation' then 1 else p_party_size end;
  v_role:=case when v_key='261225-christmas-cooperation' then 'cooperation' when v_key like '%-outreach-%' then p_role else 'participant' end;
  v_limit:=case when v_key='261225-christmas-open-table' then least(50,coalesce(a.capacity,50)) when v_key like '%-outreach-%' then least(5,coalesce(a.capacity,5)) else a.capacity end;
  select coalesce(sum(p.party_size),0) into v_used from public.activity_participations p where p.activity_id=a.id and p.status in ('applied','confirmed','attended');
  v_status:=case when v_limit is not null and v_used+v_size>v_limit then 'waitlist' else 'applied' end;
  insert into public.activity_participations(activity_id,person_id,source_channel,source_ref,status,participant_role,party_size,support_notes,privacy_consent)
   values(a.id,v_person,'website','christmas_2026_guest',v_status,v_role,v_size,coalesce(p_note,''),true) returning * into v_row;
  perform public.activity_record_participation_audit(a.id,v_row.id,'christmas_guest_submit',null,to_jsonb(v_row),'website');
  v_results:=v_results||jsonb_build_array(jsonb_build_object('activity_key',v_key,'status',v_status,'party_size',v_size));
 end loop;
 return jsonb_build_object('ok',true,'receipt',v_receipt,'applications',v_results);
end; $$;
revoke all on function public.mission_christmas_2026_guest_apply(text[],text,text,text,integer,text,text,boolean,text) from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_guest_apply(text[],text,text,text,integer,text,text,boolean,text) to anon;

create or replace function public.mission_christmas_2026_claim(p_receipt text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 v_person uuid:=private.current_person_id(); v_email text; g private.christmas_2026_guest_receipts%rowtype;
 a public.activities%rowtype; p public.activity_participations%rowtype; after_row public.activity_participations%rowtype;
begin
 if auth.uid() is null or v_person is null or auth.role() is distinct from 'authenticated' then raise exception 'CHRISTMAS_AUTH_REQUIRED'; end if;
 select lower(trim(email)) into v_email from auth.users where id=auth.uid() and email_confirmed_at is not null;
 if v_email is null or coalesce(p_receipt,'') !~ '^[a-f0-9]{48}$' then raise exception 'CLAIM_INVALID'; end if;
 select * into g from private.christmas_2026_guest_receipts where receipt_hash=encode(extensions.digest(p_receipt,'sha256'),'hex') for update;
 if not found or g.email<>v_email or g.claimed_person_id is not null then raise exception 'CLAIM_INVALID'; end if;
 -- Lock the same activity rows in the same key order as member/guest intake.
 for a in select x.* from public.activities x join public.tenants t on t.id=x.workspace_tenant_id join public.activity_participations q on q.activity_id=x.id
   where t.slug='ekodimission' and x.metadata->>'series_key'='2026-christmas' and q.person_id=g.guest_person_id order by x.activity_key for update of x loop
  if exists(select 1 from public.activity_participations q where q.activity_id=a.id and q.person_id=v_person) then raise exception 'CLAIM_REVIEW_REQUIRED'; end if;
 end loop;
 update private.christmas_2026_guest_receipts set claimed_person_id=v_person,claimed_txid=txid_current(),claimed_at=now() where guest_person_id=g.guest_person_id;
 for p in select q.* from public.activity_participations q join public.activities x on x.id=q.activity_id join public.tenants t on t.id=x.workspace_tenant_id
   where q.person_id=g.guest_person_id and q.source_ref='christmas_2026_guest' and t.slug='ekodimission' and x.metadata->>'series_key'='2026-christmas' order by x.activity_key loop
  update public.activity_participations set person_id=v_person,source_ref='christmas_2026_member',updated_at=now() where id=p.id returning * into after_row;
  perform public.activity_record_participation_audit(p.activity_id,p.id,'christmas_guest_claim',to_jsonb(p),to_jsonb(after_row),'website');
 end loop;
 return public.mission_christmas_2026_my_applications();
end; $$;
revoke all on function public.mission_christmas_2026_claim(text) from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_claim(text) to authenticated;

-- Existing admin snapshot owns the authorization check. Unverified guest contact
-- is available only to an authorized Mission operator, not to member/public RPCs.
create or replace function public.mission_christmas_2026_admin_snapshot(p_workspace_slug text,p_activity_key text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare d jsonb;
begin
 if p_workspace_slug is distinct from 'ekodimission' or p_activity_key is null or p_activity_key !~ '^(261225-christmas-(worship|open-table|cooperation)|2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm))$' then raise exception 'ACTIVITY_ADMIN_FORBIDDEN'; end if;
 d:=public.activity_admin_snapshot(p_workspace_slug,p_activity_key);
 return jsonb_set(d,'{participants}',coalesce((select jsonb_agg(case when g.guest_person_id is null then x.item else
  x.item||jsonb_build_object('email',g.email,'phone',g.phone,'source_ref','christmas_2026_guest') end order by x.ord)
  from jsonb_array_elements(d->'participants') with ordinality x(item,ord)
  left join private.christmas_2026_guest_receipts g on g.guest_person_id=(x.item->>'person_id')::uuid and g.claimed_person_id is null),'[]'::jsonb));
end; $$;
revoke all on function public.mission_christmas_2026_admin_snapshot(text,text) from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_admin_snapshot(text,text) to authenticated;

-- Advertise the capability only after this entire schema transaction succeeds.
create or replace function public.mission_christmas_2026_public_catalog()
returns jsonb
language sql
stable
security definer
set search_path=public,pg_temp
as $$
  select jsonb_build_object('ok',true,'guest_registration_ready',true,'activities',coalesce((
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

