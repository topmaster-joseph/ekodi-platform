-- DEV only; all fixture writes, including temporary permissions, roll back.
do $test$
declare uid uuid; base jsonb; actual jsonb; rid uuid:=gen_random_uuid(); entry jsonb; other uuid;
begin
 begin
  perform set_config('request.jwt.claim.sub','',true);
  perform set_config('request.jwt.claims','{}',true);
  begin
   perform public.volunteer_finance_command('ekodimission','261205-coal-delivery','list','{}');
   raise exception 'anonymous access was allowed';
  exception when insufficient_privilege then null; end;
  select id into uid from auth.users order by created_at limit 1;
  if uid is null then raise exception 'DEV test requires an existing auth fixture'; end if;
  insert into public.volunteer_site_admin_grants(user_id,role,status,source) values(uid,'site_admin','active','dev-rollback-fixture')
   on conflict(user_id) do update set status='active';
  perform set_config('request.jwt.claim.sub',uid::text,true);
  base:=public.volunteer_finance_command('ekodimission','261205-coal-delivery','list','{}');
  if base->>'configured' is distinct from 'true' then raise exception 'scope not configured'; end if;
  actual:=public.volunteer_finance_command('ekodimission','261205-coal-delivery','add',jsonb_build_object('requestId',rid,'date','2026-12-05','type','expense','category','transport','amount',1000,'description','DEV rollback fixture','evidence','fixture'));
  if (actual->>'expense')::bigint<>(base->>'expense')::bigint+1000 then raise exception 'expense mismatch'; end if;
  actual:=public.volunteer_finance_command('ekodimission','261205-coal-delivery','add',jsonb_build_object('requestId',rid,'date','2026-12-05','type','expense','category','transport','amount',1000,'description','DEV rollback fixture'));
  if (actual->>'expense')::bigint<>(base->>'expense')::bigint+1000 then raise exception 'duplicate request'; end if;
  select v into entry from jsonb_array_elements(actual->'entries') v where v->>'description'='DEV rollback fixture' limit 1;
  actual:=public.volunteer_finance_command('ekodimission','261205-coal-delivery','edit',entry||jsonb_build_object('amount',2000));
  if (actual->>'expense')::bigint<>(base->>'expense')::bigint+2000 then raise exception 'edit mismatch'; end if;
  actual:=public.volunteer_finance_command('ekodimission','261205-coal-delivery','cancel',jsonb_build_object('id',entry->>'id','revision',2));
  if (actual->>'expense')::bigint<>(base->>'expense')::bigint then raise exception 'cancel mismatch'; end if;
  actual:=public.volunteer_finance_command('ekodimission','261205-coal-delivery','plan',jsonb_build_object('income',5000,'expense',3000));
  if actual->>'plannedIncome'<>'5000' or actual->>'plannedExpense'<>'3000' then raise exception 'plan mismatch'; end if;
  if (actual->>'income')::bigint-(actual->>'expense')::bigint<>(actual->>'balance')::bigint then raise exception 'balance mismatch'; end if;
  begin
   perform public.volunteer_finance_command('ekodimission','other-activity','list','{}');
   raise exception 'cross activity allowed';
  exception when insufficient_privilege then null; end;
  raise sqlstate 'P0099' using message='fixture rollback successful';
 exception when sqlstate 'P0099' then null;
 end;
end $test$;
select true as fixture_rolled_back;
