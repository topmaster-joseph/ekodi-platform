-- Points anomaly: activity-time points earned on many sites in one KST day
-- (#6739, owner approval 2026-12-08 "모두 승인"). Detection only; no awards
-- or balances change. Super admins see findings in the governance panel.
alter table public.ekodi_point_anomalies drop constraint if exists ekodi_point_anomalies_kind_check;
alter table public.ekodi_point_anomalies add constraint ekodi_point_anomalies_kind_check
  check (kind in ('burst','cap_streak','referral_cluster','shared_evidence',
    'claim_rejections','ledger_drift','audit_chain','multi_site_active'));

create or replace function ekodi_points_private.run_anomaly_detectors()
returns integer language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare
  v_new integer := 0;
  v_day text := to_char(now() at time zone 'Asia/Seoul','YYYYMMDD');
  v_today timestamptz := ekodi_points_private.kst_day_start();
  r record;
  v_broken bigint;
begin
  -- Site daily cap reached on 3 consecutive KST days.
  for r in
    with daily as (
      select l.site_id,l.user_id,((l.created_at at time zone 'Asia/Seoul')::date) d,sum(l.amount) s
      from public.ekodi_point_ledger l
      where l.event_kind='earn' and l.created_at>=v_today-interval '3 days'
      group by 1,2,3)
    select d.site_id,d.user_id,count(*) days from daily d
      join public.ekodi_point_sites s on s.site_id=d.site_id
     where d.s>=s.daily_cap and s.daily_cap>0 group by 1,2 having count(*)>=3
  loop
    if ekodi_points_private.flag_anomaly('cap_streak','warning',r.site_id,r.user_id,
       jsonb_build_object('cap_days_in_window',r.days),'cap_streak:'||r.site_id||':'||r.user_id::text||':'||v_day)
    then v_new:=v_new+1; end if;
  end loop;
  -- Activity time earned on many sites in one KST day (owner 2026-12-08:
  -- watch the 50 P per-site cap being farmed across sites/tabs).
  for r in
    select l.user_id,count(distinct l.site_id) sites,sum(l.amount) total
      from public.ekodi_point_ledger l
      where l.event_kind='earn' and l.rule_id='active' and l.created_at>=v_today
      group by l.user_id having count(distinct l.site_id)>=4
  loop
    if ekodi_points_private.flag_anomaly('multi_site_active',
       case when r.sites>=8 then 'critical' else 'warning' end,null,r.user_id,
       jsonb_build_object('active_sites_today',r.sites,'active_points_today',r.total),
       'multi_site_active:'||r.user_id::text||':'||v_day)
    then v_new:=v_new+1; end if;
  end loop;

  -- Referral clusters: 3+ rewards for one inviter in one KST day.
  for r in select site_id,inviter_person_id,count(*) n from public.ekodi_point_referral_rewards
      where credited_at>=v_today group by 1,2 having count(*)>=3
  loop
    if ekodi_points_private.flag_anomaly('referral_cluster','warning',r.site_id,r.inviter_person_id,
       jsonb_build_object('rewards_today',r.n),'referral_cluster:'||r.site_id||':'||r.inviter_person_id::text||':'||v_day)
    then v_new:=v_new+1; end if;
  end loop;
  -- Repeated rejected claims (3+ in 7 days).
  for r in select site_id,person_id,count(*) n from public.ekodi_point_evidence_claims
      where status='rejected' and decided_at>=now()-interval '7 days' group by 1,2 having count(*)>=3
  loop
    if ekodi_points_private.flag_anomaly('claim_rejections','info',r.site_id,r.person_id,
       jsonb_build_object('rejected_7d',r.n),'claim_rejections:'||r.site_id||':'||r.person_id::text||':'||v_day)
    then v_new:=v_new+1; end if;
  end loop;
  -- Integrity: ledger/wallet drift and audit chain.
  for r in select site_id,user_id,difference from ekodi_points_private.wallet_reconciliation() loop
    if ekodi_points_private.flag_anomaly('ledger_drift','critical',r.site_id,r.user_id,
       jsonb_build_object('difference',r.difference),'ledger_drift:'||r.site_id||':'||r.user_id::text||':'||v_day)
    then v_new:=v_new+1; end if;
  end loop;
  v_broken := ekodi_points_private.admin_audit_verify();
  if v_broken is not null then
    if ekodi_points_private.flag_anomaly('audit_chain','critical',null,null,
       jsonb_build_object('broken_at_seq',v_broken),'audit_chain:'||v_broken::text)
    then v_new:=v_new+1; end if;
  end if;
  return v_new;
end;
$$;
