do $test$
declare s public.volunteer_finance_scope%rowtype; person uuid; pledge uuid; uid uuid; baseline bigint; balance_before bigint; expense_before bigint;
begin
 begin
 select x.* into strict s from public.volunteer_finance_scope x join public.activities a on a.id=x.activity_id where a.activity_key='261205-coal-delivery';
 select income_total,closing_balance,expense_total into baseline,balance_before,expense_before from public.organization_finance_reports where id=s.report_id;
 select id into strict uid from auth.users order by created_at limit 1;
 insert into public.volunteer_site_admin_grants(user_id,role,status,source) values(uid,'site_admin','active','dev-rollback-fixture') on conflict(user_id) do update set status='active';
 perform set_config('request.jwt.claim.sub',uid::text,true);
 insert into public.people(display_name) values('DEV rollback reconciliation fixture') returning id into person;
 insert into public.volunteer_pledges(activity_id,person_id,bricks,amount_krw) values(s.activity_id,person,10,13000) returning id into pledge;
 if not exists(select 1 from public.organization_finance_reports where id=s.report_id and income_total=baseline and closing_balance=balance_before) then raise exception 'pending affected report';end if;
 perform public.volunteer_pledge_admin_confirm(pledge);
 if not exists(select 1 from public.organization_finance_reports where id=s.report_id and income_total=baseline+13000 and expense_total=expense_before and closing_balance=balance_before+13000) then raise exception 'confirmed report mismatch';end if;
 perform public.volunteer_pledge_admin_confirm(pledge);
 if not exists(select 1 from public.organization_finance_reports where id=s.report_id and income_total=baseline+13000 and closing_balance=balance_before+13000) then raise exception 'repeat confirmation counted twice';end if;
 raise sqlstate 'P0099' using message='fixture rollback successful';
 exception when sqlstate 'P0099' then null;
 end;
end $test$;
select true as report_sync_fixture_rolled_back;
