-- EKODI / My EKODI 문자 트리거 1단계 (MY-SMS-BRIDGE-001)
-- Rules (owner instruction 2026-12-09):
--  * Opt-in only: a person issues their own phone token; nothing is collected without it.
--  * Tokens are shown once and stored only as SHA-256 hashes; max 3 active phones per person.
--  * Messages are visible only to their owner, kept 30 days, and the owner can erase them at any time.
--  * OTP digits are masked before storage (worker) and again here (defense in depth).
--  * No outbound sending exists in this phase.
create table if not exists public.my_sms_bridge_devices (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  label text not null default '내 휴대폰' check (char_length(btrim(label)) between 1 and 40),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz,
  revoked_at timestamptz
);
create index if not exists my_sms_bridge_devices_owner_idx on public.my_sms_bridge_devices (owner_id);
alter table public.my_sms_bridge_devices enable row level security;
revoke all on public.my_sms_bridge_devices from anon, authenticated, service_role;

create table if not exists public.my_sms_bridge_messages (
  id bigint generated always as identity primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  device_id uuid references public.my_sms_bridge_devices(id) on delete set null,
  sender text not null default '알수없음' check (char_length(sender) <= 40),
  body text not null check (char_length(body) between 1 and 2000),
  category text not null default 'other' check (category in ('otp','smishing_suspect','payment','delivery','schedule','ad','other')),
  otp_masked boolean not null default false,
  dedupe_key text not null check (dedupe_key ~ '^[a-f0-9]{64}$'),
  received_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (owner_id, dedupe_key)
);
create index if not exists my_sms_bridge_messages_owner_received_idx on public.my_sms_bridge_messages (owner_id, received_at desc);
create index if not exists my_sms_bridge_messages_device_created_idx on public.my_sms_bridge_messages (device_id, created_at desc);
alter table public.my_sms_bridge_messages enable row level security;
revoke all on public.my_sms_bridge_messages from anon, authenticated, service_role;

-- Phone → EKODI ingest. Called by the My EKODI worker with the publishable key; the phone token is the only authority.
create or replace function public.my_sms_bridge_ingest(
  p_token text, p_sender text, p_body text, p_category text,
  p_otp_masked boolean, p_received_at timestamptz, p_dedupe_key text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare dev public.my_sms_bridge_devices; v_body text; v_masked boolean:=coalesce(p_otp_masked,false); v_id bigint;
begin
  if p_token is null or p_token !~ '^eksms_[a-f0-9]{48}$' then return jsonb_build_object('ok',false,'error','invalid_token'); end if;
  select * into dev from public.my_sms_bridge_devices
    where token_hash=encode(extensions.digest(p_token,'sha256'),'hex') and revoked_at is null;
  if not found then return jsonb_build_object('ok',false,'error','invalid_token'); end if;
  v_body:=left(btrim(coalesce(p_body,'')),2000);
  if v_body='' then return jsonb_build_object('ok',false,'error','empty_message'); end if;
  if p_dedupe_key is null or p_dedupe_key !~ '^[a-f0-9]{64}$' then return jsonb_build_object('ok',false,'error','invalid_dedupe_key'); end if;
  if v_body ~* '(인증|본인\s*확인|승인\s*번호|보안\s*코드|비밀\s*번호|OTP|verification|passcode)' then
    if v_body ~ '(^|[^0-9])[0-9]{4,8}(?![0-9]|\s*원)' then v_masked:=true; end if;
    v_body:=regexp_replace(v_body,'(^|[^0-9])[0-9]{4,8}(?![0-9]|\s*원)','\1****','g');
  end if;
  if (select count(*) from public.my_sms_bridge_messages m
      where m.device_id=dev.id and m.created_at>now()-interval '1 hour')>=300 then
    return jsonb_build_object('ok',false,'error','rate_limited');
  end if;
  delete from public.my_sms_bridge_messages where owner_id=dev.owner_id and received_at<now()-interval '30 days';
  update public.my_sms_bridge_devices set last_seen_at=now() where id=dev.id;
  insert into public.my_sms_bridge_messages(owner_id,device_id,sender,body,category,otp_masked,dedupe_key,received_at)
    values(dev.owner_id,dev.id,left(coalesce(nullif(btrim(p_sender),''),'알수없음'),40),v_body,
      case when p_category in ('otp','smishing_suspect','payment','delivery','schedule','ad','other') then p_category else 'other' end,
      v_masked,p_dedupe_key,
      case when p_received_at is null or p_received_at<now()-interval '7 days' or p_received_at>now()+interval '5 minutes' then now() else p_received_at end)
    on conflict (owner_id,dedupe_key) do nothing
    returning id into v_id;
  return jsonb_build_object('ok',true,'duplicate',v_id is null);
end $$;

-- Issue a phone token for the signed-in person. The plain token is returned once and never stored.
create or replace function public.my_sms_bridge_issue_device(p_label text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); v_token text; v_id uuid; v_label text;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  if (select count(*) from public.my_sms_bridge_devices where owner_id=uid and revoked_at is null)>=3 then
    return jsonb_build_object('ok',false,'error','device_limit');
  end if;
  v_label:=left(coalesce(nullif(btrim(p_label),''),'내 휴대폰'),40);
  v_token:='eksms_'||encode(extensions.gen_random_bytes(24),'hex');
  insert into public.my_sms_bridge_devices(owner_id,label,token_hash)
    values(uid,v_label,encode(extensions.digest(v_token,'sha256'),'hex')) returning id into v_id;
  return jsonb_build_object('ok',true,'device_id',v_id,'label',v_label,'token',v_token);
end $$;

create or replace function public.my_sms_bridge_revoke_device(p_device_id uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); n int;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  update public.my_sms_bridge_devices set revoked_at=now() where id=p_device_id and owner_id=uid and revoked_at is null;
  get diagnostics n=row_count;
  return jsonb_build_object('ok',n=1);
end $$;

create or replace function public.my_sms_bridge_status()
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid());
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  return jsonb_build_object('ok',true,'retention_days',30,
    'devices',coalesce((select jsonb_agg(jsonb_build_object('id',d.id,'label',d.label,'created_at',d.created_at,
        'last_seen_at',d.last_seen_at,'active',d.revoked_at is null) order by d.created_at desc)
      from public.my_sms_bridge_devices d where d.owner_id=uid),'[]'::jsonb),
    'message_count',(select count(*) from public.my_sms_bridge_messages m where m.owner_id=uid and m.received_at>=now()-interval '30 days'),
    'last_received_at',(select max(m.received_at) from public.my_sms_bridge_messages m where m.owner_id=uid));
end $$;

create or replace function public.my_sms_bridge_inbox(p_limit int default 100, p_category text default null)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); lim int:=least(greatest(coalesce(p_limit,100),1),200);
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  return jsonb_build_object('ok',true,'messages',coalesce((select jsonb_agg(row_to_json(x)::jsonb) from (
      select m.id,m.sender,m.body,m.category,m.otp_masked,m.received_at
      from public.my_sms_bridge_messages m
      where m.owner_id=uid and m.received_at>=now()-interval '30 days'
        and (p_category is null or m.category=p_category)
      order by m.received_at desc, m.id desc limit lim) x),'[]'::jsonb));
end $$;

-- The owner can erase every stored message at any time.
create or replace function public.my_sms_bridge_purge()
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare uid uuid:=(select auth.uid()); n int;
begin
  if uid is null then raise exception 'LOGIN_REQUIRED' using errcode='28000'; end if;
  delete from public.my_sms_bridge_messages where owner_id=uid;
  get diagnostics n=row_count;
  return jsonb_build_object('ok',true,'deleted',n);
end $$;

revoke all on function public.my_sms_bridge_ingest(text,text,text,text,boolean,timestamptz,text) from public, anon, authenticated, service_role;
grant execute on function public.my_sms_bridge_ingest(text,text,text,text,boolean,timestamptz,text) to anon, authenticated;
revoke all on function public.my_sms_bridge_issue_device(text) from public, anon, authenticated, service_role;
grant execute on function public.my_sms_bridge_issue_device(text) to authenticated;
revoke all on function public.my_sms_bridge_revoke_device(uuid) from public, anon, authenticated, service_role;
grant execute on function public.my_sms_bridge_revoke_device(uuid) to authenticated;
revoke all on function public.my_sms_bridge_status() from public, anon, authenticated, service_role;
grant execute on function public.my_sms_bridge_status() to authenticated;
revoke all on function public.my_sms_bridge_inbox(int,text) from public, anon, authenticated, service_role;
grant execute on function public.my_sms_bridge_inbox(int,text) to authenticated;
revoke all on function public.my_sms_bridge_purge() from public, anon, authenticated, service_role;
grant execute on function public.my_sms_bridge_purge() to authenticated;
