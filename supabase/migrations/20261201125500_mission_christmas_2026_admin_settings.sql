-- #10593. Reuse tenant-local Activity administration; no new administrative role.
-- Publication remains a distinct authorized operation after protected deployment.
create or replace function public.mission_christmas_2026_admin_settings(
  p_activity_key text,p_venue text,p_registration_open boolean
) returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare a public.activities%rowtype; updated public.activities%rowtype;
begin
  select x.* into a from public.activities x join public.tenants t on t.id=x.workspace_tenant_id
  where t.slug='ekodimission' and x.metadata->>'series_key'='2026-christmas'
  and x.activity_key=p_activity_key
  and x.activity_key ~ '^(261225-christmas-(worship|open-table|cooperation)|2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm))$'
  for update of x;
  if not found or not public.activity_is_workspace_operator(a.workspace_tenant_id) then raise exception 'ACTIVITY_ADMIN_FORBIDDEN'; end if;
  if a.activity_key<>'261225-christmas-cooperation' and (p_venue is null or length(trim(p_venue)) not between 1 and 200) then raise exception 'INVALID_VENUE'; end if;
  if coalesce(p_registration_open,false) and (a.status<>'published' or a.visibility<>'public' or a.starts_at<=now()) then raise exception 'CHRISTMAS_PUBLICATION_REQUIRED'; end if;
  update public.activities set venue=case when a.activity_key='261225-christmas-cooperation' then a.venue else trim(p_venue) end,
    registration_open=coalesce(p_registration_open,false),updated_at=now()
  where id=a.id returning * into updated;
  perform public.activity_record_participation_audit(a.id,null,'christmas_settings',to_jsonb(a),to_jsonb(updated),'admin');
  return jsonb_build_object('ok',true,'activity_key',updated.activity_key,'venue',updated.venue,'registration_open',updated.registration_open);
end;
$$;
revoke all on function public.mission_christmas_2026_admin_settings(text,text,boolean) from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_admin_settings(text,text,boolean) to authenticated;

-- Explicit series-level publication. Never invoked by migration or page load.
-- Publish all 17 records together; no partial live schedule or unrelated record edits.
create or replace function public.mission_christmas_2026_publish(p_confirm boolean)
returns jsonb language plpgsql security definer
set search_path=public,pg_temp as $$
declare tenant uuid; a public.activities%rowtype; updated public.activities%rowtype; n integer:=0;
begin
  select id into tenant from public.tenants where slug='ekodimission';
  if tenant is null or not public.activity_is_workspace_operator(tenant) then raise exception 'ACTIVITY_ADMIN_FORBIDDEN'; end if;
  if p_confirm is distinct from true then raise exception 'CHRISTMAS_CONFIRM_REQUIRED'; end if;
  for a in select * from public.activities where workspace_tenant_id=tenant
    and metadata->>'series_key'='2026-christmas'
    and activity_key ~ '^(261225-christmas-(worship|open-table|cooperation)|2612(18|19|20|21|22|23|24)-christmas-outreach-(am|pm))$'
    order by activity_key for update loop
    if a.status<>'draft' or a.visibility<>'private' or a.registration_open
      or a.starts_at is null or a.starts_at<=now()
      or (a.activity_key='261225-christmas-open-table' and a.capacity is distinct from 50)
      or (a.activity_key like '%-outreach-%' and a.capacity is distinct from 5)
      or (a.activity_key='261225-christmas-cooperation' and a.capacity is not null)
      or (a.activity_key<>'261225-christmas-cooperation' and length(trim(a.venue))=0)
      or a.metadata->>'fee_krw' is distinct from '0'
    then raise exception 'CHRISTMAS_SERIES_NOT_READY'; end if;
    update public.activities set status='published',visibility='public',registration_open=true,updated_at=now()
    where id=a.id returning * into updated;
    perform public.activity_record_participation_audit(a.id,null,'christmas_publish',to_jsonb(a),to_jsonb(updated),'admin');
    n:=n+1;
  end loop;
  if n<>17 then raise exception 'CHRISTMAS_SERIES_NOT_READY'; end if;
  return jsonb_build_object('ok',true,'published',n);
end;
$$;
revoke all on function public.mission_christmas_2026_publish(boolean) from public,anon,authenticated,service_role;
grant execute on function public.mission_christmas_2026_publish(boolean) to authenticated;

-- Keep this explicitly free series free even through legacy payment update paths.
create or replace function public.mission_christmas_2026_free_guard()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if exists(select 1 from public.activities a join public.tenants t on t.id=a.workspace_tenant_id
    where a.id=new.activity_id and t.slug='ekodimission' and a.metadata->>'series_key'='2026-christmas') then
    if coalesce(new.fee_amount,0)<>0 or coalesce(new.paid_amount,0)<>0 or new.payment_status in ('paid','refunded') then
      raise exception 'CHRISTMAS_FREE_EVENT';
    end if;
    new.payment_status:='exempt';
    new.paid_at:=null;
    new.payment_method:='';
    new.payment_note:='';
  end if;
  return new;
end;
$$;
revoke all on function public.mission_christmas_2026_free_guard() from public,anon,authenticated,service_role;
drop trigger if exists mission_christmas_2026_free_guard on public.activity_participations;
create trigger mission_christmas_2026_free_guard before insert or update on public.activity_participations
for each row execute function public.mission_christmas_2026_free_guard();
