-- EKODI Mission Trips common module (issue #12047).
-- One shared structure for every domestic/overseas mission trip, independent data and permission per trip.
-- Reuses: public.activities (trip = activity, metadata.series_key='mission-trip'), activity_participations
-- (formal applications, capacity/waitlist, existing close guard), people/login identities (EKODI ID),
-- activity_is_workspace_operator (site admin / super admin), activity_record_participation_audit.
-- New: opinions/Q&A/prayer posts, poll votes, interest survey, application details, trip audit log.
-- Additive only: nothing that already exists is removed or rewritten.

create table if not exists public.mission_trip_posts (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities(id) on delete cascade,
  parent_id uuid references public.mission_trip_posts(id) on delete cascade,
  kind text not null check (kind in ('opinion','question','prayer','schedule','notice')),
  target_key text not null default '' check (target_key ~ '^[A-Za-z0-9:_-]{0,80}$'),
  person_id uuid references public.people(id) on delete set null,
  author_label text not null default '',
  body text not null check (char_length(body) between 1 and 2000),
  status text not null default 'proposed' check (status in ('proposed','reviewing','planned','applied','held')),
  official boolean not null default false,
  adopted boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists mission_trip_posts_activity_idx on public.mission_trip_posts(activity_id,created_at desc);
create index if not exists mission_trip_posts_person_idx on public.mission_trip_posts(person_id,created_at desc);
alter table public.mission_trip_posts enable row level security;
revoke all on table public.mission_trip_posts from anon, authenticated, service_role;

create table if not exists public.mission_trip_votes (
  activity_id uuid not null references public.activities(id) on delete cascade,
  poll_key text not null check (poll_key ~ '^[a-z0-9_-]{1,40}$'),
  option_key text not null check (option_key ~ '^[a-z0-9_-]{1,40}$'),
  person_id uuid not null references public.people(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (activity_id,poll_key,person_id,option_key)
);
alter table public.mission_trip_votes enable row level security;
revoke all on table public.mission_trip_votes from anon, authenticated, service_role;

create table if not exists public.mission_trip_interests (
  activity_id uuid not null references public.activities(id) on delete cascade,
  person_id uuid not null references public.people(id) on delete cascade,
  level text not null check (level in ('want','schedule_dependent','cost_dependent','considering','prayer_support')),
  note text not null default '' check (char_length(note)<=500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (activity_id,person_id)
);
alter table public.mission_trip_interests enable row level security;
revoke all on table public.mission_trip_interests from anon, authenticated, service_role;

-- Trip-scoped application fields collected with explicit consent. Passport data is never stored here.
create table if not exists public.mission_trip_application_details (
  participation_id uuid primary key references public.activity_participations(id) on delete cascade,
  applicant_name text not null check (char_length(applicant_name) between 2 and 40),
  phone text not null check (phone ~ '^[0-9+() -]{9,20}$'),
  email text not null default '' check (char_length(email)<=254),
  church text not null default '' check (char_length(church)<=80),
  application_type text not null default 'participant' check (application_type in ('participant','staff','family','partner')),
  room_preference text not null default 'any' check (room_preference in ('twin','single','family','any')),
  role_wish text not null default '' check (char_length(role_wish)<=80),
  consent_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.mission_trip_application_details enable row level security;
revoke all on table public.mission_trip_application_details from anon, authenticated, service_role;

create table if not exists public.mission_trip_audit (
  id bigint generated always as identity primary key,
  activity_id uuid not null references public.activities(id) on delete cascade,
  actor_user_id uuid,
  actor_person_id uuid,
  action text not null,
  summary text not null default '',
  before_value jsonb,
  after_value jsonb,
  created_at timestamptz not null default now()
);
create index if not exists mission_trip_audit_activity_idx on public.mission_trip_audit(activity_id,created_at desc);
alter table public.mission_trip_audit enable row level security;
revoke all on table public.mission_trip_audit from anon, authenticated, service_role;

-- ── helpers ────────────────────────────────────────────────────────────────
create or replace function public.mission_trip_find(p_slug text,p_workspace text default 'ekodimission')
returns public.activities language sql stable security definer
set search_path=public,pg_temp as $$
  select a.* from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
  where t.slug=coalesce(nullif(p_workspace,''),'ekodimission')
    and a.metadata->>'series_key'='mission-trip' and a.metadata->>'trip_slug'=p_slug
  limit 1;
$$;
revoke all on function public.mission_trip_find(text,text) from public,anon,authenticated;

create or replace function public.mission_trip_mask_name(p_name text)
returns text language sql immutable set search_path=public,pg_temp as $$
  select case when coalesce(btrim(p_name),'')='' then '회원'
    else left(btrim(p_name),1)||repeat('○',greatest(1,least(2,char_length(btrim(p_name))-1))) end;
$$;
revoke all on function public.mission_trip_mask_name(text) from public,anon,authenticated;

create or replace function public.mission_trip_log(p_activity uuid,p_action text,p_summary text,p_before jsonb,p_after jsonb)
returns void language sql security definer set search_path=public,pg_temp as $$
  insert into public.mission_trip_audit(activity_id,actor_user_id,actor_person_id,action,summary,before_value,after_value)
  values(p_activity,auth.uid(),private.current_person_id(),p_action,left(coalesce(p_summary,''),300),p_before,p_after);
$$;
revoke all on function public.mission_trip_log(uuid,text,text,jsonb,jsonb) from public,anon,authenticated;

create or replace function public.mission_trip_require_member()
returns uuid language plpgsql stable security definer set search_path=public,pg_temp as $$
declare v uuid;
begin
  if auth.uid() is null then raise exception 'MISSION_TRIP_AUTH_REQUIRED'; end if;
  v:=private.current_person_id();
  if v is null then raise exception 'MISSION_TRIP_AUTH_REQUIRED'; end if;
  return v;
end; $$;
revoke all on function public.mission_trip_require_member() from public,anon,authenticated;

create or replace function public.mission_trip_visible(a public.activities)
returns boolean language sql stable set search_path=public,pg_temp as $$
  select a.id is not null and a.visibility='public' and a.status in ('published','closed','archived');
$$;
revoke all on function public.mission_trip_visible(public.activities) from public,anon,authenticated;

-- ── public reads ───────────────────────────────────────────────────────────
create or replace function public.mission_trip_public_list(p_workspace text default 'ekodimission')
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('ok',true,'trips',coalesce(jsonb_agg(jsonb_build_object(
    'slug',a.metadata->>'trip_slug','title',a.metadata->'plan'->'basic'->'title','theme',a.metadata->'plan'->'basic'->'theme',
    'dateLabel',a.metadata->'plan'->'basic'->'dateLabel','startDate',a.metadata->'plan'->'basic'->>'startDate',
    'endDate',a.metadata->'plan'->'basic'->>'endDate','city',a.metadata->'plan'->'basic'->'city',
    'scope',a.metadata->'plan'->'basic'->>'scope','stage',a.metadata->'plan'->'basic'->>'stage',
    'stageLabel',a.metadata->'plan'->'basic'->'stageLabel','status',a.status) order by a.starts_at desc nulls last),'[]'::jsonb))
  from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
  where t.slug=coalesce(nullif(p_workspace,''),'ekodimission') and a.metadata->>'series_key'='mission-trip'
    and a.visibility='public' and a.status in ('published','closed','archived');
$$;
revoke all on function public.mission_trip_public_list(text) from public;
grant execute on function public.mission_trip_public_list(text) to anon,authenticated;

create or replace function public.mission_trip_public_snapshot(p_slug text,p_workspace text default 'ekodimission')
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype;
begin
  a:=public.mission_trip_find(p_slug,p_workspace);
  if not public.mission_trip_visible(a) then return jsonb_build_object('ok',false,'error','TRIP_NOT_FOUND'); end if;
  return jsonb_build_object('ok',true,'source','database','slug',p_slug,'revision',coalesce((a.metadata->>'revision')::int,1),
    'updatedAt',a.updated_at,'status',a.status,'registrationOpen',public.activity_registration_is_open(a),'capacity',a.capacity,
    'plan',coalesce(a.metadata->'plan','{}'::jsonb),
    'stats',jsonb_build_object(
      'interest',coalesce((select jsonb_object_agg(level,n) from (select level,count(*) n from public.mission_trip_interests where activity_id=a.id group by level) s),'{}'::jsonb),
      'applications',(select count(*) from public.activity_participations where activity_id=a.id and status in ('applied','confirmed','attended')),
      'confirmed',(select count(*) from public.activity_participations where activity_id=a.id and status in ('confirmed','attended')),
      'waitlist',(select count(*) from public.activity_participations where activity_id=a.id and status='waitlist'),
      'seats',(select coalesce(sum(party_size),0) from public.activity_participations where activity_id=a.id and status in ('applied','confirmed','attended')),
      'votes',coalesce((select jsonb_object_agg(poll_key,opts) from (select poll_key,jsonb_object_agg(option_key,n) opts from (select poll_key,option_key,count(*) n from public.mission_trip_votes where activity_id=a.id group by poll_key,option_key) v group by poll_key) p),'{}'::jsonb)),
    'posts',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'parentId',p.parent_id,'kind',p.kind,'target',p.target_key,'author',p.author_label,
      'body',p.body,'status',p.status,'official',p.official,'adopted',p.adopted,'createdAt',p.created_at) order by p.created_at)
      from (select * from public.mission_trip_posts where activity_id=a.id and not hidden order by created_at desc limit 300) p),'[]'::jsonb));
end; $$;
revoke all on function public.mission_trip_public_snapshot(text,text) from public;
grant execute on function public.mission_trip_public_snapshot(text,text) to anon,authenticated;

-- ── member actions (EKODI ID login required; server re-checks everything) ───
create or replace function public.mission_trip_my_state(p_slug text,p_workspace text default 'ekodimission')
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_person uuid; p public.activity_participations%rowtype; d public.mission_trip_application_details%rowtype;
begin
  v_person:=public.mission_trip_require_member();
  a:=public.mission_trip_find(p_slug,p_workspace);
  if a.id is null then raise exception 'TRIP_NOT_FOUND'; end if;
  if not public.mission_trip_visible(a) and not public.activity_is_workspace_operator(a.workspace_tenant_id) then raise exception 'TRIP_NOT_FOUND'; end if;
  select * into p from public.activity_participations where activity_id=a.id and person_id=v_person;
  if p.id is not null then select * into d from public.mission_trip_application_details where participation_id=p.id; end if;
  return jsonb_build_object('ok',true,'operator',public.activity_is_workspace_operator(a.workspace_tenant_id),
    'interest',(select to_jsonb(i)-'activity_id'-'person_id' from public.mission_trip_interests i where i.activity_id=a.id and i.person_id=v_person),
    'application',case when p.id is null then null else jsonb_build_object('status',p.status,'partySize',p.party_size,'role',p.participant_role,
      'diet',p.dietary_notes,'note',p.support_notes,'submittedAt',p.submitted_at,'name',d.applicant_name,'phone',d.phone,'email',d.email,
      'church',d.church,'type',d.application_type,'room',d.room_preference,'roleWish',d.role_wish) end,
    'votes',coalesce((select jsonb_object_agg(poll_key,opts) from (select poll_key,jsonb_agg(option_key order by option_key) opts from public.mission_trip_votes where activity_id=a.id and person_id=v_person group by poll_key) s),'{}'::jsonb));
end; $$;
revoke all on function public.mission_trip_my_state(text,text) from public,anon;
grant execute on function public.mission_trip_my_state(text,text) to authenticated;

create or replace function public.mission_trip_submit_post(p_slug text,p_kind text,p_target text,p_body text,p_parent uuid default null,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_person uuid; v_operator boolean; v_label text; v_body text:=btrim(coalesce(p_body,'')); r public.mission_trip_posts%rowtype;
begin
  v_person:=public.mission_trip_require_member();
  a:=public.mission_trip_find(p_slug,p_workspace);
  if not public.mission_trip_visible(a) then raise exception 'TRIP_NOT_FOUND'; end if;
  v_operator:=public.activity_is_workspace_operator(a.workspace_tenant_id);
  if p_kind not in ('opinion','question','prayer','schedule','notice') or (p_kind='notice' and not v_operator) then raise exception 'POST_KIND_INVALID'; end if;
  if char_length(v_body) not between 2 and 2000 then raise exception 'POST_BODY_INVALID'; end if;
  if coalesce(p_target,'') !~ '^[A-Za-z0-9:_-]{0,80}$' then raise exception 'POST_TARGET_INVALID'; end if;
  if p_parent is not null and not exists(select 1 from public.mission_trip_posts where id=p_parent and activity_id=a.id and not hidden) then raise exception 'POST_PARENT_INVALID'; end if;
  if not v_operator and (select count(*) from public.mission_trip_posts where person_id=v_person and created_at>now()-interval '1 day')>=30 then raise exception 'POST_RATE_LIMITED'; end if;
  v_label:=case when v_operator then '운영진' else public.mission_trip_mask_name((select display_name from public.people where id=v_person)) end;
  insert into public.mission_trip_posts(activity_id,parent_id,kind,target_key,person_id,author_label,body,official)
  values(a.id,p_parent,p_kind,coalesce(p_target,''),v_person,v_label,v_body,v_operator and (p_parent is not null or p_kind='notice'))
  returning * into r;
  return jsonb_build_object('ok',true,'post',jsonb_build_object('id',r.id,'parentId',r.parent_id,'kind',r.kind,'target',r.target_key,'author',r.author_label,'body',r.body,'status',r.status,'official',r.official,'adopted',r.adopted,'createdAt',r.created_at));
end; $$;
revoke all on function public.mission_trip_submit_post(text,text,text,text,uuid,text) from public,anon;
grant execute on function public.mission_trip_submit_post(text,text,text,text,uuid,text) to authenticated;

create or replace function public.mission_trip_vote(p_slug text,p_poll text,p_options text[],p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_person uuid; v_poll jsonb; v_allowed text[]; v_opt text;
begin
  v_person:=public.mission_trip_require_member();
  a:=public.mission_trip_find(p_slug,p_workspace);
  if not public.mission_trip_visible(a) or a.status<>'published' then raise exception 'TRIP_NOT_FOUND'; end if;
  select x into v_poll from jsonb_array_elements(coalesce(a.metadata->'plan'->'polls','[]'::jsonb)) x where x->>'key'=p_poll limit 1;
  if v_poll is null then raise exception 'POLL_NOT_FOUND'; end if;
  select coalesce(array_agg(o->>'key'),'{}') into v_allowed from jsonb_array_elements(coalesce(v_poll->'options','[]'::jsonb)) o;
  if coalesce(cardinality(p_options),0)>coalesce(cardinality(v_allowed),0) then raise exception 'POLL_OPTION_INVALID'; end if;
  if coalesce(cardinality(p_options),0)>1 and coalesce((v_poll->>'multi')::boolean,false)=false then raise exception 'POLL_SINGLE_CHOICE'; end if;
  foreach v_opt in array coalesce(p_options,'{}') loop
    if not v_opt = any(v_allowed) then raise exception 'POLL_OPTION_INVALID'; end if;
  end loop;
  delete from public.mission_trip_votes where activity_id=a.id and poll_key=p_poll and person_id=v_person;
  insert into public.mission_trip_votes(activity_id,poll_key,option_key,person_id)
  select distinct a.id,p_poll,o,v_person from unnest(coalesce(p_options,'{}')) o;
  return jsonb_build_object('ok',true,'poll',p_poll,'options',to_jsonb(coalesce(p_options,'{}')));
end; $$;
revoke all on function public.mission_trip_vote(text,text,text[],text) from public,anon;
grant execute on function public.mission_trip_vote(text,text,text[],text) to authenticated;

create or replace function public.mission_trip_set_interest(p_slug text,p_level text,p_note text default '',p_clear boolean default false,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_person uuid;
begin
  v_person:=public.mission_trip_require_member();
  a:=public.mission_trip_find(p_slug,p_workspace);
  if not public.mission_trip_visible(a) or a.status<>'published' then raise exception 'TRIP_NOT_FOUND'; end if;
  if coalesce(p_clear,false) then
    delete from public.mission_trip_interests where activity_id=a.id and person_id=v_person;
    return jsonb_build_object('ok',true,'interest',null);
  end if;
  if p_level not in ('want','schedule_dependent','cost_dependent','considering','prayer_support') then raise exception 'INTEREST_LEVEL_INVALID'; end if;
  insert into public.mission_trip_interests(activity_id,person_id,level,note) values(a.id,v_person,p_level,left(coalesce(p_note,''),500))
  on conflict(activity_id,person_id) do update set level=excluded.level,note=excluded.note,updated_at=now();
  return jsonb_build_object('ok',true,'interest',jsonb_build_object('level',p_level,'note',left(coalesce(p_note,''),500)));
end; $$;
revoke all on function public.mission_trip_set_interest(text,text,text,boolean,text) from public,anon;
grant execute on function public.mission_trip_set_interest(text,text,text,boolean,text) to authenticated;

-- Formal application: one per EKODI person per trip (unique), capacity → waitlist, consent required.
create or replace function public.mission_trip_apply(p_slug text,p_form jsonb,p_cancel boolean default false,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_person uuid; before_row public.activity_participations%rowtype; after_row public.activity_participations%rowtype;
  v_size int; v_used bigint; v_state text; v_name text; v_phone text; v_email text;
begin
  v_person:=public.mission_trip_require_member();
  select x.* into a from public.activities x join public.tenants t on t.id=x.workspace_tenant_id
  where t.slug=coalesce(nullif(p_workspace,''),'ekodimission') and x.metadata->>'series_key'='mission-trip' and x.metadata->>'trip_slug'=p_slug for update of x;
  if a.id is null then raise exception 'TRIP_NOT_FOUND'; end if;
  select * into before_row from public.activity_participations where activity_id=a.id and person_id=v_person;
  if coalesce(p_cancel,false) then
    if before_row.id is null then return jsonb_build_object('ok',true,'application',null); end if;
    if before_row.status in ('attended') then raise exception 'APPLICATION_CLOSED'; end if;
    update public.activity_participations set status='cancelled',cancelled_at=now(),updated_at=now() where id=before_row.id returning * into after_row;
    perform public.activity_record_participation_audit(a.id,after_row.id,'mission_trip_cancel',to_jsonb(before_row),to_jsonb(after_row),'website');
    return jsonb_build_object('ok',true,'application',jsonb_build_object('status',after_row.status));
  end if;
  if not public.activity_registration_is_open(a) then raise exception 'APPLICATION_CLOSED'; end if;
  if coalesce((p_form->>'consent')::boolean,false)=false then raise exception 'PRIVACY_CONSENT_REQUIRED'; end if;
  v_name:=btrim(coalesce(p_form->>'name',''));v_phone:=btrim(coalesce(p_form->>'phone',''));v_email:=btrim(coalesce(p_form->>'email',''));
  if char_length(v_name) not between 2 and 40 then raise exception 'NAME_REQUIRED'; end if;
  if v_phone !~ '^[0-9+() -]{9,20}$' then raise exception 'PHONE_INVALID'; end if;
  if v_email<>'' and v_email !~ '^[^[:space:]@]{1,64}@[^[:space:]@]{1,190}\.[^[:space:]@]{2,}$' then raise exception 'EMAIL_INVALID'; end if;
  if coalesce(p_form->>'type','participant') not in ('participant','staff','family','partner') then raise exception 'TYPE_INVALID'; end if;
  if coalesce(p_form->>'room','any') not in ('twin','single','family','any') then raise exception 'ROOM_INVALID'; end if;
  v_size:=1+coalesce((p_form->>'companions')::int,0);
  if v_size not between 1 and 6 then raise exception 'COMPANIONS_INVALID'; end if;
  if before_row.status='attended' then raise exception 'APPLICATION_CLOSED'; end if;
  select coalesce(sum(party_size),0) into v_used from public.activity_participations where activity_id=a.id and person_id<>v_person and status in ('applied','confirmed','attended');
  v_state:=case when before_row.status='confirmed' then 'confirmed' else 'applied' end;
  if a.capacity is not null and v_used+v_size>a.capacity and v_state<>'confirmed' then v_state:='waitlist'; end if;
  insert into public.activity_participations(activity_id,person_id,source_channel,source_ref,status,participant_role,party_size,dietary_notes,support_notes,privacy_consent)
  values(a.id,v_person,'website','mission_trip_member',v_state,left(coalesce(p_form->>'role','participant'),40),v_size,left(coalesce(p_form->>'diet',''),300),left(coalesce(p_form->>'note',''),500),true)
  on conflict(activity_id,person_id) do update set status=excluded.status,participant_role=excluded.participant_role,party_size=excluded.party_size,
    dietary_notes=excluded.dietary_notes,support_notes=excluded.support_notes,privacy_consent=true,cancelled_at=null,updated_at=now()
  returning * into after_row;
  insert into public.mission_trip_application_details(participation_id,applicant_name,phone,email,church,application_type,room_preference,role_wish)
  values(after_row.id,v_name,v_phone,left(v_email,254),left(coalesce(p_form->>'church',''),80),coalesce(p_form->>'type','participant'),coalesce(p_form->>'room','any'),left(coalesce(p_form->>'roleWish',''),80))
  on conflict(participation_id) do update set applicant_name=excluded.applicant_name,phone=excluded.phone,email=excluded.email,church=excluded.church,
    application_type=excluded.application_type,room_preference=excluded.room_preference,role_wish=excluded.role_wish,consent_at=now(),updated_at=now();
  perform public.activity_record_participation_audit(a.id,after_row.id,'mission_trip_apply',case when before_row.id is null then null else to_jsonb(before_row) end,to_jsonb(after_row),'website');
  return jsonb_build_object('ok',true,'application',jsonb_build_object('status',after_row.status,'partySize',after_row.party_size));
end; $$;
revoke all on function public.mission_trip_apply(text,jsonb,boolean,text) from public,anon;
grant execute on function public.mission_trip_apply(text,jsonb,boolean,text) to authenticated;

-- ── operator (site admin / super admin) ────────────────────────────────────
create or replace function public.mission_trip_require_operator(p_slug text,p_workspace text)
returns public.activities language plpgsql stable security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype;
begin
  if auth.uid() is null then raise exception 'MISSION_TRIP_AUTH_REQUIRED'; end if;
  a:=public.mission_trip_find(p_slug,p_workspace);
  if a.id is null then raise exception 'TRIP_NOT_FOUND'; end if;
  if not public.activity_is_workspace_operator(a.workspace_tenant_id) then raise exception 'MISSION_TRIP_FORBIDDEN'; end if;
  return a;
end; $$;
revoke all on function public.mission_trip_require_operator(text,text) from public,anon,authenticated;

create or replace function public.mission_trip_admin_state(p_slug text,p_workspace text default 'ekodimission')
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype;
begin
  a:=public.mission_trip_require_operator(p_slug,p_workspace);
  return jsonb_build_object('ok',true,'revision',coalesce((a.metadata->>'revision')::int,1),'status',a.status,'visibility',a.visibility,
    'registrationOpen',a.registration_open,'capacity',a.capacity,'plan',coalesce(a.metadata->'plan','{}'::jsonb),'private',coalesce(a.metadata->'private','{}'::jsonb),
    'applications',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'status',p.status,'partySize',p.party_size,'role',p.participant_role,'diet',p.dietary_notes,
      'note',p.support_notes,'submittedAt',p.submitted_at,'name',d.applicant_name,'phone',d.phone,'email',d.email,'church',d.church,'type',d.application_type,
      'room',d.room_preference,'roleWish',d.role_wish) order by p.submitted_at)
      from public.activity_participations p left join public.mission_trip_application_details d on d.participation_id=p.id where p.activity_id=a.id),'[]'::jsonb),
    'interests',coalesce((select jsonb_agg(jsonb_build_object('level',i.level,'note',i.note,'name',coalesce(pe.display_name,''),'updatedAt',i.updated_at) order by i.updated_at desc)
      from public.mission_trip_interests i left join public.people pe on pe.id=i.person_id where i.activity_id=a.id),'[]'::jsonb),
    'posts',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'parentId',p.parent_id,'kind',p.kind,'target',p.target_key,'author',p.author_label,'body',p.body,
      'status',p.status,'official',p.official,'adopted',p.adopted,'hidden',p.hidden,'createdAt',p.created_at) order by p.created_at desc)
      from public.mission_trip_posts p where p.activity_id=a.id),'[]'::jsonb),
    'audit',coalesce((select jsonb_agg(jsonb_build_object('at',x.created_at,'action',x.action,'summary',x.summary) order by x.created_at desc)
      from (select * from public.mission_trip_audit where activity_id=a.id order by created_at desc limit 80) x),'[]'::jsonb));
end; $$;
revoke all on function public.mission_trip_admin_state(text,text) from public,anon;
grant execute on function public.mission_trip_admin_state(text,text) to authenticated;

create or replace function public.mission_trip_admin_update_plan(p_slug text,p_plan jsonb,p_expected_revision int,p_summary text default '',p_private jsonb default null,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; v_rev int; v_meta jsonb;
begin
  a:=public.mission_trip_require_operator(p_slug,p_workspace);
  if jsonb_typeof(p_plan)<>'object' or octet_length(p_plan::text)>400000 then raise exception 'PLAN_INVALID'; end if;
  if p_private is not null and (jsonb_typeof(p_private)<>'object' or octet_length(p_private::text)>200000) then raise exception 'PLAN_INVALID'; end if;
  select x.* into a from public.activities x where x.id=a.id for update;
  v_rev:=coalesce((a.metadata->>'revision')::int,1);
  if p_expected_revision is distinct from v_rev then raise exception 'PLAN_REVISION_CONFLICT'; end if;
  v_meta:=a.metadata||jsonb_build_object('plan',p_plan,'revision',v_rev+1)||case when p_private is null then '{}'::jsonb else jsonb_build_object('private',p_private) end;
  update public.activities set metadata=v_meta,
    title=coalesce(nullif(p_plan->'basic'->'title'->>'ko',''),title),
    capacity=coalesce(nullif(p_plan->'basic'->>'capacity','')::int,capacity),updated_at=now()
  where id=a.id;
  perform public.mission_trip_log(a.id,'plan_update',coalesce(nullif(p_summary,''),'계획 수정'),jsonb_build_object('revision',v_rev),jsonb_build_object('revision',v_rev+1));
  return jsonb_build_object('ok',true,'revision',v_rev+1);
end; $$;
revoke all on function public.mission_trip_admin_update_plan(text,jsonb,int,text,jsonb,text) from public,anon;
grant execute on function public.mission_trip_admin_update_plan(text,jsonb,int,text,jsonb,text) to authenticated;

create or replace function public.mission_trip_admin_moderate_post(p_slug text,p_post uuid,p_status text default null,p_hidden boolean default null,p_adopted boolean default null,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; b public.mission_trip_posts%rowtype; r public.mission_trip_posts%rowtype;
begin
  a:=public.mission_trip_require_operator(p_slug,p_workspace);
  select * into b from public.mission_trip_posts where id=p_post and activity_id=a.id for update;
  if b.id is null then raise exception 'POST_NOT_FOUND'; end if;
  if p_status is not null and p_status not in ('proposed','reviewing','planned','applied','held') then raise exception 'POST_STATUS_INVALID'; end if;
  update public.mission_trip_posts set status=coalesce(p_status,status),hidden=coalesce(p_hidden,hidden),adopted=coalesce(p_adopted,adopted),updated_at=now()
  where id=b.id returning * into r;
  perform public.mission_trip_log(a.id,'post_moderate','의견 상태 변경',jsonb_build_object('status',b.status,'hidden',b.hidden,'adopted',b.adopted),jsonb_build_object('id',r.id,'status',r.status,'hidden',r.hidden,'adopted',r.adopted));
  return jsonb_build_object('ok',true,'post',jsonb_build_object('id',r.id,'status',r.status,'hidden',r.hidden,'adopted',r.adopted));
end; $$;
revoke all on function public.mission_trip_admin_moderate_post(text,uuid,text,boolean,boolean,text) from public,anon;
grant execute on function public.mission_trip_admin_moderate_post(text,uuid,text,boolean,boolean,text) to authenticated;

create or replace function public.mission_trip_admin_set_application(p_slug text,p_participation uuid,p_status text,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype; b public.activity_participations%rowtype; r public.activity_participations%rowtype;
begin
  a:=public.mission_trip_require_operator(p_slug,p_workspace);
  if p_status not in ('applied','waitlist','confirmed','attended','no_show','cancelled') then raise exception 'APPLICATION_STATUS_INVALID'; end if;
  select * into b from public.activity_participations where id=p_participation and activity_id=a.id for update;
  if b.id is null then raise exception 'APPLICATION_NOT_FOUND'; end if;
  -- source_channel 'admin' is the existing operator path through the close guard.
  update public.activity_participations set status=p_status,source_channel='admin',cancelled_at=case when p_status='cancelled' then now() else null end,updated_at=now()
  where id=b.id returning * into r;
  perform public.activity_record_participation_audit(a.id,r.id,'mission_trip_admin_status',to_jsonb(b),to_jsonb(r),'admin');
  perform public.mission_trip_log(a.id,'application_status','신청 상태 변경',jsonb_build_object('status',b.status),jsonb_build_object('id',r.id,'status',r.status));
  return jsonb_build_object('ok',true,'id',r.id,'status',r.status);
end; $$;
revoke all on function public.mission_trip_admin_set_application(text,uuid,text,text) from public,anon;
grant execute on function public.mission_trip_admin_set_application(text,uuid,text,text) to authenticated;

create or replace function public.mission_trip_admin_set_publication(p_slug text,p_visibility text,p_status text,p_registration_open boolean,p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.activities%rowtype;
begin
  a:=public.mission_trip_require_operator(p_slug,p_workspace);
  if p_visibility not in ('private','workspace','public') or p_status not in ('draft','review','published','closed','archived') then raise exception 'PUBLICATION_INVALID'; end if;
  update public.activities set visibility=p_visibility,status=p_status,registration_open=coalesce(p_registration_open,false),updated_at=now() where id=a.id;
  perform public.mission_trip_log(a.id,'publication','공개 설정 변경',jsonb_build_object('visibility',a.visibility,'status',a.status,'registrationOpen',a.registration_open),
    jsonb_build_object('visibility',p_visibility,'status',p_status,'registrationOpen',coalesce(p_registration_open,false)));
  return jsonb_build_object('ok',true);
end; $$;
revoke all on function public.mission_trip_admin_set_publication(text,text,text,boolean,text) from public,anon;
grant execute on function public.mission_trip_admin_set_publication(text,text,text,boolean,text) to authenticated;

-- New trip without code: clone an existing plan (people, posts, votes and records are never copied).
create or replace function public.mission_trip_admin_create(p_slug text,p_title text,p_clone_from text default null,p_start date default null,p_end date default null,
  p_capacity int default 10,p_country text default '',p_city text default '',p_scope text default 'international',p_workspace text default 'ekodimission')
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare v_tenant uuid; src public.activities%rowtype; v_plan jsonb; v_id uuid;
begin
  if auth.uid() is null then raise exception 'MISSION_TRIP_AUTH_REQUIRED'; end if;
  select id into v_tenant from public.tenants where slug=coalesce(nullif(p_workspace,''),'ekodimission');
  if v_tenant is null then raise exception 'WORKSPACE_NOT_FOUND'; end if;
  if not public.activity_is_workspace_operator(v_tenant) then raise exception 'MISSION_TRIP_FORBIDDEN'; end if;
  if coalesce(p_slug,'') !~ '^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$' then raise exception 'TRIP_SLUG_INVALID'; end if;
  if char_length(btrim(coalesce(p_title,''))) not between 2 and 120 then raise exception 'TRIP_TITLE_INVALID'; end if;
  if p_scope not in ('international','domestic') or coalesce(p_capacity,0) not between 1 and 500 then raise exception 'TRIP_FIELDS_INVALID'; end if;
  if p_start is not null and p_end is not null and p_end<p_start then raise exception 'TRIP_DATES_INVALID'; end if;
  if (public.mission_trip_find(p_slug,p_workspace)).id is not null then raise exception 'TRIP_SLUG_TAKEN'; end if;
  if nullif(p_clone_from,'') is not null then
    src:=public.mission_trip_find(p_clone_from,p_workspace);
    if src.id is null then raise exception 'TRIP_NOT_FOUND'; end if;
    v_plan:=coalesce(src.metadata->'plan','{}'::jsonb);
  else
    v_plan:=jsonb_build_object('schema','ekodi-mission-trip/v1','schedule',jsonb_build_object('days','[]'::jsonb),'partners',jsonb_build_object('items','[]'::jsonb),
      'budget',jsonb_build_object('currency','KRW','people',p_capacity,'subsidyPerPerson',0,'items','[]'::jsonb),'polls','[]'::jsonb,'prep',jsonb_build_object('tasks','[]'::jsonb));
  end if;
  v_plan:=jsonb_set(v_plan,'{basic}',coalesce(v_plan->'basic','{}'::jsonb)||jsonb_build_object('slug',p_slug,'title',jsonb_build_object('ko',btrim(p_title)),
    'startDate',p_start,'endDate',p_end,'capacity',p_capacity,'country',p_country,'city',jsonb_build_object('ko',p_city),'scope',p_scope,'stage','proposal',
    'stageLabel',jsonb_build_object('ko','기획안 · 의견수렴 중','en','Draft plan · gathering feedback','ja','企画案・意見募集中')));
  v_plan:=v_plan||jsonb_build_object('records',jsonb_build_object('journal','[]'::jsonb,'reports','[]'::jsonb),
    'proposal',coalesce(v_plan->'proposal','{}'::jsonb)||jsonb_build_object('history',jsonb_build_array(jsonb_build_object('date',current_date,'note',jsonb_build_object('ko','새 선교여행 생성'||case when nullif(p_clone_from,'') is null then '' else ' ('||p_clone_from||' 복제)' end)))));
  insert into public.activities(workspace_tenant_id,activity_key,activity_type,title,summary,starts_at,ends_at,venue,capacity,status,visibility,registration_open,metadata,created_by)
  values(v_tenant,'mission-trip-'||p_slug,'mission_trip',btrim(p_title),'',p_start,(p_end+1)::timestamptz,p_city,p_capacity,'draft','private',false,
    jsonb_build_object('series_key','mission-trip','trip_slug',p_slug,'revision',1,'plan',v_plan),auth.uid())
  returning id into v_id;
  perform public.mission_trip_log(v_id,'trip_create','선교여행 생성',null,jsonb_build_object('slug',p_slug,'cloneFrom',p_clone_from));
  return jsonb_build_object('ok',true,'slug',p_slug,'status','draft','visibility','private');
end; $$;
revoke all on function public.mission_trip_admin_create(text,text,text,date,date,int,text,text,text,text) from public,anon;
grant execute on function public.mission_trip_admin_create(text,text,text,date,date,int,text,text,text,text) to authenticated;

-- ── seed: 2027 Fukuoka (published as a draft plan; interest/application open for feedback) ──
do $$
declare v_tenant uuid;
begin
  select id into v_tenant from public.tenants where slug='ekodimission';
  if v_tenant is null then raise notice 'ekodimission tenant absent; seed skipped'; return; end if;
  insert into public.activities(workspace_tenant_id,activity_key,activity_type,title,summary,starts_at,ends_at,venue,capacity,status,visibility,registration_open,metadata)
  values(v_tenant,'mission-trip-2027-fukuoka','mission_trip','2027 에코디 후쿠오카 선교여행','경계를 넘어, 복음으로 함께 살아가기',
    '2027-01-17 13:00:00+09','2027-01-20 23:30:00+09','일본 후쿠오카',7,'published','public',true,
    jsonb_build_object('series_key','mission-trip','trip_slug','2027-fukuoka','revision',1,'plan',$seed${"schema":"ekodi-mission-trip/v1","basic":{"slug":"2027-fukuoka","title":{"ko":"2027 에코디 후쿠오카 선교여행","en":"EKODI Fukuoka Mission Trip 2027","ja":"2027 エコディ福岡宣教旅行"},"organizer":{"ko":"에코디선교회 주관","en":"Hosted by EKODI Mission","ja":"エコディ宣教会 主管"},"theme":{"ko":"경계를 넘어, 복음으로 함께 살아가기","en":"Across boundaries, living together by the gospel","ja":"境界を越えて、福音によって共に生きる"},"verse":{"ref":{"ko":"사도행전 1:8","en":"Acts 1:8","ja":"使徒の働き 1:8"},"text":{"ko":"오직 성령이 너희에게 임하시면 너희가 권능을 받고 예루살렘과 온 유대와 사마리아와 땅 끝까지 이르러 내 증인이 되리라 하시니라 (개역한글)","en":"But you will receive power when the Holy Spirit has come upon you, and you will be my witnesses in Jerusalem and in all Judea and Samaria, and to the end of the earth. (paraphrase)","ja":"聖霊があなたがたの上に臨むとき、あなたがたは力を受けます。そして、エルサレム、ユダヤとサマリアの全土、さらに地の果てまで、わたしの証人となります。（要旨）"}},"country":"JP","city":{"ko":"후쿠오카","en":"Fukuoka","ja":"福岡"},"scope":"international","startDate":"2027-01-17","endDate":"2027-01-20","nights":3,"days":4,"dateLabel":{"ko":"2027년 1월 17일(주일)~20일(수) · 3박 4일","en":"Sun 17 – Wed 20 January 2027 · 4 days, 3 nights","ja":"2027年1月17日(日)〜20日(水)・3泊4日"},"capacity":7,"departure":{"ko":"전남 무안군 청계면","en":"Cheonggye-myeon, Muan-gun, Jeonnam","ja":"全羅南道 務安郡 清渓面"},"stage":"proposal","stageLabel":{"ko":"기획안 · 의견수렴 중","en":"Draft plan · gathering feedback","ja":"企画案・意見募集中"},"proposalNotice":{"ko":"아래 일정·비용·기관은 모두 제안값입니다. 관리자 승인과 실제 예약·협의 전까지 확정이 아닙니다.","en":"All dates, costs and partners below are proposals. Nothing is final until approved and actually booked or agreed.","ja":"以下の日程・費用・訪問先はすべて提案です。承認と予約・協議が完了するまで確定ではありません。"},"contact":{"ko":"에코디선교회 선교여행 담당(토요모임 운영진)","en":"EKODI Mission trip coordinator (Saturday gathering team)","ja":"エコディ宣教会 宣教旅行担当"},"hero":{"credit":"","license":"","src":"","note":{"ko":"사용권이 확인된 실사 사진만 등록합니다. 현재는 확인된 사진이 없어 사진 없이 표시합니다.","en":"Only photos with verified rights are shown. None are verified yet.","ja":"使用権を確認した写真のみ掲載します。現在は未掲載です。"}}},"proposal":{"background":{"ko":"에코디선교회는 무안 청계면에서 이주민·유학생과 한 식탁을 나누는 선교를 이어 왔습니다. 가까운 이웃 일본, 특히 한국과 가장 가까운 대도시 후쿠오카에서 재일한인 교회와 일본 교회, 외국인 유학생 공동체를 직접 만나 배우고 동역의 길을 찾고자 합니다.","en":"EKODI Mission has shared tables with migrants and international students in Cheonggye. We now want to meet Korean-Japanese churches, Japanese churches and international-student communities in Fukuoka, the closest Japanese city to Korea, to learn and find partnership.","ja":"エコディ宣教会は清渓面で移住者・留学生と食卓を分かち合ってきました。韓国に最も近い大都市・福岡で在日韓国人教会、日本の教会、留学生共同体に出会い、学び、協働の道を探ります。"},"purpose":[{"ko":"일본 교회와 재일한인 교회의 현장을 듣고 배우기","en":"Listen to and learn from Japanese and Korean-Japanese churches","ja":"Listen to and learn from Japanese and Korean-Japanese churches"},{"ko":"한일 성도의 교제와 지속 가능한 동역 관계 시작","en":"Begin fellowship and lasting partnership between Korean and Japanese believers","ja":"Begin fellowship and lasting partnership between Korean and Japanese believers"},{"ko":"디아스포라·유학생 사역의 실제 모델 탐색","en":"Explore real models of diaspora and student ministry","ja":"Explore real models of diaspora and student ministry"},{"ko":"지역 돌봄·사회적경제를 통한 희년 선교의 가능성 확인","en":"Look at Jubilee mission through local care and social economy","ja":"Look at Jubilee mission through local care and social economy"}],"values":[{"key":"ecclesia","title":{"ko":"에클레시아","en":"Ecclesia","ja":"エクレシア"},"body":{"ko":"일본 현지 교회 및 목회자와의 교류","en":"Fellowship with local churches and pastors","ja":"現地教会・牧会者との交流"}},{"key":"koinonia","title":{"ko":"코이노니아","en":"Koinonia","ja":"コイノニア"},"body":{"ko":"한일 성도의 교제와 공동체 형성","en":"Fellowship and community between Korean and Japanese believers","ja":"日韓の聖徒の交わりと共同体形成"}},{"key":"diaspora","title":{"ko":"디아스포라","en":"Diaspora","ja":"ディアスポラ"},"body":{"ko":"재일한인·이주민·외국인 유학생 사역","en":"Ministry with Korean residents, migrants and international students","ja":"在日韓国人・移住者・留学生への働き"}},{"key":"jubilee","title":{"ko":"희년","en":"Jubilee","ja":"ヨベル"},"body":{"ko":"지역사회 돌봄·사회적경제·회복과 상생","en":"Local care, social economy, restoration and mutual flourishing","ja":"地域のケア・社会的経済・回復と共生"}}],"audience":{"ko":"에코디선교회·에코디교회 성도와 동역자, 선교에 관심 있는 청년·유학생(7명, 남자 3명·여자 4명 기준)","en":"Members and partners of EKODI Mission and Church, interested young adults and students (7 people, planned for 3 men and 4 women)","ja":"エコディ宣教会・教会の信徒と同労者、関心のある青年・留学生（7名、男性3名・女性4名で計画）"},"effects":[{"ko":"일본 선교 현장에 대한 이해와 기도 제목 확보","en":"Understanding of mission in Japan and concrete prayer needs","ja":"Understanding of mission in Japan and concrete prayer needs"},{"ko":"현지 교회·기관과의 첫 협력 관계","en":"First partnerships with local churches and organizations","ja":"First partnerships with local churches and organizations"},{"ko":"청계면 이주민·유학생 사역에 적용할 실천 과제","en":"Practical ideas for ministry with migrants and students at home","ja":"Practical ideas for ministry with migrants and students at home"}],"vision":{"ko":"1차 방문(2027) → 상호 방문·온라인 교류(2027~2028) → 유학생·청년 교환 프로그램과 공동 사역(2028 이후)을 단계적으로 검토합니다.","en":"Visit (2027) → mutual visits and online exchange (2027–28) → student/youth exchange and joint ministry (2028+), step by step.","ja":"初回訪問(2027)→相互訪問・オンライン交流(2027〜28)→留学生・青年交流と共同の働き(2028〜)を段階的に検討します。"},"history":[{"date":"2026-12-13","note":{"ko":"초기 제안서 공개(기획안·의견수렴 단계)","en":"Initial proposal published (draft, feedback stage)","ja":"初期提案書を公開（企画案・意見募集）"}},{"date":"2026-12-28","note":{"ko":"부산 출발 배편과 온천체험을 넣어 일정을 간단히 정리","en":"Simplified plan with the Busan ferry and a hot spring","ja":"釜山発フェリーと温泉体験を加えて日程を整理"}},{"date":"2026-12-30","note":{"ko":"1월 17일(주일) 저녁 출발·20일(수) 저녁 도착으로 변경, 에코디선교회 주관, 지원금을 1인당 비용의 30%로 조정","en":"Dates moved to 17–20 January; hosted by EKODI Mission; subsidy set to 30% of the cost per person","ja":"1月17日(日)夜出発・20日(水)夕方到着に変更、エコディ宣教会主管、補助を1人費用の30%に調整"}},{"date":"2026-12-30","note":{"ko":"1월 3일(주일) 저녁 출발·6일(수) 저녁 도착으로 변경, 추천 명소를 중심에 두고 해변과 섬을 추가","en":"Dates moved to 3–6 January; built around the recommended places, with beaches and islands added","ja":"1月3日(日)夜出発・6日(水)夕方到着に変更、おすすめの場所を中心に海辺と島を追加"}},{"date":"2026-12-30","note":{"ko":"현지 이동을 전철과 지하철 1일 승차권 중심으로 바꾸고 교통비·입장료를 낮춤","en":"Local travel by train and subway day pass; transport and admission costs lowered","ja":"現地移動を電車と地下鉄1日乗車券中心に変更し、交通費と入場料を削減"}},{"date":"2026-12-30","note":{"ko":"특가 승선권 기준으로 배편 비용을 낮추고 선교회 지원을 1인 비용의 10%로 조정","en":"Ferry cost lowered to the special fare; mission subsidy set to 10%","ja":"フェリー費用を特価基準に下げ、宣教会の補助を1人費用の10%に調整"}},{"date":"2026-12-30","note":{"ko":"1월 17일(주일) 저녁 출발·20일(수) 저녁 도착으로 다시 변경","en":"Dates moved back to 17–20 January","ja":"1月17日(日)夜出発・20日(水)夕方到着に再変更"}},{"date":"2027-01-01","note":{"ko":"일정은 그대로 두고 숙소·식비·국내 이동비를 줄여 1인 참가비를 45만 7천원으로 조정","en":"Same dates; lodging, meals and domestic travel trimmed, fee now KRW 457,000","ja":"日程はそのまま、宿泊・食費・国内移動費を減らし参加費を45万7千ウォンに調整"}},{"date":"2027-01-01","note":{"ko":"인원을 7명(남자 3명·여자 4명) 기준으로 바꾸고 참가비를 46만 9천원으로 조정","en":"Planned for 7 people (3 men, 4 women); fee now KRW 469,000","ja":"7名(男性3名・女性4名)の計画に変更し、参加費を46万9千ウォンに調整"}}]},"schedule":{"note":{"ko":"모두 제안입니다. 의견을 받아 고칩니다. 유효한 여권이 있는지 먼저 확인하고, 배와 숙소를 서둘러 확보해야 합니다. 배 시각은 선사 공식 시간표(2026-12-30 확인), 육로 이동시간은 추정값입니다.","en":"Everything here is a proposal and will change with your feedback. Check first that your passport is valid; the ship and rooms should be secured soon. Ship times follow the operator timetable (checked 30 Dec 2026); road times are estimates.","ja":"すべて提案です。ご意見をいただいて直します。まず旅券の有効期限を確認し、船と宿を早めに確保します。船の時刻は運航会社の時刻表(2026-12-30確認)、陸路の時間は推定です。"},"route":[{"ko":"청계면","en":"Cheonggye","ja":"清渓面"},{"ko":"부산항","en":"Busan Port","ja":"釜山港"},{"ko":"배에서 1박","en":"Night on board","ja":"船中泊"},{"ko":"후쿠오카 2박","en":"2 nights in Fukuoka","ja":"福岡2泊"},{"ko":"부산항","en":"Busan Port","ja":"釜山港"},{"ko":"청계면","en":"Cheonggye","ja":"清渓面"}],"spots":[{"key":"ainoshima","kind":"main","day":3,"title":{"ko":"아이노시마(고양이섬)","en":"Ainoshima, the cat island","ja":"相島(猫の島)"},"note":{"ko":"신구항에서 배로 17분, 편도 480엔","en":"17 min by boat from Shingu Port, ¥480 one way","ja":"新宮港から船で17分、片道480円"},"url":"https://www.crossroadfukuoka.jp/spot/11453"},{"key":"fukuoka-tower","kind":"main","day":2,"title":{"ko":"후쿠오카 타워","en":"Fukuoka Tower","ja":"福岡タワー"},"note":{"ko":"해 질 녘 바다와 야경, 1일 승차권 할인 900엔","en":"Sunset sea and city lights, ¥900 with the subway day pass","ja":"夕暮れの海と夜景、1日乗車券割引で900円"},"url":"https://www.fukuokatower.co.jp/charge/"},{"key":"canal-city","kind":"main","day":2,"title":{"ko":"캐널시티 하카타 분수쇼","en":"Canal City Hakata fountain show","ja":"キャナルシティ博多 噴水ショー"},"note":{"ko":"겨울 조명과 함께, 무료","en":"With winter lights, free","ja":"冬のイルミネーションとともに、無料"},"url":"https://yokanavi.com/events/271700"},{"key":"port-tower","kind":"main","day":2,"title":{"ko":"하카타 포트타워","en":"Hakata Port Tower","ja":"博多ポートタワー"},"note":{"ko":"항구를 내려다보는 전망실, 무료","en":"Observation room over the port, free","ja":"港を見渡す展望室、無料"},"url":"https://yokanavi.com/spots/27014"},{"key":"shin-shin","kind":"main","day":2,"title":{"ko":"신신라멘 텐진 본점","en":"Shin-Shin Ramen, Tenjin","ja":"博多らーめん ShinShin 天神本店"},"note":{"ko":"하카타 돈코쓰 라멘, 11시 개점","en":"Hakata tonkotsu ramen, opens 11:00","ja":"博多とんこつラーメン、11時開店"},"url":"https://r.gnavi.co.jp/89edff9u0000/"},{"key":"namiha","kind":"main","day":3,"title":{"ko":"나미하노유 온천","en":"Namiha-no-yu hot spring","ja":"みなと温泉 波葉の湯"},"note":{"ko":"하카타 부두 옆 노천탕","en":"Open-air bath by Hakata pier","ja":"博多ふ頭の露天風呂"},"url":"https://namiha.jp/"},{"key":"momochi","kind":"beach","day":2,"title":{"ko":"모모치 해변","en":"Momochi Beach","ja":"百道浜"},"note":{"ko":"타워 바로 앞 백사장","en":"White sand right by the tower","ja":"タワー前の白い砂浜"},"url":"https://www.crossroadfukuoka.jp/kr/spot/12437"},{"key":"futamigaura","kind":"beach","day":null,"title":{"ko":"이토시마 후타미가우라","en":"Futamigaura, Itoshima","ja":"糸島 二見ヶ浦"},"note":{"ko":"부부바위와 석양, 하카타·텐진에서 버스","en":"Twin rocks and sunset, by bus from Hakata or Tenjin","ja":"夫婦岩と夕日、博多・天神からバス"},"url":"https://www.crossroadfukuoka.jp/kr/spot/12456"},{"key":"nokonoshima","kind":"island","day":null,"title":{"ko":"노코노시마","en":"Nokonoshima","ja":"能古島"},"note":{"ko":"메이노하마에서 배로 10분, 겨울꽃 공원","en":"10 min by ferry from Meinohama, winter flower park","ja":"姪浜から船で10分、冬の花の公園"},"url":"https://nokonoshima.com/access"},{"key":"shikanoshima","kind":"island","day":null,"title":{"ko":"시카노시마","en":"Shikanoshima","ja":"志賀島"},"note":{"ko":"하카타 부두에서 배로 30분, 바닷길 산책","en":"30 min by ferry from Hakata pier, seaside walks","ja":"博多ふ頭から船で30分、海辺の散策"},"url":"https://www.city.fukuoka.lg.jp/higashi/miryoku-ibento/courses01.html"}],"days":[{"day":1,"date":"2027-01-17","title":{"ko":"예배 후 바다를 건너다","en":"After Sunday worship, crossing by ship","ja":"主日礼拝の後、船で海を渡る"},"highlights":[{"ko":"13:00 청계면 출발","en":"13:00 leave Cheonggye","ja":"13:00 清渓面 出発"},{"ko":"19:40 승선, 22:30 출항","en":"19:40 board, 22:30 sail","ja":"19:40 乗船、22:30 出港"}],"stay":{"ko":"배 안","en":"On board","ja":"船中"},"items":[{"id":"d1-depart","time":"13:00","title":{"ko":"주일예배·파송기도 후 출발","en":"Leave after Sunday worship and sending prayer","ja":"主日礼拝・派遣の祈り後 出発"},"place":{"ko":"에코디교회(청계면)","en":"EKODI Church, Cheonggye","ja":"EKODI Church, Cheonggye"},"lat":34.9196,"lng":126.441,"status":"tbd","transit":{"ko":"승합차 한 대로 부산항까지 약 3시간 30분(추정)","en":"About 3.5 h to Busan Port in one shared van (est.)","ja":"ワゴン車1台で釜山港まで約3時間半(推定)"},"prep":{"ko":"여권, 여행자보험, 두꺼운 겉옷, 목도리와 핫팩","en":"Passport, insurance, warm coat, scarf and hand warmers","ja":"旅券、旅行保険、厚手の上着、マフラーとカイロ"}},{"id":"d1-checkin","time":"17:00","title":{"ko":"부산항 승선 수속","en":"Check-in at Busan Port","ja":"釜山港 乗船手続き"},"place":{"ko":"부산항 국제여객터미널","en":"Busan Port International Passenger Terminal","ja":"釜山港国際旅客ターミナル"},"lat":35.1174,"lng":129.049,"status":"tbd","url":"https://koreaferry.kr/schedule/","prep":{"ko":"수속은 16:30~19:00, 이후에는 탑승 불가","en":"Check-in 16:30–19:00; late arrivals cannot board","ja":"手続きは16:30〜19:00、以降は乗船不可"}},{"id":"d1-board","time":"19:40","title":{"ko":"뉴카멜리아호 승선","en":"Board the New Camellia","ja":"ニューかめりあ 乗船"},"prep":{"ko":"승선 시간 19:40~20:00","en":"Boarding 19:40–20:00","ja":"乗船時間 19:40〜20:00"},"status":"tbd"},{"id":"d1-worship","time":"20:30","title":{"ko":"선상 개회예배·오리엔테이션","en":"Opening worship on board","ja":"船上 開会礼拝・オリエンテーション"},"place":{"ko":"뉴카멜리아호 선내(모임 공간 확인필요)","en":"On board New Camellia (meeting space to be checked)","ja":"ニューかめりあ船内(集会場所は要確認)"},"status":"tbd"},{"id":"d1-sail","time":"22:30","title":{"ko":"부산항 출항","en":"Sail from Busan","ja":"釜山港 出港"},"place":{"ko":"선내 1박(2등 다인실, 좌식)","en":"Night on board (2nd class shared room, floor mats)","ja":"船中泊(2等大部屋・座敷)"},"status":"tbd"}]},{"day":2,"date":"2027-01-18","title":{"ko":"항구에서 해변까지, 도시를 품다","en":"From the port to the beach","ja":"港から海辺まで、街を抱いて"},"highlights":[{"ko":"포트타워, 신신라멘, 한인교회","en":"Port Tower, Shin-Shin Ramen, Korean church","ja":"ポートタワー、ShinShin、韓国人教会"},{"ko":"모모치 해변, 후쿠오카 타워, 캐널시티 분수쇼","en":"Momochi Beach, Fukuoka Tower, Canal City fountains","ja":"百道浜、福岡タワー、キャナルシティ噴水"}],"stay":{"ko":"후쿠오카","en":"Fukuoka","ja":"福岡"},"items":[{"id":"d2-arrive","time":"07:30","title":{"ko":"하카타항 입국","en":"Arrive at Hakata Port","ja":"博多港 入国"},"place":{"ko":"하카타항 국제터미널","en":"Hakata Port International Terminal","ja":"博多港国際ターミナル"},"lat":33.6082,"lng":130.4,"status":"tbd"},{"id":"d2-devotion","time":"08:30","title":{"ko":"아침 식사·묵상, 짐 맡기기","en":"Breakfast, devotion, drop bags","ja":"朝食・黙想・荷物預け"},"place":{"ko":"하카타역 주변","en":"Near Hakata Station","ja":"博多駅周辺"},"lat":33.5902,"lng":130.4207,"status":"tbd","transit":{"ko":"하카타항에서 하카타역까지 버스 260엔(이 구간은 전철이 없음), 역에서 지하철 1일 승차권 640엔 구입","en":"Bus from the port to Hakata Station, ¥260 (no train on this stretch); buy the ¥640 one-day subway pass there","ja":"博多港から博多駅までバス260円(この区間は電車なし)、駅で地下鉄1日乗車券640円を購入"}},{"id":"d2-porttower","time":"10:00","title":{"ko":"하카타 포트타워에서 도시를 위한 기도","en":"Pray for the city from Hakata Port Tower","ja":"博多ポートタワーで街のために祈る"},"place":{"ko":"하카타 포트타워","en":"Hakata Port Tower","ja":"博多ポートタワー"},"status":"tbd","transit":{"ko":"지하철 고후쿠마치역에서 걸어서 약 20분(추정)","en":"Subway to Gofukumachi, then about 20 min on foot (est.)","ja":"地下鉄 呉服町駅から徒歩約20分(推定)"},"cost":0,"url":"https://yokanavi.com/spots/27014","prep":{"ko":"입장 무료, 10:00~20:00. 수요일은 휴관이라 월요일에 방문","en":"Free, 10:00–20:00. Closed on Wednesdays, so we go on Monday","ja":"入場無料、10:00〜20:00。水曜は休館のため月曜に訪問"}},{"id":"d2-lunch","time":"11:15","title":{"ko":"점심: 신신라멘","en":"Lunch: Shin-Shin Ramen","ja":"昼食：ShinShinらーめん"},"place":{"ko":"신신라멘 텐진 본점","en":"Shin-Shin Ramen, Tenjin main shop","ja":"博多らーめん ShinShin 天神本店"},"lat":33.5926,"lng":130.3968,"status":"tbd","transit":{"ko":"지하철 고후쿠마치역에서 덴진역으로","en":"Subway from Gofukumachi to Tenjin","ja":"地下鉄 呉服町駅から天神駅へ"},"url":"https://r.gnavi.co.jp/89edff9u0000/","prep":{"ko":"11시 개점, 줄이 길어 둘셋씩 나누어 앉을 수 있음","en":"Opens 11:00; expect a queue and split seating","ja":"11時開店、行列のため分かれて着席の場合あり"}},{"id":"d2-korean-church","time":"13:30","title":{"ko":"현지 한인교회 방문·목회자 간담회","en":"Visit a Korean church, meet pastors","ja":"現地韓国人教会 訪問・牧会者懇談"},"place":{"ko":"후보: 후쿠오카비전처치 / 재일대한기독교회 후쿠오카교회","en":"Candidates: Fukuoka Vision Church / KCCJ Fukuoka Church","ja":"Candidates: Fukuoka Vision Church / KCCJ Fukuoka Church"},"lat":33.5915,"lng":130.415,"status":"tbd","transit":{"ko":"지하철 덴진역에서 하카타역으로","en":"Subway from Tenjin to Hakata","ja":"地下鉄 天神駅から博多駅へ"},"partner":"fukuoka-vision-church","prep":{"ko":"방문 승낙 전까지 확정 아님","en":"Not final until the church agrees","ja":"Not final until the church agrees"}},{"id":"d2-momochi","time":"16:00","title":{"ko":"모모치 해변 기도산책","en":"Prayer walk on Momochi Beach","ja":"百道浜 祈りの散歩"},"place":{"ko":"시사이드 모모치 해변공원","en":"Seaside Momochi Beach Park","ja":"シーサイドももち海浜公園"},"status":"tbd","cost":0,"url":"https://www.crossroadfukuoka.jp/kr/spot/12437","transit":{"ko":"지하철 니시진역에서 걸어서 약 25분","en":"Subway to Nishijin, then about 25 min on foot","ja":"地下鉄 西新駅から徒歩約25分"},"prep":{"ko":"비나 강한 바람이면 실내 나눔으로 변경","en":"Moves indoors in rain or strong wind","ja":"雨や強風の場合は室内の分かち合いに変更"}},{"id":"d2-fukuokatower","time":"17:00","title":{"ko":"후쿠오카 타워에서 석양과 야경","en":"Sunset and city lights from Fukuoka Tower","ja":"福岡タワーの夕日と夜景"},"place":{"ko":"후쿠오카 타워","en":"Fukuoka Tower","ja":"福岡タワー"},"status":"tbd","url":"https://www.fukuokatower.co.jp/charge/","prep":{"ko":"지하철 1일 승차권을 보이면 어른 1,000엔에서 900엔. 09:30~22:00. 바닷바람에 대비해 따뜻하게","en":"Show the subway day pass: adults ¥900 instead of ¥1,000. 9:30–22:00. Dress warmly for the sea wind","ja":"地下鉄1日乗車券の提示で大人1,000円が900円。9:30〜22:00。海風に備えて暖かく"}},{"id":"d2-canalcity","time":"19:30","title":{"ko":"캐널시티 분수쇼, 저녁 식탁과 하루 나눔","en":"Canal City fountain show, dinner and sharing","ja":"キャナルシティ噴水ショー、夕食と一日の分かち合い"},"place":{"ko":"캐널시티 하카타","en":"Canal City Hakata","ja":"キャナルシティ博多"},"status":"tbd","transit":{"ko":"지하철 구시다진자마에역 근처, 1일 승차권으로 이동","en":"Near Kushida Shrine Station, on the day pass","ja":"地下鉄 櫛田神社前駅近く、1日乗車券で移動"},"cost":0,"url":"https://yokanavi.com/events/271700","prep":{"ko":"겨울 조명은 2월 28일까지. 분수쇼는 22시까지 무료","en":"Winter lights until 28 February. Fountain shows free until 22:00","ja":"イルミネーションは2月28日まで。噴水ショーは22時まで無料"}}]},{"day":3,"date":"2027-01-19","title":{"ko":"섬을 걷고, 온천에서 쉬다","en":"Walking an island, resting at a hot spring","ja":"島を歩き、温泉で休む"},"highlights":[{"ko":"아이노시마(고양이섬) 산책","en":"Ainoshima, the cat island","ja":"相島(猫の島) 散策"},{"ko":"나미하노유 온천, 일본교회 방문","en":"Namiha-no-yu hot spring, Japanese church","ja":"波葉の湯、日本の教会 訪問"}],"stay":{"ko":"후쿠오카","en":"Fukuoka","ja":"福岡"},"items":[{"id":"d3-devotion","time":"07:00","title":{"ko":"아침 묵상 후 신구항으로","en":"Morning devotion, then to Shingu Port","ja":"朝の黙想の後、新宮港へ"},"status":"tbd","transit":{"ko":"지하철(1일 승차권 640엔)로 가이즈카역, 니시테쓰 전철(360엔)로 갈아타 신구역. 08:45 마을버스 100엔, 신구항 08:57 도착","en":"Subway (¥640 day pass) to Kaizuka, change to the Nishitetsu train (¥360) to Shingu. Community bus 08:45, ¥100, Shingu Port 08:57","ja":"地下鉄(1日乗車券640円)で貝塚駅、西鉄(360円)に乗り換え新宮駅。8:45のコミュニティバス100円、新宮港 8:57着"},"prep":{"ko":"섬에 식당이 적으니 도시락과 물을 준비","en":"Few places to eat on the island; bring lunch and water","ja":"島は食事処が少ないため弁当と水を用意"}},{"id":"d3-ainoshima","time":"09:20","title":{"ko":"아이노시마로: 섬 산책과 기도","en":"To Ainoshima: island walk and prayer","ja":"相島へ：島の散策と祈り"},"place":{"ko":"아이노시마(신구초)","en":"Ainoshima, Shingu","ja":"相島(新宮町)"},"status":"tbd","url":"https://www.crossroadfukuoka.jp/spot/11453","transit":{"ko":"배로 17분, 편도 480엔","en":"17 min by boat, ¥480 one way","ja":"船で17分、片道480円"},"prep":{"ko":"파도로 결항할 수 있어 아침에 확인하고, 결항하면 노코노시마나 다자이후로 변경. 고양이에게 먹이를 주지 않기","en":"May be cancelled in rough seas; check that morning. If cancelled, go to Nokonoshima or Dazaifu. Please do not feed the cats","ja":"波で欠航の場合あり、当日朝に確認。欠航時は能古島または太宰府へ変更。猫に餌を与えない"}},{"id":"d3-return","time":"13:50","title":{"ko":"섬에서 나오는 배","en":"Boat back from the island","ja":"島からの帰りの船"},"status":"tbd","transit":{"ko":"신구항 14:07 도착, 14:25 마을버스로 신구역, 전철과 지하철로 고후쿠마치역","en":"Shingu Port 14:07, community bus 14:25 to Shingu Station, then train and subway to Gofukumachi","ja":"新宮港 14:07着、14:25発コミュニティバスで新宮駅、電車と地下鉄で呉服町駅へ"}},{"id":"d3-onsen","time":"16:00","title":{"ko":"나미하노유 온천체험","en":"Namiha-no-yu hot spring","ja":"波葉の湯 温泉体験"},"place":{"ko":"미나토온천 나미하노유(하카타 부두)","en":"Minato Onsen Namiha-no-yu, Hakata pier","ja":"みなと温泉 波葉の湯(博多ふ頭)"},"status":"tbd","transit":{"ko":"지하철 고후쿠마치역에서 걸어서 약 20분(추정)","en":"About 20 min on foot from Gofukumachi Station (est.)","ja":"地下鉄 呉服町駅から徒歩約20分(推定)"},"url":"https://namiha.jp/faq","prep":{"ko":"평일 어른 1,100엔. 수건 지참, 참여는 자유. 문신이 있으면 입장 불가. 단체는 받지 않는다는 안내가 있어 7명 이용은 먼저 전화로 확인(092-271-4126)하고, 안 되면 후쓰카이치 온천으로 변경","en":"Adults ¥1,100 on weekdays. Bring a towel; optional. No entry with tattoos. Groups are reportedly not accepted, so we call first (092-271-4126) and use Futsukaichi hot spring if needed","ja":"平日大人1,100円。タオル持参、参加は自由。タトゥーのある方は入館不可。団体は不可との案内があるため7名の利用は事前に電話で確認(092-271-4126)し、不可なら二日市温泉へ変更"}},{"id":"d3-japanese-church","time":"19:00","title":{"ko":"일본 현지 교회 방문·함께 기도","en":"Visit a Japanese church and pray together","ja":"日本の教会 訪問・共に祈る"},"place":{"ko":"후보: 후쿠오카성서교회(사와라구)","en":"Candidate: Fukuoka Bible Church (Sawara-ku)","ja":"Candidate: Fukuoka Bible Church (Sawara-ku)"},"lat":33.5495,"lng":130.364,"status":"tbd","transit":{"ko":"지하철 1일 승차권으로 이동, 가까운 역은 확인필요","en":"On the subway day pass; nearest station to be checked","ja":"地下鉄1日乗車券で移動、最寄り駅は要確認"},"partner":"fukuoka-bible-church","prep":{"ko":"방문 승낙·위치 확인필요","en":"Consent and location need verification","ja":"Consent and location need verification"}}]},{"day":4,"date":"2027-01-20","title":{"ko":"다시 삶의 자리로","en":"Back to our places","ja":"再び生活の場へ"},"highlights":[{"ko":"12:30 하카타항 출항","en":"12:30 sail from Hakata","ja":"12:30 博多港 出港"},{"ko":"18:30 부산항 도착","en":"18:30 arrive in Busan","ja":"18:30 釜山港 到着"}],"items":[{"id":"d4-sending","time":"08:00","title":{"ko":"아침 묵상·파송예배","en":"Devotion & sending worship","ja":"朝の黙想・派遣礼拝"},"status":"tbd"},{"id":"d4-checkin","time":"10:30","title":{"ko":"하카타항 승선 수속","en":"Check-in at Hakata Port","ja":"博多港 乗船手続き"},"place":{"ko":"하카타항 국제터미널","en":"Hakata Port International Terminal","ja":"博多港国際ターミナル"},"lat":33.6082,"lng":130.4,"status":"tbd","transit":{"ko":"하카타역에서 버스 260엔","en":"Bus from Hakata Station, ¥260","ja":"博多駅からバス260円"},"url":"https://koreaferry.kr/schedule/","prep":{"ko":"수속 10:30~11:30","en":"Check-in 10:30–11:30","ja":"手続き10:30〜11:30"}},{"id":"d4-sail","time":"12:30","title":{"ko":"출항, 선상 평가와 일본 선교 비전 나눔","en":"Sail; review and vision sharing on board","ja":"出港・船上で振り返りとビジョンの分かち合い"},"status":"tbd"},{"id":"d4-busan","time":"18:30","title":{"ko":"부산항 도착","en":"Arrive in Busan","ja":"釜山港 到着"},"place":{"ko":"부산항 국제여객터미널","en":"Busan Port International Passenger Terminal","ja":"釜山港国際旅客ターミナル"},"status":"tbd"},{"id":"d4-return","time":"23:30","title":{"ko":"청계면 도착(추정)","en":"Back in Cheonggye (est.)","ja":"清渓面 到着(推定)"},"transit":{"ko":"입국 수속·저녁 식사 후 차량 약 3시간 30분","en":"After immigration and dinner, about 3.5 h by car","ja":"入国手続き・夕食後、車で約3時間半"},"status":"tbd"}]}]},"transport":{"checkedAt":"2026-12-13","note":{"ko":"추정 정보와 실시간 견적은 구분해 표시합니다. 실시간 견적은 아직 받지 않았습니다.","en":"Estimates and live quotes are shown separately. No live quotes yet.","ja":"推定情報と見積もりは区別して表示します。見積もりは未取得です。"},"options":[{"key":"ferry","mode":"sea","title":{"ko":"부산항~하카타항 여객선 · 현재안","en":"Busan–Hakata ferry · current plan","ja":"釜山〜博多 フェリー・現在の案"},"status":"estimate","fact":{"ko":"뉴카멜리아호: 부산 22:30 출항→다음 날 07:30 도착, 하카타 12:30 출항→18:30 도착. 2027년 1월은 휴항일이 없습니다(선사 공식 시간표, 2026-12-30 확인). 예약할 때 다시 확인합니다. 단체 요금과 잔여 좌석은 확인필요. 고려훼리 1688-7447(12/30~31 상담 휴무).","en":"New Camellia: Busan 22:30 → 07:30 next day; Hakata 12:30 → 18:30. No cancelled days in January 2027 (operator timetable, checked 30 Dec 2026); re-check when booking. Group fare and seats need verification.","ja":"ニューかめりあ：釜山22:30発→翌07:30着、博多12:30発→18:30着。2027年1月は運休日なし（運航会社時刻表、2026-12-30確認）。予約時に再確認。団体料金と空席は要確認。"},"domestic":{"ko":"청계면→부산항 차량 약 3시간 30분(추정)","en":"Cheonggye → Busan Port ~3.5 h by car (est.)","ja":"Cheonggye → Busan Port ~3.5 h by car (est.)"},"sources":[{"title":"고려훼리 운항 스케줄","url":"https://koreaferry.kr/schedule/"}]},{"key":"muan","mode":"air","title":{"ko":"무안공항 출발 항공","en":"Flight from Muan","ja":"務安空港発 航空便"},"status":"unavailable","fact":{"ko":"무안국제공항은 2024년 12월 29일 제주항공 참사 이후 폐쇄되어 있으며, 2026년 하계 정기 운항계획에 무안 노선이 없습니다. 2027년 1월 운항은 확인필요(재개항 시에만 검토).","en":"Muan International Airport has been closed since the 29 Dec 2024 accident; no Muan routes in the 2026 summer schedule. January 2027 service needs verification.","ja":"Muan International Airport has been closed since the 29 Dec 2024 accident; no Muan routes in the 2026 summer schedule. January 2027 service needs verification."},"sources":[{"title":"광주일보(다음뉴스) 2026-05-20","url":"https://v.daum.net/v/20260520211557457"}]},{"key":"gimhae","mode":"air","title":{"ko":"김해공항(부산) 출발 항공","en":"Flight from Gimhae (Busan)","ja":"金海空港発 航空便"},"status":"estimate","fact":{"ko":"부산–후쿠오카 직항은 여러 항공사가 운항(비행 약 1시간). 2027년 1월 시간표·요금은 확인필요.","en":"Several carriers fly Busan–Fukuoka (~1 h). January 2027 timetables and fares need verification.","ja":"Several carriers fly Busan–Fukuoka (~1 h). January 2027 timetables and fares need verification."},"domestic":{"ko":"청계면→김해공항 자가용 약 3시간 30분·유류/통행료 추정 1인 약 3만~5만원(차량 분담 기준, 확인필요)","en":"Cheonggye → Gimhae by car ~3.5 h (est.)","ja":"Cheonggye → Gimhae by car ~3.5 h (est.)"},"sources":[{"title":"Trip.com 부산–후쿠오카","url":"https://kr.trip.com/flights/airport-pus-fuk/"}]},{"key":"incheon","mode":"air","title":{"ko":"인천공항 출발 항공","en":"Flight from Incheon","ja":"仁川空港発 航空便"},"status":"estimate","fact":{"ko":"인천–후쿠오카 직항 다수(비행 약 1시간 20분). 요금·시간표 확인필요.","en":"Many Incheon–Fukuoka flights (~1 h 20 min). Fares need verification.","ja":"Many Incheon–Fukuoka flights (~1 h 20 min). Fares need verification."},"domestic":{"ko":"청계면→인천공항 약 4시간(버스·자가용), 비용 확인필요","en":"Cheonggye → Incheon ~4 h (est.)","ja":"Cheonggye → Incheon ~4 h (est.)"}},{"key":"daegu","mode":"air","title":{"ko":"대구공항 출발 항공(참고)","en":"Flight from Daegu (reference)","ja":"Flight from Daegu (reference)"},"status":"estimate","fact":{"ko":"대구시 공식 운항정보(2026.7 기준) 대구–후쿠오카 주 28편(티웨이항공).","en":"Daegu city official data (Jul 2026): Daegu–Fukuoka 28 flights/week (T’way).","ja":"Daegu city official data (Jul 2026): Daegu–Fukuoka 28 flights/week (T’way)."},"sources":[{"title":"대구광역시 운항 정보","url":"https://www.daegu.go.kr/tra/index.do?menu_id=00932894"}]},{"key":"local","mode":"local","title":{"ko":"일본 현지 대중교통·단체 차량","en":"Local transit & group vehicle","ja":"現地公共交通・団体車両"},"status":"estimate","fact":{"ko":"후쿠오카 시내는 지하철·니시테쓰 전철·버스로 이동 가능. 7명 단체 차량 견적은 확인필요.","en":"Subway, Nishitetsu trains and buses cover the city. Group charter quotes need verification.","ja":"Subway, Nishitetsu trains and buses cover the city. Group charter quotes need verification."}}],"durationAlternatives":[{"key":"2n3d","label":{"ko":"2박 3일","en":"3 days / 2 nights","ja":"2泊3日"},"note":{"ko":"비용 절감, 기관 방문 축소","en":"Cheaper, fewer visits","ja":"Cheaper, fewer visits"}},{"key":"3n4d","label":{"ko":"3박 4일(현재안)","en":"4 days / 3 nights (current)","ja":"3泊4日（現案）"},"note":{"ko":"배에서 1박 + 후쿠오카 2박","en":"One night on board + two in Fukuoka","ja":"船中1泊＋福岡2泊"}},{"key":"4n5d","label":{"ko":"4박 5일","en":"5 days / 4 nights","ja":"4泊5日"},"note":{"ko":"후쿠오카 3박, 방문·쉼에 여유","en":"Three nights in Fukuoka, more slack","ja":"福岡3泊、ゆとりある日程"}}]},"lodging":{"checkedAt":"","note":{"ko":"숙소 후보는 공식 예약 링크·1인당 가격·조식·취소조건·가격 확인 일시와 함께 관리자가 등록합니다. 현재 검증된 후보는 없습니다.","en":"Lodging candidates will be added with official links, price, breakfast, cancellation terms and check time. None verified yet.","ja":"宿泊候補は公式予約リンク・価格・確認日時とともに登録します。現在は未登録です。"},"criteria":[{"ko":"하카타역 또는 덴진 도보권","en":"Walking distance to Hakata or Tenjin","ja":"Walking distance to Hakata or Tenjin"},{"ko":"여럿이 쓰는 방 기준 1인 1박 3만원 이내 목표, 남녀 방 구분","en":"Target ≤ KRW 30,000 per person per night (shared rooms, separate for men and women)","ja":"Target ≤ KRW 30,000 per person per night (shared rooms, separate for men and women)"},{"ko":"단체 예약·회의 공간 가능 여부","en":"Group booking and meeting space","ja":"Group booking and meeting space"},{"ko":"무료 취소 기한","en":"Free-cancellation deadline","ja":"Free-cancellation deadline"}],"candidates":[]},"partners":{"note":{"ko":"초기 조사 대상입니다. 방문 승낙 없이 확정으로 표시하지 않으며, 외부 기관 연락은 관리자 검토 후에만 합니다.","en":"Initial research list. Nothing is marked confirmed without consent; contact happens only after admin review.","ja":"初期調査対象です。承諾なしに確定表示せず、連絡は管理者確認後に行います。"},"items":[{"key":"kccj-fukuoka","name":{"ko":"재일대한기독교회 후쿠오카교회","en":"Korean Christian Church in Japan — Fukuoka Church","ja":"在日大韓基督教会 福岡教会"},"denomination":{"ko":"재일대한기독교회(KCCJ)","en":"KCCJ","ja":"KCCJ"},"address":{"ko":"확인필요","en":"Needs verification","ja":"Needs verification"},"url":"https://kccj.jp/","urlNote":{"ko":"교단 총회 홈페이지(교회 개별 페이지 확인필요)","en":"Denomination site; church page needs verification","ja":"Denomination site; church page needs verification"},"languages":"ko, ja","ministry":{"ko":"재일한인 교회","en":"Korean-Japanese congregation","ja":"Korean-Japanese congregation"},"purpose":{"ko":"재일한인 디아스포라 교회의 역사와 현재 듣기","en":"Learn history and present of a Korean diaspora church","ja":"Learn history and present of a Korean diaspora church"},"contactStatus":"not_contacted","verified":false},{"key":"fukuoka-vision-church","name":{"ko":"후쿠오카비전처치","en":"Fukuoka Vision Church","ja":"福岡ビジョンチャーチ"},"denomination":{"ko":"대한예수교장로회(고신) 파송 선교사 개척(2011)","en":"Planted 2011 by missionaries of the Presbyterian Church in Korea (Kosin)","ja":"Planted 2011 by missionaries of the Presbyterian Church in Korea (Kosin)"},"address":{"ko":"福岡市博多区博多駅前3-5-23 4F (2차 출처, 확인필요)","en":"4F 3-5-23 Hakataekimae, Hakata-ku (secondary source)","ja":"4F 3-5-23 Hakataekimae, Hakata-ku (secondary source)"},"lat":33.5915,"lng":130.415,"url":"https://graceslist.org/?p=9489","urlNote":{"ko":"2차 출처(공식 홈페이지 확인필요)","en":"Secondary listing; official site needs verification","ja":"Secondary listing; official site needs verification"},"languages":"ko (ja·en 통역)","ministry":{"ko":"한국어 예배·일본어/영어 통역, 유학생·현지 취업 한국인","en":"Korean worship with interpretation; students and Korean workers","ja":"Korean worship with interpretation; students and Korean workers"},"purpose":{"ko":"한인교회 방문·목회자 간담회","en":"Church visit and pastors’ roundtable","ja":"Church visit and pastors’ roundtable"},"contactStatus":"not_contacted","verified":false},{"key":"fukuoka-bible-church","name":{"ko":"후쿠오카성서교회","en":"Fukuoka Bible Church","ja":"福岡聖書教会"},"denomination":{"ko":"확인필요","en":"Needs verification","ja":"Needs verification"},"address":{"ko":"福岡市早良区干隈4-17-11","en":"4-17-11 Hoshikuma, Sawara-ku, Fukuoka","ja":"4-17-11 Hoshikuma, Sawara-ku, Fukuoka"},"lat":33.5495,"lng":130.364,"url":"https://fukuokabc.org/","phone":"092-866-5064","urlNote":{"ko":"FUKUOKA NOW 게재 정보(2차 출처, 확인필요)","en":"Listed by Fukuoka Now (secondary)","ja":"Listed by Fukuoka Now (secondary)"},"languages":"ja","ministry":{"ko":"예배·성경공부","en":"Worship and Bible study","ja":"Worship and Bible study"},"purpose":{"ko":"일본 현지 교회 방문","en":"Visit a Japanese church","ja":"Visit a Japanese church"},"contactStatus":"not_contacted","verified":false},{"key":"lifehouse-fukuoka","name":{"ko":"라이프하우스 후쿠오카","en":"Lifehouse Fukuoka","ja":"ライフハウス福岡"},"denomination":{"ko":"Lifehouse International Church(호주 ACC 계열)","en":"Lifehouse International Church (ACC)","ja":"Lifehouse International Church (ACC)"},"address":{"ko":"福岡市中央区天神2-12-1 天神ビル11F (공식 홈페이지 기준)","en":"Tenjin Building 11F, 2-12-1 Tenjin, Chuo-ku (official site)","ja":"Tenjin Building 11F, 2-12-1 Tenjin, Chuo-ku (official site)"},"lat":33.5905,"lng":130.4,"url":"https://mylifehouse.com/fukuoka","email":"fukuoka@mylifehouse.com","languages":"en, ja","ministry":{"ko":"이중언어 국제교회·유학생·가정","en":"Bilingual international church; students and families","ja":"Bilingual international church; students and families"},"purpose":{"ko":"국제교회의 다민족 공동체 사역 배우기","en":"Learn multicultural ministry","ja":"Learn multicultural ministry"},"contactStatus":"not_contacted","verified":true},{"key":"yokatopia","name":{"ko":"후쿠오카 요카토피아 국제교류재단","en":"Fukuoka Yokatopia International Exchange Foundation","ja":"福岡よかトピア国際交流財団"},"denomination":{"ko":"공익재단법인(후쿠오카시 관련)","en":"Public interest foundation","ja":"Public interest foundation"},"address":{"ko":"확인필요","en":"Needs verification","ja":"Needs verification"},"url":"https://www.fcif.or.jp/","languages":"ja, en, ko, zh, vi, ne","ministry":{"ko":"후쿠오카시 외국인 종합상담지원센터 운영(22개 언어)","en":"Runs Fukuoka City Foreigner Support Center (22 languages)","ja":"Runs Fukuoka City Foreigner Support Center (22 languages)"},"purpose":{"ko":"이주민 지원 현황 청취","en":"Learn about migrant support","ja":"Learn about migrant support"},"contactStatus":"not_contacted","verified":true,"sources":[{"title":"후쿠오카시 보도자료","url":"https://www.city.fukuoka.lg.jp/shisei/kouhou-hodo/hodo-happyo/2023/documents/fukuokashigaikokujinsogosodanshiensentamadoguchidenosodanuketsukenokyushinitsuite.pdf"}]},{"key":"fief-student-support","name":{"ko":"후쿠오카현 국제교류센터·유학생 서포트센터","en":"Fukuoka International Exchange Foundation · Student Support Center","ja":"福岡県国際交流センター・留学生サポートセンター"},"denomination":{"ko":"공익재단법인(1989년 설립)","en":"Public interest foundation (est. 1989)","ja":"Public interest foundation (est. 1989)"},"address":{"ko":"福岡市中央区天神1-1-1 アクロス福岡 西オフィス3F(2022년 자료)","en":"ACROS Fukuoka West Office 3F, 1-1-1 Tenjin (2022 data)","ja":"ACROS Fukuoka West Office 3F, 1-1-1 Tenjin (2022 data)"},"lat":33.5918,"lng":130.4027,"url":"https://www.pref.fukuoka.lg.jp/","languages":"ja, en","ministry":{"ko":"유학생 생활·취업·교류 지원","en":"Student life, jobs and exchange support","ja":"Student life, jobs and exchange support"},"purpose":{"ko":"유학생 지원 체계 배우기","en":"Learn student-support systems","ja":"Learn student-support systems"},"contactStatus":"not_contacted","verified":true,"sources":[{"title":"후쿠오카현 자료(2022)","url":"https://www.pref.fukuoka.lg.jp/uploaded/life/649094_61409176_misc.pdf"}]},{"key":"local-missionaries","name":{"ko":"일본 현지 선교사 및 지역사회 기관","en":"Local missionaries & community groups","ja":"現地宣教師・地域団体"},"address":{"ko":"조사 예정","en":"To be researched","ja":"To be researched"},"contactStatus":"not_contacted","verified":false}]},"budget":{"currency":"KRW","people":7,"subsidyRate":10,"subsidyPerPerson":52000,"subsidyStatus":"proposed","feeStatus":"proposed","fx":{"krwPer100Jpy":820,"source":{"ko":"언론 보도 원/엔 재정환율(100엔당 약 817~829원, 2026년 12월 초) 기준 계획용 가정값","en":"Planning assumption from reported KRW/JPY cross rate (~817–829 per 100 JPY, early Dec 2026)","ja":"Planning assumption from reported KRW/JPY cross rate (~817–829 per 100 JPY, early Dec 2026)"},"checkedAt":"2026-12-13","url":"https://www.koreancenter.or.kr/news/articleView.html?idxno=1450612"},"items":[{"key":"ferry","label":{"ko":"왕복 배편(2등 다인실)","en":"Round-trip ferry (2nd class shared room, surcharges & taxes)","ja":"往復フェリー（2等大部屋・燃油と税込）"},"kind":"per_person","amount":225000,"note":{"ko":"특가 7만 9천원(2026-12-30 화면)을 편도로 보고 왕복 15만 8천원에 유류할증료·터미널 이용료·출국세 약 6만 7천원(2026년 10~12월 기준)을 더함. 특가의 편도·왕복 구분, 1월 17일·20일 적용과 추가요금, 잔여 좌석은 확인필요. 2027-01-01에 본 일본만 요금표에는 1월 17일 출발이 없었음. 선사 정가는 편도 15만원","en":"Special fare KRW 79,000 (seen 30 Dec 2026) taken as one way: KRW 158,000 return plus about KRW 67,000 fuel surcharge, terminal fees and departure tax (Oct–Dec 2026). Whether it is one way or return, whether it applies on 17 and 20 January, extra charges and seats need checking. The Ilbonman fare table seen on 1 Jan 2027 had no 17 January departure. Operator list fare is KRW 150,000 one way","ja":"特価79,000ウォン(2026-12-30確認)を片道とみて往復158,000ウォン、燃油・ターミナル料・出国税約67,000ウォン(2026年10〜12月)を加算。片道か往復か、1月17日・20日の適用と追加料金、空席は要確認。2027-01-01に確認した料金表に1月17日発はなし。運航会社の定価は片道150,000ウォン"}},{"key":"lodging","label":{"ko":"숙박비(2박, 다인실)","en":"Lodging (2 nights in Fukuoka, shared rooms)","ja":"宿泊費（福岡2泊・相部屋）"},"kind":"per_person","amount":60000,"note":{"ko":"게스트하우스 다인실 1인 1박 3만원 기준. 남자 3명과 여자 4명이 방을 따로 씀. 1월 요금과 빈방은 확인필요","en":"Guesthouse shared rooms at KRW 30,000 per person per night, one room for 3 men and one for 4 women. January rates and vacancies need checking","ja":"ゲストハウス相部屋1人1泊3万ウォン基準。男性3名と女性4名は別室。1月の料金と空室は要確認"}},{"key":"meals","label":{"ko":"식비","en":"Meals","ja":"食費"},"kind":"per_person","amount":70000,"note":{"ko":"7,000원 × 10식. 편의점과 마트를 함께 이용","en":"KRW 7,000 × 10 meals, partly from convenience stores and supermarkets","ja":"7,000ウォン×10食。コンビニとスーパーも利用"}},{"key":"domestic","label":{"ko":"국내 이동비","en":"Domestic travel (Korea)","ja":"国内移動費"},"kind":"per_person","amount":43000,"note":{"ko":"승합차 한 대의 유류비·통행료·주차비 약 30만원을 7명이 나눈 어림값","en":"Estimate: about KRW 300,000 for fuel, tolls and parking of one van, shared by 7","ja":"ワゴン車1台の燃料・通行料・駐車料約30万ウォンを7名で分けた概算"}},{"key":"local","label":{"ko":"일본 현지 교통비","en":"Local transport (Japan)","ja":"現地交通費"},"kind":"per_person","amount":31000,"note":{"ko":"3,680엔 = 지하철 1일 승차권 640엔 × 2일, 니시테쓰 전철 왕복 720엔, 마을버스 왕복 200엔, 아이노시마 배 왕복 960엔, 항구 버스 왕복 520엔","en":"¥3,680 = subway day pass ¥640 × 2, Nishitetsu train return ¥720, community bus return ¥200, Ainoshima boat return ¥960, port bus return ¥520","ja":"3,680円 = 地下鉄1日乗車券640円×2日、西鉄往復720円、コミュニティバス往復200円、相島渡船往復960円、港バス往復520円"}},{"key":"insurance","label":{"ko":"여행자보험","en":"Travel insurance","ja":"旅行保険"},"kind":"per_person","amount":10000},{"key":"fellowship","label":{"ko":"선교후원 및 교제비","en":"Mission gifts & fellowship","ja":"宣教献金・交わり費"},"kind":"per_person","amount":35000},{"key":"admission","label":{"ko":"입장료·온천체험","en":"Admissions & hot spring","ja":"入場料・温泉体験"},"kind":"per_person","amount":17000,"note":{"ko":"2,000엔 = 후쿠오카 타워 900엔(1일 승차권 할인), 나미하노유 평일 1,100엔. 포트타워·해변·분수쇼는 무료","en":"¥2,000 = Fukuoka Tower ¥900 (day pass discount), Namiha-no-yu ¥1,100 on weekdays. Port Tower, beach and fountain show are free","ja":"¥2,000 = Fukuoka Tower ¥900 (day pass discount), Namiha-no-yu ¥1,100 on weekdays. Port Tower, beach and fountain show are free"}},{"key":"reserve","label":{"ko":"예비비","en":"Reserve","ja":"予備費"},"kind":"per_person","amount":30000}],"publicSummary":{"income":null,"expense":null,"note":{"ko":"입금·지출은 회계 담당자 확인 후 총액만 공개합니다.","en":"Only verified totals are published.","ja":"Only verified totals are published."}}},"polls":[{"key":"course","quick":true,"title":{"ko":"전체 일정","en":"Overall plan","ja":"全体の日程"},"options":[{"key":"good","label":{"ko":"좋아요","en":"Good","ja":"良い"}},{"key":"more_visits","label":{"ko":"방문을 더","en":"More visits","ja":"訪問を増やす"}},{"key":"more_rest","label":{"ko":"여유를 더","en":"More rest","ja":"ゆとりを増やす"}}]},{"key":"sea","quick":true,"title":{"ko":"바다 나들이","en":"A day by the sea","ja":"海の一日"},"options":[{"key":"ainoshima","label":{"ko":"아이노시마(현재안)","en":"Ainoshima (current)","ja":"相島（現在の案）"}},{"key":"nokonoshima","label":{"ko":"노코노시마","en":"Nokonoshima","ja":"能古島"}},{"key":"itoshima","label":{"ko":"이토시마 해변","en":"Itoshima beach","ja":"糸島の海辺"}}]},{"key":"onsen","quick":true,"title":{"ko":"온천체험","en":"Hot spring","ja":"温泉体験"},"options":[{"key":"join","label":{"ko":"참여할게요","en":"I’ll join","ja":"参加する"}},{"key":"rest","label":{"ko":"쉬고 있을게요","en":"I’ll rest","ja":"休んで待つ"}},{"key":"other","label":{"ko":"다른 활동이 좋아요","en":"Something else","ja":"別の活動が良い"}}]},{"key":"ferry","title":{"ko":"부산에서 배로 이동","en":"By ship from Busan","ja":"釜山から船で移動"},"options":[{"key":"good","label":{"ko":"좋아요","en":"Good","ja":"良い"}},{"key":"flight","label":{"ko":"비행기가 좋아요","en":"Prefer flying","ja":"飛行機が良い"}},{"key":"any","label":{"ko":"상관없어요","en":"Either is fine","ja":"どちらでも"}}]},{"key":"dates","title":{"ko":"출발일 선호","en":"Preferred dates","ja":"希望出発日"},"options":[{"key":"0117","label":{"ko":"1월 17일(주일) 저녁(현재안)","en":"Sun 17 Jan evening (current)","ja":"1月17日(日)夜(現在の案)"}},{"key":"0124","label":{"ko":"1월 24일(주일) 저녁","en":"Sun 24 Jan evening","ja":"1月24日(日)夜"}},{"key":"later","label":{"ko":"다른 날짜","en":"Another date","ja":"別の日程"}}]},{"key":"fee","title":{"ko":"참가비 46만 9천원(제안) 적정성","en":"Is the proposed KRW 469,000 fee fair?","ja":"参加費46万9千ウォン（案）は適正？"},"options":[{"key":"ok","label":{"ko":"적정하다","en":"Fair","ja":"Fair"}},{"key":"high","label":{"ko":"조금 부담된다","en":"A bit high","ja":"A bit high"}},{"key":"too_high","label":{"ko":"지원 확대가 필요하다","en":"Needs more support","ja":"Needs more support"}}]},{"key":"partners","title":{"ko":"방문 희망기관(복수 선택)","en":"Which visits matter most? (multi)","ja":"訪問希望先（複数）"},"multi":true,"options":[{"key":"korean_church","label":{"ko":"재일한인교회","en":"Korean-Japanese church","ja":"Korean-Japanese church"}},{"key":"japanese_church","label":{"ko":"일본 현지 교회","en":"Japanese church","ja":"Japanese church"}},{"key":"intl_church","label":{"ko":"국제교회","en":"International church","ja":"International church"}},{"key":"student_support","label":{"ko":"유학생 지원기관","en":"Student support","ja":"Student support"}},{"key":"community","label":{"ko":"지역사회·사회적경제","en":"Community & social economy","ja":"Community & social economy"}}]},{"key":"activities","title":{"ko":"희망 선교활동(복수 선택)","en":"Preferred activities (multi)","ja":"希望する活動（複数）"},"multi":true,"options":[{"key":"worship","label":{"ko":"연합예배·찬양","en":"Joint worship","ja":"Joint worship"}},{"key":"prayer_walk","label":{"ko":"기도산책","en":"Prayer walk","ja":"Prayer walk"}},{"key":"table","label":{"ko":"유학생과 한 식탁","en":"Meal with students","ja":"Meal with students"}},{"key":"seminar","label":{"ko":"선교 세미나","en":"Mission seminar","ja":"Mission seminar"}},{"key":"service","label":{"ko":"지역 봉사","en":"Local service","ja":"Local service"}}]}],"prep":{"tasks":[{"key":"plan","title":{"ko":"기본계획 수립 및 협력기관 조사","en":"Base plan & partner research","ja":"Base plan & partner research"},"start":"2026-12-12","due":"2026-12-30","status":"in_progress","priority":"high","owner":{"ko":"선교여행 담당","en":"Coordinator","ja":"Coordinator"}},{"key":"survey","title":{"ko":"참가 의향 및 의견수렴","en":"Interest survey & feedback","ja":"Interest survey & feedback"},"start":"2026-12-17","due":"2027-01-03","status":"in_progress","priority":"high"},{"key":"booking","title":{"ko":"예약 및 협력기관 확정 추진","en":"Bookings & partner confirmation","ja":"Bookings & partner confirmation"},"start":"2026-12-30","due":"2027-01-05","status":"todo","priority":"high"},{"key":"passport","title":{"ko":"참가자 여권·보험 확인","en":"Check passports and insurance","ja":"Check passports and insurance"},"start":"2026-12-30","due":"2027-01-03","status":"todo","priority":"high"},{"key":"edu1","title":{"ko":"선교교육 및 역할분담","en":"Mission training & roles","ja":"Mission training & roles"},"start":"2027-01-10","due":"2027-01-10","status":"todo","priority":"medium"},{"key":"sending","title":{"ko":"파송예배","en":"Sending worship","ja":"Sending worship"},"start":"2027-01-17","due":"2027-01-17","status":"todo","priority":"medium"},{"key":"trip","title":{"ko":"선교여행","en":"Mission trip","ja":"Mission trip"},"start":"2027-01-17","due":"2027-01-20","status":"todo","priority":"high"},{"key":"report","title":{"ko":"선교보고 및 회계결산","en":"Report & accounts","ja":"Report & accounts"},"start":"2027-01-24","due":"2027-01-24","status":"todo","priority":"medium"},{"key":"follow","title":{"ko":"후속 선교 교류","en":"Follow-up exchange","ja":"Follow-up exchange"},"start":"2027-02-01","due":"","status":"todo","priority":"low"}]},"education":{"topics":[{"ko":"일본 역사와 문화","en":"Japanese history & culture","ja":"Japanese history & culture"},{"ko":"일본 기독교 및 교회 현황","en":"Christianity & churches in Japan","ja":"Christianity & churches in Japan"},{"ko":"재일한인과 디아스포라 이해","en":"Korean residents & diaspora","ja":"Korean residents & diaspora"},{"ko":"일본 종교문화 존중","en":"Respecting Japanese religious culture","ja":"Respecting Japanese religious culture"},{"ko":"기초 일본어 회화","en":"Basic Japanese","ja":"Basic Japanese"},{"ko":"선교활동 에티켓","en":"Mission etiquette","ja":"Mission etiquette"},{"ko":"출입국 및 여권 준비","en":"Immigration & passports","ja":"Immigration & passports"},{"ko":"여행자보험","en":"Travel insurance","ja":"Travel insurance"},{"ko":"겨울철 기상 및 교통대책","en":"Winter weather & transport","ja":"Winter weather & transport"},{"ko":"현지 의료기관 및 긴급연락처","en":"Medical & emergency contacts","ja":"Medical & emergency contacts"},{"ko":"사고 및 일정 변경 대응","en":"Incidents & schedule changes","ja":"Incidents & schedule changes"}],"emergency":[{"label":{"ko":"일본 경찰","en":"Police (Japan)","ja":"警察"},"value":"110"},{"label":{"ko":"일본 소방·구급","en":"Fire / ambulance (Japan)","ja":"消防・救急"},"value":"119"},{"label":{"ko":"외교부 영사콜센터(해외)","en":"MOFA consular call center (from abroad)","ja":"MOFA consular call center (from abroad)"},"value":"+82-2-3210-0404"}],"links":[{"title":{"ko":"외교부 해외안전여행","en":"MOFA overseas travel safety","ja":"MOFA overseas travel safety"},"url":"https://www.0404.go.kr/"},{"title":{"ko":"주후쿠오카 대한민국 총영사관","en":"Consulate General of Korea in Fukuoka","ja":"Consulate General of Korea in Fukuoka"},"url":"https://overseas.mofa.go.kr/jp-fukuoka-ko/index.do"},{"title":{"ko":"일본정부관광국 Japan Safe Travel","en":"JNTO Japan Safe Travel","ja":"JNTO Japan Safe Travel"},"url":"https://www.japan.travel/ko/japan-safe-travel-information/"},{"title":{"ko":"후쿠오카시 외국인 방재 정보","en":"Fukuoka City disaster info for foreigners","ja":"Fukuoka City disaster info for foreigners"},"url":"https://www.city.fukuoka.lg.jp/bousai/bousaiforeigner_2_2_2.html"}],"safetyNote":{"ko":"2026년 7월 구마모토현 지진 이후 규슈 지역 시설 정보가 갱신되고 있습니다. 출발 전 외교부·JNTO 공지를 다시 확인합니다.","en":"After the July 2026 Kumamoto earthquake, Kyushu facility information is being updated. Re-check MOFA and JNTO before departure.","ja":"After the July 2026 Kumamoto earthquake, Kyushu facility information is being updated. Re-check MOFA and JNTO before departure."}},"prayer":{"common":[{"ko":"일본 교회와 재일한인 교회가 복음 안에서 든든히 서도록","en":"For churches in Japan and Korean-Japanese churches","ja":"For churches in Japan and Korean-Japanese churches"},{"ko":"만날 목회자·선교사·유학생과 좋은 만남이 이루어지도록","en":"For good meetings with pastors, missionaries and students","ja":"For good meetings with pastors, missionaries and students"},{"ko":"참가자의 건강·안전·재정이 채워지도록","en":"For health, safety and provision for participants","ja":"For health, safety and provision for participants"},{"ko":"이번 방문이 지속적인 동역으로 이어지도록","en":"That this visit becomes lasting partnership","ja":"That this visit becomes lasting partnership"}],"daily":[{"date":"2027-01-17","ref":"사도행전 1:8"},{"date":"2027-01-18","ref":"레위기 25:10"},{"date":"2027-01-19","ref":"에베소서 2:19-22"},{"date":"2027-01-20","ref":"마태복음 28:19-20"}],"support":{"ko":"선교 후원은 에코디선교회 기존 후원 안내(ekodi.kr/mission/give)를 따릅니다. 이 페이지에서는 결제를 받지 않습니다.","en":"Giving follows the existing EKODI Mission giving page. This page takes no payments.","ja":"Giving follows the existing EKODI Mission giving page. This page takes no payments."}},"records":{"journal":[],"reports":[],"note":{"ko":"여행 기간과 귀국 후 선교일지·사진·간증·회의록이 이곳에 쌓입니다.","en":"Journals, photos, testimonies and minutes will appear here during and after the trip.","ja":"Journals, photos, testimonies and minutes will appear here during and after the trip."}},"ai":{"roles":[{"agent":"central","label":{"ko":"중앙 AI","en":"Central AI","ja":"Central AI"},"duty":{"ko":"거버넌스·공통 기능·협업 조율","en":"Governance & coordination","ja":"Governance & coordination"}},{"agent":"mission","label":{"ko":"선교회 사이트 AI","en":"Mission site AI","ja":"Mission site AI"},"duty":{"ko":"기획·기관 조사·일정 제안","en":"Planning, research, schedule proposals","ja":"Planning, research, schedule proposals"}},{"agent":"church","label":{"ko":"교회 사이트 AI","en":"Church site AI","ja":"Church site AI"},"duty":{"ko":"예배·말씀·교육 연계","en":"Worship, word & training","ja":"Worship, word & training"}},{"agent":"travel","label":{"ko":"여행정보 에이전트","en":"Travel agent","ja":"Travel agent"},"duty":{"ko":"항공·숙박·교통 검증","en":"Verify flights, lodging, transport","ja":"Verify flights, lodging, transport"}},{"agent":"finance","label":{"ko":"회계 에이전트","en":"Finance agent","ja":"Finance agent"},"duty":{"ko":"예산 비교·결산 검토","en":"Budget & settlement review","ja":"Budget & settlement review"}},{"agent":"community","label":{"ko":"소통 에이전트","en":"Community agent","ja":"Community agent"},"duty":{"ko":"의견 요약·질문 분류","en":"Summarize feedback, sort questions","ja":"Summarize feedback, sort questions"}},{"agent":"safety","label":{"ko":"안전 에이전트","en":"Safety agent","ja":"Safety agent"},"duty":{"ko":"여행안전·준비사항 점검","en":"Safety & readiness checks","ja":"Safety & readiness checks"}},{"agent":"content","label":{"ko":"콘텐츠 에이전트","en":"Content agent","ja":"Content agent"},"duty":{"ko":"다국어 문서·보고서 작성","en":"Multilingual documents & reports","ja":"Multilingual documents & reports"}}],"principle":{"ko":"AI의 조사·제안, 관리자 승인, 실제 실행 결과를 구분해 기록하며, AI 제안을 결정으로 자동 확정하지 않습니다.","en":"AI research and proposals, admin approvals and real outcomes are recorded separately; AI never auto-confirms decisions.","ja":"AI research and proposals, admin approvals and real outcomes are recorded separately; AI never auto-confirms decisions."},"log":[{"at":"2026-12-13","kind":"research","agent":"travel","note":{"ko":"무안공항 폐쇄·퀸비틀 운항 중단·뉴카멜리아 운항 사실 조사(출처 첨부)","en":"Researched Muan closure, Queen Beetle suspension, New Camellia (sources attached)","ja":"Researched Muan closure, Queen Beetle suspension, New Camellia (sources attached)"},"approved":false},{"at":"2026-12-13","kind":"research","agent":"mission","note":{"ko":"현지 협력기관 7곳 초기 조사, 미검증 항목 확인필요 표시","en":"Initial research on 7 partners; unverified items flagged","ja":"Initial research on 7 partners; unverified items flagged"},"approved":false}]}}$seed$::jsonb))
  on conflict(workspace_tenant_id,activity_key) do nothing;
end $$;
