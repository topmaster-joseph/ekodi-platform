-- #10593. Guard the existing canonical participation ledger for Christmas only.
-- AFTER row trigger checks the actual final upsert/update status, not the proposed
-- INSERT row. The parent-row write serializes capacity changes across entry paths
-- and forces concurrent repeatable-read writers to retry rather than oversubscribe.
-- No access grants, no new tables, no public registration activation.
create or replace function public.activity_christmas_2026_capacity_guard()
returns trigger
language plpgsql
security definer
set search_path=public,pg_temp
as $$
declare
  v_limit integer;
  v_capacity integer;
  v_used bigint;
begin
  if new.status not in ('applied','confirmed','attended') then return new; end if;
  if tg_op='UPDATE' then
    if old.activity_id=new.activity_id
       and old.status in ('applied','confirmed','attended')
       and old.party_size>=new.party_size then return new; end if;
  end if;
  select case
    when a.activity_key='261225-christmas-open-table' then 50
    when a.activity_key ~ '^2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm)$' then 5
    else null end
  into v_limit
  from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
  where a.id=new.activity_id and t.slug='ekodimission'
    and a.metadata->>'series_key'='2026-christmas';
  if v_limit is null then return new; end if;

  -- Serialize all capacity-increasing writers for this activity. The no-op update
  -- is deliberately a write, not only a row lock, for higher isolation levels.
  update public.activities
     set updated_at=updated_at
   where id=new.activity_id
   returning capacity into v_capacity;
  if not found then raise exception 'ACTIVITY_NOT_FOUND'; end if;
  v_limit:=least(v_limit,coalesce(v_capacity,v_limit));
  select coalesce(sum(p.party_size),0) into v_used
    from public.activity_participations p
   where p.activity_id=new.activity_id
     and p.status in ('applied','confirmed','attended');
  if v_used>v_limit then
    raise exception using errcode='P0001', message='CHRISTMAS_CAPACITY_EXCEEDED';
  end if;
  return new;
end;
$$;
revoke all on function public.activity_christmas_2026_capacity_guard() from public,anon,authenticated,service_role;

drop trigger if exists activity_christmas_2026_capacity_guard on public.activity_participations;
create trigger activity_christmas_2026_capacity_guard
after insert or update on public.activity_participations
for each row execute function public.activity_christmas_2026_capacity_guard();
