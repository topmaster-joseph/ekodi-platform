-- DEV ONLY. Exact prerequisites extracted from existing canonical migrations.
-- No media, messaging, data backfill, or production schema repair.
begin;
do $guard$
begin
 if to_regprocedure('public.activity_registration_is_open(public.activities)') is not null
 or to_regprocedure('public.activity_block_closed_public_registration()') is not null
 or exists(select 1 from pg_trigger where tgrelid='public.activity_participations'::regclass and tgname='activity_public_registration_close_guard')
 or exists(select 1 from information_schema.columns where table_schema='public' and table_name='activity_participations' and column_name in ('fee_amount','payment_status','paid_amount','paid_at','payment_method','payment_note'))
 then raise exception 'CHRISTMAS_DEV_PARITY_STATE_CHANGED'; end if;
end;
$guard$;
create or replace function public.activity_registration_is_open(p_activity public.activities)
returns boolean
language sql
stable
set search_path=public,pg_temp
as $$
  select p_activity.status='published'
    and p_activity.visibility='public'
    and p_activity.registration_open
    and (p_activity.ends_at is null or p_activity.ends_at>now());
$$;
revoke all on function public.activity_registration_is_open(public.activities) from public;

create or replace function public.activity_block_closed_public_registration()
returns trigger
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare v_activity public.activities%rowtype;
begin
  if new.source_channel in ('admin','import') then return new; end if;
  select * into v_activity from public.activities where id=new.activity_id;
  if not found or not public.activity_registration_is_open(v_activity) then
    raise exception 'APPLICATION_CLOSED';
  end if;
  return new;
end;
$$;
revoke all on function public.activity_block_closed_public_registration() from public;

drop trigger if exists activity_public_registration_close_guard on public.activity_participations;
create trigger activity_public_registration_close_guard
before insert or update on public.activity_participations
for each row execute function public.activity_block_closed_public_registration();

alter table public.activity_participations
  add column if not exists fee_amount integer not null default 0 check (fee_amount >= 0),
  add column if not exists payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','paid','exempt','refunded')),
  add column if not exists paid_amount integer not null default 0 check (paid_amount >= 0),
  add column if not exists paid_at timestamptz,
  add column if not exists payment_method text not null default '',
  add column if not exists payment_note text not null default '';


commit;
