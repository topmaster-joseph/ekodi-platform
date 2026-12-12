-- EKODI Presence QR self check-in (EKODI-PRESENCE-QR-001, 2026-12-13).
-- Owner instruction: every site that keeps a member roster checks event attendance by QR,
-- starting with 에코디교회(ekodi-church) and 에코디선교회(ekodimission).
--
-- Principles (additive, tenant-private, non-biometric):
--  * Every Presence session carries a random QR token. Staff show it on screen or print it;
--    staff can rotate it at any time, which invalidates every earlier QR for that session.
--  * Only a signed-in EKODI account with a confirmed email can check in, only while the
--    session is open and within its time window.
--  * A QR scan never invents an identity. If the account matches the tenant's member roster
--    (church roster by confirmed email, tenant membership, site access, or an existing verified
--    Presence person), attendance is recorded with verification_method='qr'.
--    Otherwise a pending observation (origin='qr') is queued for a human to confirm.
--  * QR attendance is not a point award: ekodi_points_private.award_verified_attendance still
--    requires a recorded operator mutation.
--  * No new tables (staging proof expects exactly 7 presence_private tables).

alter table presence_private.sessions add column if not exists qr_token text;
alter table presence_private.sessions add column if not exists qr_issued_at timestamptz;
create unique index if not exists presence_sessions_qr_token
  on presence_private.sessions(qr_token) where qr_token is not null;

alter table presence_private.observations add column if not exists claimant_id uuid
  references auth.users(id) on delete set null;
create unique index if not exists presence_obs_qr_claimant
  on presence_private.observations(tenant_id,session_id,claimant_id) where claimant_id is not null;

create or replace function presence_private.new_qr_token()
returns text language sql volatile
set search_path=pg_catalog as $$
  select replace(gen_random_uuid()::text,'-','')||substr(replace(gen_random_uuid()::text,'-',''),1,8)
$$;
revoke all on function presence_private.new_qr_token() from public,anon,authenticated;

-- Every new session gets a QR automatically ("항상 큐알로 출석체크").
create or replace function presence_private.sessions_issue_qr()
returns trigger language plpgsql
set search_path=pg_catalog,presence_private as $$
begin
  if new.qr_token is null then
    new.qr_token:=presence_private.new_qr_token();
    new.qr_issued_at:=now();
  end if;
  return new;
end;
$$;
revoke all on function presence_private.sessions_issue_qr() from public,anon,authenticated;
drop trigger if exists presence_sessions_issue_qr on presence_private.sessions;
create trigger presence_sessions_issue_qr before insert on presence_private.sessions
for each row execute function presence_private.sessions_issue_qr();

update presence_private.sessions
   set qr_token=presence_private.new_qr_token(),qr_issued_at=now()
 where qr_token is null and status in ('scheduled','open');

-- Staff QR console: current QR for a session (issued lazily), optional rotation, live counts.
create or replace function public.presence_qr_admin(p_tenant_slug text,p_actor uuid,p_session uuid,p_rotate boolean default false)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid; s presence_private.sessions%rowtype;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if not public.presence_staff_allowed(v_tenant,p_actor) then
    raise exception 'tenant_staff_required' using errcode='42501';
  end if;
  select * into s from presence_private.sessions where tenant_id=v_tenant and id=p_session for update;
  if s.id is null then raise exception 'session_not_found' using errcode='22023'; end if;
  if p_rotate or s.qr_token is null then
    update presence_private.sessions set qr_token=presence_private.new_qr_token(),qr_issued_at=now()
     where id=s.id returning * into s;
    insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
    values(v_tenant,p_actor,'issue_qr',s.id,jsonb_build_object('rotated',coalesce(p_rotate,false)));
  end if;
  return jsonb_build_object(
    'session_id',s.id,'title',s.title,'starts_at',s.starts_at,'status',s.status,
    'token',s.qr_token,'issued_at',s.qr_issued_at,
    'qr_attended',(select count(*) from presence_private.attendances a
      where a.tenant_id=v_tenant and a.session_id=s.id and a.verification_method='qr' and a.status<>'retracted'),
    'attended',(select count(distinct a.person_id) from presence_private.attendances a
      where a.tenant_id=v_tenant and a.session_id=s.id and a.status<>'retracted'),
    'qr_pending',(select count(*) from presence_private.observations o
      where o.tenant_id=v_tenant and o.session_id=s.id and o.origin='qr' and o.state='pending'),
    'recent',coalesce((select jsonb_agg(jsonb_build_object('name',x.display_name,'status',x.status,'at',x.recorded_at) order by x.recorded_at desc)
      from (select p.display_name,a.status,a.recorded_at from presence_private.attendances a
            join presence_private.people p on p.id=a.person_id and p.tenant_id=a.tenant_id
            where a.tenant_id=v_tenant and a.session_id=s.id and a.verification_method='qr' and a.status<>'retracted'
            order by a.recorded_at desc limit 12) x),'[]'::jsonb)
  );
end;
$$;

-- Member self check-in from a scanned QR.
create or replace function public.presence_qr_check_in(p_tenant_slug text,p_actor uuid,p_session uuid,p_token text)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare
  v_tenant uuid;
  s presence_private.sessions%rowtype;
  v_email text;
  v_confirmed timestamptz;
  v_name text;
  v_central uuid;
  v_member uuid;
  v_roster_name text;
  v_source text;
  v_person uuid;
  v_person_status text;
  v_status text;
  v_existing text;
  v_label text;
  v_local text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null or p_session is null or p_token is null or p_token !~ '^[0-9a-f]{40}$' then
    raise exception 'qr_invalid' using errcode='22023';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if v_tenant is null then raise exception 'qr_invalid' using errcode='22023'; end if;
  select * into s from presence_private.sessions where tenant_id=v_tenant and id=p_session;
  if s.id is null or s.qr_token is null or s.qr_token<>p_token then
    raise exception 'qr_invalid' using errcode='22023';
  end if;
  if s.status<>'open' then raise exception 'qr_session_not_open' using errcode='22023'; end if;
  if now()<s.starts_at-interval '3 hours' or now()>s.starts_at+interval '12 hours' then
    raise exception 'qr_outside_window' using errcode='22023';
  end if;

  select u.email,u.email_confirmed_at,
         nullif(trim(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'nickname')),'')
    into v_email,v_confirmed,v_name
  from auth.users u where u.id=p_actor;
  if v_email is null or v_confirmed is null then
    raise exception 'identity_required' using errcode='42501';
  end if;
  select li.person_id into v_central from public.login_identities li
   where li.auth_user_id=p_actor and li.status='active' order by li.created_at limit 1;

  -- Serialize one account's check-in per tenant (double scans, retries).
  perform pg_advisory_xact_lock(hashtextextended('presence-qr:'||v_tenant::text||':'||p_actor::text,0));

  -- Roster sources, strongest first. Each is tenant-scoped.
  if v_central is not null then
    select p.id,p.identity_status into v_person,v_person_status from presence_private.people p
     where p.tenant_id=v_tenant and p.central_person_id=v_central limit 1;
    if v_person is not null and v_person_status='withdrawn' then
      v_person:=null; v_source:='withdrawn';
    elsif v_person is not null and v_person_status='verified' then
      v_source:='presence_registry';
    end if;
  end if;
  if v_source is null and to_regclass('church_private.members') is not null then
    execute 'select m.id,coalesce(m.preferred_name,m.full_name) from church_private.members m
              where m.tenant_id=$1 and lower(m.email)=lower($2) and m.status<>''inactive''
              order by (m.status=''active'') desc,m.created_at limit 1'
      into v_member,v_roster_name using v_tenant,v_email;
    if v_member is not null then v_source:='church_roster'; end if;
  end if;
  if v_source is null and exists(select 1 from public.tenant_members tm
      where tm.tenant_id=v_tenant and tm.user_id=p_actor and tm.status='active') then
    v_source:='tenant_member';
  end if;
  if v_source is null and exists(select 1 from public.site_access_registry sar
      where sar.tenant_id=v_tenant and lower(sar.email)=lower(v_email) and sar.status='active') then
    v_source:='site_access';
  end if;

  if v_source is null or v_source='withdrawn' then
    -- Not on the roster: queue for a human; never auto-create a verified identity.
    v_local:=split_part(v_email,'@',1);
    v_label:=left('QR · '||coalesce(v_name,'이름 미입력')||' · '||left(v_local,3)||'***@'||split_part(v_email,'@',2),100);
    insert into presence_private.observations(tenant_id,session_id,origin,provisional_label,claimant_id)
    values(v_tenant,s.id,'qr',v_label,p_actor)
    on conflict (tenant_id,session_id,claimant_id) where claimant_id is not null do nothing;
    if found then
      insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
      values(v_tenant,p_actor,'qr_pending',s.id,jsonb_build_object('session_id',s.id));
    end if;
    return jsonb_build_object('result','pending','title',s.title,'starts_at',s.starts_at);
  end if;

  if v_person is null and v_member is not null then
    select p.id into v_person from presence_private.people p
     where p.tenant_id=v_tenant and p.member_ref=v_member and p.identity_status='verified'
       and (p.central_person_id is null or p.central_person_id=v_central)
     order by p.created_at limit 1;
    if v_person is not null and v_central is not null then
      update presence_private.people set central_person_id=v_central,updated_at=now()
       where id=v_person and central_person_id is null;
    end if;
  end if;
  if v_person is null and v_central is not null then
    -- An unverified registry row for this person is upgraded only on a roster match.
    update presence_private.people set identity_status='verified',member_ref=coalesce(member_ref,v_member),updated_at=now()
     where tenant_id=v_tenant and central_person_id=v_central and identity_status='unverified'
     returning id into v_person;
  end if;
  if v_person is null and v_central is null then
    -- Accounts without a central person link: reuse the person this account checked in as before.
    select a.person_id into v_person from presence_private.attendances a
      join presence_private.people p on p.id=a.person_id and p.tenant_id=a.tenant_id and p.identity_status='verified'
     where a.tenant_id=v_tenant and a.recorded_by=p_actor and a.verification_method='qr'
     order by a.recorded_at desc limit 1;
  end if;
  if v_person is null then
    insert into presence_private.people(tenant_id,display_name,member_ref,central_person_id,identity_status)
    values(v_tenant,left(coalesce(v_roster_name,v_name,split_part(v_email,'@',1)),120),v_member,v_central,'verified')
    returning id into v_person;
  end if;

  v_status:=case when now()>s.starts_at+interval '30 minutes' then 'late' else 'present' end;
  insert into presence_private.attendances(tenant_id,session_id,person_id,channel,status,verification_method,recorded_by)
  values(v_tenant,s.id,v_person,'onsite',v_status,'qr',p_actor)
  on conflict (tenant_id,session_id,person_id,channel) do nothing;
  if not found then
    select a.status into v_existing from presence_private.attendances a
     where a.tenant_id=v_tenant and a.session_id=s.id and a.person_id=v_person and a.channel='onsite';
    return jsonb_build_object('result',case when v_existing='retracted' then 'retracted' else 'already' end,
      'status',v_existing,'title',s.title,'starts_at',s.starts_at,
      'name',(select display_name from presence_private.people where id=v_person));
  end if;
  insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
  values(v_tenant,p_actor,'qr_check_in',s.id,jsonb_build_object('session_id',s.id,'person_id',v_person,'roster_source',v_source,'status',v_status));
  return jsonb_build_object('result','checked_in','status',v_status,'title',s.title,'starts_at',s.starts_at,
    'name',(select display_name from presence_private.people where id=v_person),'recorded_at',now());
end;
$$;

revoke all on function public.presence_qr_admin(text,uuid,uuid,boolean) from public,anon,authenticated;
revoke all on function public.presence_qr_check_in(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.presence_qr_admin(text,uuid,uuid,boolean) to service_role;
grant execute on function public.presence_qr_check_in(text,uuid,uuid,text) to service_role;
