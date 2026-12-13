-- EKODI Presence QR approval flow (EKODI-PRESENCE-QR-002, 2026-12-13).
-- Owner instruction: the attendance QR is also shared in 주보·순서지; each member checks in
-- themselves, and only when a site manager approves does it count in that member's own
-- attendance / participation record.
--
-- Changes to EKODI-PRESENCE-QR-001 (20261213030000):
--  * presence_qr_check_in never records attendance by itself any more. Every scan becomes a
--    pending request (observation origin='qr') carrying the roster match as a *suggestion*.
--  * The token becomes optional: the live on-screen QR carries it (channel 'live'); the
--    printed/shared 주보 QR (ekodi.kr/checkin?site=church) has none (channel 'bulletin').
--    Approval is the gate either way.
--  * presence_qr_review: staff approve (one, many, or every roster match) or reject.
--    Approval records attendance (verification_method='qr', recorded_by=staff,
--    observation_id=request) and, where the tenant keeps a church roster, mirrors it into
--    church_private.attendance_records so it appears in the member's own 출결 screen.
--  * presence_open_sessions: signed-in members see which meetings are open now (titles only).
--  * presence_my_attendance: a member sees only their own approved attendance and requests.
-- No new tables (staging proof expects exactly 7 presence_private tables).

alter table presence_private.observations add column if not exists qr_channel text;
alter table presence_private.observations add column if not exists requested_status text;
alter table presence_private.observations add column if not exists roster_source text;
alter table presence_private.observations add column if not exists roster_member_ref uuid;
alter table presence_private.observations add column if not exists suggested_person_id uuid;
alter table presence_private.observations add column if not exists claimant_name text;
alter table presence_private.sessions add column if not exists church_service_id uuid;

do $$
begin
  if not exists(select 1 from pg_constraint where conname='presence_obs_qr_channel_check') then
    alter table presence_private.observations add constraint presence_obs_qr_channel_check
      check (qr_channel is null or qr_channel in ('live','bulletin'));
  end if;
  if not exists(select 1 from pg_constraint where conname='presence_obs_requested_status_check') then
    alter table presence_private.observations add constraint presence_obs_requested_status_check
      check (requested_status is null or requested_status in ('present','late'));
  end if;
end $$;

-- Roster lookup shared by check-in and approval. Tenant-scoped; strongest source first.
create or replace function presence_private.qr_roster_match(p_tenant uuid,p_actor uuid,p_email text,p_central uuid)
returns table(source text,member_ref uuid,roster_name text,person_id uuid)
language plpgsql stable security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_person uuid; v_status text; v_member uuid; v_name text;
begin
  if p_central is not null then
    select p.id,p.identity_status into v_person,v_status from presence_private.people p
     where p.tenant_id=p_tenant and p.central_person_id=p_central limit 1;
    if v_status='withdrawn' then
      return query select 'withdrawn'::text,null::uuid,null::text,null::uuid; return;
    end if;
    if v_status<>'verified' then v_person:=null; end if;
  end if;
  if v_person is null then
    -- Someone a manager already approved here before (e.g. a first-time visitor): reuse that person.
    select o.person_id into v_person from presence_private.observations o
      join presence_private.people p on p.tenant_id=o.tenant_id and p.id=o.person_id and p.identity_status='verified'
     where o.tenant_id=p_tenant and o.claimant_id=p_actor and o.state='linked'
     order by o.resolved_at desc limit 1;
    if v_person is not null then
      select p.member_ref into v_member from presence_private.people p where p.id=v_person;
    end if;
  end if;
  if v_member is null and to_regclass('church_private.members') is not null then
    execute 'select m.id,coalesce(m.preferred_name,m.full_name) from church_private.members m
              where m.tenant_id=$1 and m.status<>''inactive''
                and (m.auth_user_id=$2 or ($3 is not null and lower(m.email)=lower($3)))
              order by (m.auth_user_id=$2) desc nulls last,(m.status=''active'') desc,m.created_at limit 1'
      into v_member,v_name using p_tenant,p_actor,p_email;
  end if;
  if v_person is null and v_member is not null then
    select p.id into v_person from presence_private.people p
     where p.tenant_id=p_tenant and p.member_ref=v_member and p.identity_status='verified' order by p.created_at limit 1;
  end if;
  if v_person is not null then
    return query select (case when v_member is not null then 'church_roster' else 'presence_registry' end)::text,v_member,v_name,v_person; return;
  end if;
  if v_member is not null then
    return query select 'church_roster'::text,v_member,v_name,null::uuid; return;
  end if;
  if exists(select 1 from public.tenant_members tm where tm.tenant_id=p_tenant and tm.user_id=p_actor and tm.status='active') then
    return query select 'tenant_member'::text,null::uuid,null::text,null::uuid; return;
  end if;
  if p_email is not null and exists(select 1 from public.site_access_registry sar
      where sar.tenant_id=p_tenant and lower(sar.email)=lower(p_email) and sar.status='active') then
    return query select 'site_access'::text,null::uuid,null::text,null::uuid; return;
  end if;
  return query select null::text,null::uuid,null::text,null::uuid;
end;
$$;
revoke all on function presence_private.qr_roster_match(uuid,uuid,text,uuid) from public,anon,authenticated;

-- Member self check-in: always a pending request for a manager to approve.
create or replace function public.presence_qr_check_in(p_tenant_slug text,p_actor uuid,p_session uuid,p_token text)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare
  v_tenant uuid; s presence_private.sessions%rowtype;
  v_email text; v_confirmed timestamptz; v_name text; v_central uuid;
  m record; v_obs presence_private.observations%rowtype; v_att text; v_channel text; v_label text; v_display text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null or p_session is null or (p_token is not null and p_token !~ '^[0-9a-f]{40}$') then
    raise exception 'qr_invalid' using errcode='22023';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if v_tenant is null then raise exception 'qr_invalid' using errcode='22023'; end if;
  select * into s from presence_private.sessions where tenant_id=v_tenant and id=p_session;
  if s.id is null or (p_token is not null and (s.qr_token is null or s.qr_token<>p_token)) then
    raise exception 'qr_invalid' using errcode='22023';
  end if;
  if s.status<>'open' then raise exception 'qr_session_not_open' using errcode='22023'; end if;
  if now()<s.starts_at-interval '3 hours' or now()>s.starts_at+interval '12 hours' then
    raise exception 'qr_outside_window' using errcode='22023';
  end if;
  v_channel:=case when p_token is null then 'bulletin' else 'live' end;

  select u.email,u.email_confirmed_at,
         nullif(trim(coalesce(u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name',u.raw_user_meta_data->>'nickname')),'')
    into v_email,v_confirmed,v_name
  from auth.users u where u.id=p_actor;
  if v_email is null or v_confirmed is null then
    raise exception 'identity_required' using errcode='42501';
  end if;
  select li.person_id into v_central from public.login_identities li
   where li.auth_user_id=p_actor and li.status='active' limit 1;

  perform pg_advisory_xact_lock(hashtextextended('presence-qr:'||v_tenant::text||':'||p_actor::text,0));
  select * into m from presence_private.qr_roster_match(v_tenant,p_actor,v_email,v_central);
  v_display:=left(coalesce(m.roster_name,v_name,split_part(v_email,'@',1)),120);

  -- Already counted (approved earlier or recorded by staff)?
  if m.person_id is not null then
    select a.status into v_att from presence_private.attendances a
     where a.tenant_id=v_tenant and a.session_id=s.id and a.person_id=m.person_id and a.status<>'retracted' limit 1;
    if v_att is not null then
      return jsonb_build_object('result','already','status',v_att,'title',s.title,'starts_at',s.starts_at,'name',v_display);
    end if;
  end if;
  select * into v_obs from presence_private.observations o
   where o.tenant_id=v_tenant and o.session_id=s.id and o.claimant_id=p_actor;
  if v_obs.id is not null then
    return jsonb_build_object('result',case v_obs.state when 'linked' then 'already' when 'discarded' then 'rejected' else 'pending' end,
      'title',s.title,'starts_at',s.starts_at,'name',v_display,'requested_at',v_obs.observed_at);
  end if;

  v_label:=left('QR · '||v_display||' · '||left(split_part(v_email,'@',1),3)||'***@'||split_part(v_email,'@',2),100);
  insert into presence_private.observations(tenant_id,session_id,origin,provisional_label,claimant_id,qr_channel,
      requested_status,roster_source,roster_member_ref,suggested_person_id,claimant_name)
  values(v_tenant,s.id,'qr',v_label,p_actor,v_channel,
      case when now()>s.starts_at+interval '30 minutes' then 'late' else 'present' end,
      nullif(m.source,'withdrawn'),m.member_ref,m.person_id,v_display)
  returning * into v_obs;
  insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
  values(v_tenant,p_actor,'qr_request',s.id,jsonb_build_object('observation_id',v_obs.id,'channel',v_channel,'roster_source',m.source));
  return jsonb_build_object('result','pending','title',s.title,'starts_at',s.starts_at,'name',v_display,
    'requested_at',v_obs.observed_at,'roster_matched',m.source is not null and m.source<>'withdrawn');
end;
$$;

-- Meetings a signed-in member can check into right now (titles only).
create or replace function public.presence_open_sessions(p_tenant_slug text,p_actor uuid)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null then raise exception 'identity_required' using errcode='42501'; end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  return jsonb_build_object('sessions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at) order by s.starts_at)
    from presence_private.sessions s where s.tenant_id=v_tenant and s.status='open'
     and now() between s.starts_at-interval '3 hours' and s.starts_at+interval '12 hours'),'[]'::jsonb));
end;
$$;

-- Mirror one approved attendance into the church roster register (member's own 출결 screen).
create or replace function presence_private.qr_sync_church(p_tenant uuid,p_session uuid,p_person uuid,p_claimant uuid,p_status text,p_at timestamptz,p_actor uuid)
returns text language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_member uuid; v_service uuid; v_slug text; s presence_private.sessions%rowtype; v_email text;
begin
  if to_regclass('church_private.members') is null or to_regclass('church_private.attendance_records') is null
     or to_regclass('church.services') is null then
    return 'no_church_roster';
  end if;
  select p.member_ref into v_member from presence_private.people p where p.tenant_id=p_tenant and p.id=p_person;
  if v_member is not null then
    execute 'select id from church_private.members where tenant_id=$1 and id=$2' into v_member using p_tenant,v_member;
  end if;
  if v_member is null and p_claimant is not null then
    select u.email into v_email from auth.users u where u.id=p_claimant and u.email_confirmed_at is not null;
    execute 'select id from church_private.members where tenant_id=$1 and status<>''inactive''
              and (auth_user_id=$2 or ($3 is not null and lower(email)=lower($3)))
              order by (auth_user_id=$2) desc nulls last,created_at limit 1'
      into v_member using p_tenant,p_claimant,v_email;
    if v_member is not null then
      update presence_private.people set member_ref=v_member,updated_at=now()
       where tenant_id=p_tenant and id=p_person and member_ref is null;
    end if;
  end if;
  if v_member is null then return 'not_on_church_roster'; end if;

  select * into s from presence_private.sessions where tenant_id=p_tenant and id=p_session for update;
  select slug into v_slug from public.tenants where id=p_tenant;
  v_service:=s.church_service_id;
  if v_service is not null then
    execute 'select id from church.services where tenant_id=$1 and id=$2' into v_service using p_tenant,v_service;
  end if;
  if v_service is null then
    execute 'insert into church.services(tenant_id,church_slug,service_date,title,status,created_by)
             values($1,$2,($3 at time zone ''Asia/Seoul'')::date,$4,''complete'',$5) returning id'
      into v_service using p_tenant,v_slug,s.starts_at,s.title,p_actor;
    update presence_private.sessions set church_service_id=v_service where id=s.id;
  end if;
  execute 'insert into church_private.attendance_records(tenant_id,church_slug,service_id,member_id,attendance_state,check_in_at,source,note,recorded_by)
           values($1,$2,$3,$4,$5,$6,''checkin'',''QR 출석 · 관리자 승인'',$7)
           on conflict (tenant_id,service_id,member_id) do nothing'
    using p_tenant,v_slug,v_service,v_member,p_status,p_at,p_actor;
  return 'church_synced';
end;
$$;
revoke all on function presence_private.qr_sync_church(uuid,uuid,uuid,uuid,text,timestamptz,uuid) from public,anon,authenticated;

-- Staff review: approve or reject QR requests (bulk-safe; each item is its own subtransaction).
create or replace function public.presence_qr_review(p_tenant_slug text,p_actor uuid,p_items jsonb)
returns jsonb language plpgsql volatile security definer
set search_path=pg_catalog,public,presence_private as $$
declare
  v_tenant uuid; it jsonb; o presence_private.observations%rowtype; v_person uuid; v_central uuid;
  v_results jsonb:='[]'::jsonb; v_decision text; v_sync text; v_done text;
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  if not public.presence_staff_allowed(v_tenant,p_actor) then
    raise exception 'tenant_staff_required' using errcode='42501';
  end if;
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 200 then
    raise exception 'invalid_items' using errcode='22023';
  end if;
  for it in select * from jsonb_array_elements(p_items) loop
    begin
      v_decision:=it->>'decision'; v_person:=null; v_sync:=null;
      select * into o from presence_private.observations
       where tenant_id=v_tenant and id=nullif(it->>'observation_id','')::uuid and origin='qr' and claimant_id is not null
       for update;
      if o.id is null then raise exception 'request_not_found'; end if;
      if o.state<>'pending' then raise exception 'request_already_reviewed'; end if;
      if v_decision='reject' then
        update presence_private.observations set state='discarded',resolved_at=now(),resolved_by=p_actor where id=o.id;
        v_done:='rejected';
      elsif v_decision='approve' then
        v_person:=nullif(it->>'person_id','')::uuid;
        if v_person is not null and not exists(select 1 from presence_private.people where tenant_id=v_tenant and id=v_person and identity_status='verified') then
          raise exception 'person_not_verified';
        end if;
        if v_person is null and o.suggested_person_id is not null
           and exists(select 1 from presence_private.people where tenant_id=v_tenant and id=o.suggested_person_id and identity_status='verified') then
          v_person:=o.suggested_person_id;
        end if;
        select li.person_id into v_central from public.login_identities li where li.auth_user_id=o.claimant_id and li.status='active' limit 1;
        if v_person is null and v_central is not null then
          select id into v_person from presence_private.people
           where tenant_id=v_tenant and central_person_id=v_central and identity_status='verified';
          if v_person is null and exists(select 1 from presence_private.people where tenant_id=v_tenant and central_person_id=v_central and identity_status='withdrawn') then
            raise exception 'person_withdrawn';
          end if;
        end if;
        if v_person is null then
          -- The manager confirms identity by approving: roster matches, or an explicit "new person" approval.
          if o.roster_source is null and coalesce((it->>'confirm_new')::boolean,false) is not true then
            raise exception 'person_required';
          end if;
          insert into presence_private.people(tenant_id,display_name,member_ref,central_person_id,identity_status)
          values(v_tenant,left(coalesce(nullif(trim(it->>'display_name'),''),o.claimant_name,'QR 출석자'),120),o.roster_member_ref,v_central,'verified')
          on conflict do nothing returning id into v_person;
          if v_person is null then
            select id into v_person from presence_private.people where tenant_id=v_tenant and central_person_id=v_central and identity_status='verified';
          end if;
          if v_person is null then raise exception 'person_required'; end if;
        end if;
        insert into presence_private.attendances(tenant_id,session_id,person_id,channel,status,verification_method,recorded_by,observation_id)
        values(v_tenant,o.session_id,v_person,'onsite',coalesce(o.requested_status,'present'),'qr',p_actor,o.id)
        on conflict (tenant_id,session_id,person_id,channel) do update
          set status=excluded.status,verification_method='qr',observation_id=excluded.observation_id,recorded_at=now(),recorded_by=p_actor
          where attendances.status='retracted';
        v_done:=case when found then 'approved' else 'already_attended' end;
        update presence_private.observations set state='linked',person_id=v_person,resolved_at=now(),resolved_by=p_actor where id=o.id;
        if v_done='approved' then
          v_sync:=presence_private.qr_sync_church(v_tenant,o.session_id,v_person,o.claimant_id,coalesce(o.requested_status,'present'),o.observed_at,p_actor);
        end if;
      else
        raise exception 'invalid_decision';
      end if;
      insert into presence_private.audit_events(tenant_id,actor_id,action,subject_id,detail)
      values(v_tenant,p_actor,'qr_review',o.session_id,jsonb_build_object('observation_id',o.id,'result',v_done,'person_id',v_person,'sync',v_sync));
      v_results:=v_results||jsonb_build_array(jsonb_build_object('observation_id',o.id,'result',v_done,'person_id',v_person,'sync',v_sync));
    exception when others then
      v_results:=v_results||jsonb_build_array(jsonb_build_object('observation_id',it->>'observation_id','error',
        case when sqlerrm in ('request_not_found','request_already_reviewed','person_not_verified','person_required','person_withdrawn','invalid_decision')
             then sqlerrm else 'review_failed' end));
    end;
  end loop;
  return jsonb_build_object('results',v_results);
end;
$$;

-- Staff console: current QR, counts, recent approvals and the pending request list.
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
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'name',o.claimant_name,'label',o.provisional_label,
        'roster_source',o.roster_source,'channel',o.qr_channel,'requested_status',o.requested_status,'at',o.observed_at,
        'suggested_name',(select p.display_name from presence_private.people p where p.tenant_id=v_tenant and p.id=o.suggested_person_id))
        order by o.observed_at)
      from presence_private.observations o
      where o.tenant_id=v_tenant and o.session_id=s.id and o.origin='qr' and o.state='pending'),'[]'::jsonb),
    'recent',coalesce((select jsonb_agg(jsonb_build_object('name',x.display_name,'status',x.status,'at',x.recorded_at) order by x.recorded_at desc)
      from (select p.display_name,a.status,a.recorded_at from presence_private.attendances a
            join presence_private.people p on p.id=a.person_id and p.tenant_id=a.tenant_id
            where a.tenant_id=v_tenant and a.session_id=s.id and a.verification_method='qr' and a.status<>'retracted'
            order by a.recorded_at desc limit 12) x),'[]'::jsonb)
  );
end;
$$;

-- A member's own attendance and requests in one site (never anyone else's).
create or replace function public.presence_my_attendance(p_tenant_slug text,p_actor uuid)
returns jsonb language plpgsql stable security definer
set search_path=pg_catalog,public,presence_private as $$
declare v_tenant uuid; v_central uuid; v_people uuid[];
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then
    raise exception 'service_role_required' using errcode='42501';
  end if;
  if p_actor is null then raise exception 'identity_required' using errcode='42501'; end if;
  select id into v_tenant from public.tenants where slug=lower(trim(p_tenant_slug)) and status='active';
  select li.person_id into v_central from public.login_identities li where li.auth_user_id=p_actor and li.status='active' limit 1;
  select coalesce(array_agg(distinct x.id),'{}') into v_people from (
    select p.id from presence_private.people p where p.tenant_id=v_tenant and v_central is not null and p.central_person_id=v_central and p.identity_status='verified'
    union select o.person_id from presence_private.observations o where o.tenant_id=v_tenant and o.claimant_id=p_actor and o.state='linked'
  ) x where x.id is not null;
  return jsonb_build_object(
    'attendances',coalesce((select jsonb_agg(jsonb_build_object('title',s.title,'starts_at',s.starts_at,'status',a.status,'channel',a.channel,'method',a.verification_method) order by s.starts_at desc)
      from (select * from presence_private.attendances a where a.tenant_id=v_tenant and a.person_id=any(v_people) and a.status<>'retracted' order by a.recorded_at desc limit 200) a
      join presence_private.sessions s on s.tenant_id=a.tenant_id and s.id=a.session_id),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('title',s.title,'starts_at',s.starts_at,'state',o.state,'at',o.observed_at) order by o.observed_at desc)
      from (select * from presence_private.observations o where o.tenant_id=v_tenant and o.claimant_id=p_actor and o.origin='qr' order by o.observed_at desc limit 50) o
      join presence_private.sessions s on s.tenant_id=o.tenant_id and s.id=o.session_id),'[]'::jsonb)
  );
end;
$$;

revoke all on function public.presence_qr_check_in(text,uuid,uuid,text) from public,anon,authenticated;
revoke all on function public.presence_qr_admin(text,uuid,uuid,boolean) from public,anon,authenticated;
revoke all on function public.presence_qr_review(text,uuid,jsonb) from public,anon,authenticated;
revoke all on function public.presence_open_sessions(text,uuid) from public,anon,authenticated;
revoke all on function public.presence_my_attendance(text,uuid) from public,anon,authenticated;
grant execute on function public.presence_qr_check_in(text,uuid,uuid,text) to service_role;
grant execute on function public.presence_qr_admin(text,uuid,uuid,boolean) to service_role;
grant execute on function public.presence_qr_review(text,uuid,jsonb) to service_role;
grant execute on function public.presence_open_sessions(text,uuid) to service_role;
grant execute on function public.presence_my_attendance(text,uuid) to service_role;
