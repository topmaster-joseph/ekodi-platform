-- Permission and data-integrity scenario for the mission trip module (runs after stub + migration).
\set ON_ERROR_STOP 1
insert into auth.users values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b'),('00000000-0000-0000-0000-00000000000c'),('00000000-0000-0000-0000-0000000000ff');
insert into public.people(id,display_name) values ('10000000-0000-0000-0000-00000000000a','홍길동'),('10000000-0000-0000-0000-00000000000b','김영희'),('10000000-0000-0000-0000-00000000000c','이철수'),('10000000-0000-0000-0000-0000000000ff','운영자');
insert into public.login_identities(person_id,auth_user_id) select p,u from (values ('10000000-0000-0000-0000-00000000000a'::uuid,'00000000-0000-0000-0000-00000000000a'::uuid),('10000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-00000000000b'),('10000000-0000-0000-0000-00000000000c','00000000-0000-0000-0000-00000000000c'),('10000000-0000-0000-0000-0000000000ff','00000000-0000-0000-0000-0000000000ff')) v(p,u);

create function pg_temp.expect_error(p_sql text,p_code text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if position(p_code in sqlerrm)>0 then return; end if;
    raise exception 'expected % but got %',p_code,sqlerrm;
  end;
  raise exception 'expected % but statement succeeded: %',p_code,p_sql;
end $$;
grant execute on function pg_temp.expect_error(text,text) to anon,authenticated;

-- anonymous visitor
set role anon;
select set_config('test.uid','',false);
do $$ begin
  if (public.mission_trip_public_snapshot('2027-fukuoka')->>'ok')::boolean is not true then raise exception 'anon snapshot failed'; end if;
  if (public.mission_trip_public_snapshot('does-not-exist')->>'ok')::boolean then raise exception 'unknown slug visible'; end if;
end $$;
select pg_temp.expect_error($q$select public.mission_trip_my_state('2027-fukuoka')$q$,'permission denied');
select pg_temp.expect_error($q$select public.mission_trip_admin_state('2027-fukuoka')$q$,'permission denied');
reset role;

-- member A
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false),set_config('test.operator','',false);
select public.mission_trip_set_interest('2027-fukuoka','want','기대됩니다');
select public.mission_trip_vote('2027-fukuoka','duration',array['3n4d']);
select public.mission_trip_vote('2027-fukuoka','partners',array['korean_church','student_support']);
select pg_temp.expect_error($q$select public.mission_trip_vote('2027-fukuoka','duration',array['2n3d','3n4d'])$q$,'POLL_SINGLE_CHOICE');
select pg_temp.expect_error($q$select public.mission_trip_vote('2027-fukuoka','duration',array['hack'])$q$,'POLL_OPTION_INVALID');
select pg_temp.expect_error($q$select public.mission_trip_submit_post('2027-fukuoka','notice','','회원이 공지 작성')$q$,'POST_KIND_INVALID');
select public.mission_trip_submit_post('2027-fukuoka','opinion','tab:schedule','2일차 일정이 빡빡해 보입니다');
select pg_temp.expect_error($q$select public.mission_trip_apply('2027-fukuoka','{"name":"홍길동","phone":"010-1234-5678"}'::jsonb)$q$,'PRIVACY_CONSENT_REQUIRED');
select pg_temp.expect_error($q$select public.mission_trip_apply('2027-fukuoka','{"name":"홍길동","phone":"abc","consent":true}'::jsonb)$q$,'PHONE_INVALID');
select public.mission_trip_apply('2027-fukuoka','{"name":"홍길동","phone":"010-1234-5678","email":"a@example.com","church":"에코디교회","type":"participant","room":"twin","consent":true}'::jsonb);
select public.mission_trip_apply('2027-fukuoka','{"name":"홍길동","phone":"010-1234-5678","consent":true,"diet":"없음"}'::jsonb);
select pg_temp.expect_error($q$select public.mission_trip_admin_state('2027-fukuoka')$q$,'MISSION_TRIP_FORBIDDEN');
select pg_temp.expect_error($q$select public.mission_trip_admin_create('new-trip','새 여행')$q$,'MISSION_TRIP_FORBIDDEN');
do $$ declare s jsonb:=public.mission_trip_my_state('2027-fukuoka'); begin
  if s->'application'->>'status'<>'applied' or s->'interest'->>'level'<>'want' or s->'votes'->'partners'->>0<>'korean_church' then raise exception 'my_state wrong %',s; end if;
  if (s->>'operator')::boolean then raise exception 'member flagged operator'; end if;
end $$;

-- members B (party 6) and C (party 4 → exceeds capacity 10 → waitlist)
select set_config('test.uid','00000000-0000-0000-0000-00000000000b',false);
select public.mission_trip_apply('2027-fukuoka','{"name":"김영희","phone":"010-2222-3333","companions":5,"consent":true}'::jsonb);
select set_config('test.uid','00000000-0000-0000-0000-00000000000c',false);
do $$ declare r jsonb:=public.mission_trip_apply('2027-fukuoka','{"name":"이철수","phone":"010-4444-5555","companions":3,"consent":true}'::jsonb); begin
  if r->'application'->>'status'<>'waitlist' then raise exception 'capacity not enforced %',r; end if; end $$;

-- operator
select set_config('test.uid','00000000-0000-0000-0000-0000000000ff',false),set_config('test.operator','on',false);
do $$ declare s jsonb:=public.mission_trip_admin_state('2027-fukuoka'); app uuid; post uuid; begin
  if jsonb_array_length(s->'applications')<>3 then raise exception 'expected 3 applications, got %',jsonb_array_length(s->'applications'); end if;
  if not (s->'applications')::text like '%010-1234-5678%' then raise exception 'operator cannot see contact'; end if;
  select (x->>'id')::uuid into app from jsonb_array_elements(s->'applications') x where x->>'name'='이철수';
  perform public.mission_trip_admin_set_application('2027-fukuoka',app,'confirmed');
  select (x->>'id')::uuid into post from jsonb_array_elements(s->'posts') x limit 1;
  perform public.mission_trip_admin_moderate_post('2027-fukuoka',post,'reviewing',null,true);
  perform public.mission_trip_submit_post('2027-fukuoka','question','',  '공식 답변입니다',post);
  perform public.mission_trip_submit_post('2027-fukuoka','notice','','12월 25일까지 의견을 받습니다');
end $$;
select pg_temp.expect_error($q$select public.mission_trip_admin_update_plan('2027-fukuoka','{}'::jsonb,99)$q$,'PLAN_REVISION_CONFLICT');
do $$ declare s jsonb:=public.mission_trip_admin_state('2027-fukuoka'); r jsonb; begin
  r:=public.mission_trip_admin_update_plan('2027-fukuoka',jsonb_set(s->'plan','{basic,capacity}','12'),1,'정원 12명으로 조정','{"ledger":[{"memo":"비공개"}]}'::jsonb);
  if (r->>'revision')::int<>2 then raise exception 'revision not bumped'; end if;
end $$;
select public.mission_trip_admin_create('2027-osaka','2027 오사카 선교여행','2027-fukuoka','2027-07-01','2027-07-04',8,'JP','오사카','international');
select pg_temp.expect_error($q$select public.mission_trip_admin_create('2027-osaka','중복')$q$,'TRIP_SLUG_TAKEN');
select pg_temp.expect_error($q$select public.mission_trip_admin_create('Bad Slug!','잘못')$q$,'TRIP_SLUG_INVALID');
reset role;

-- public view after all of the above
set role anon;
select set_config('test.uid','',false),set_config('test.operator','',false);
do $$ declare s jsonb:=public.mission_trip_public_snapshot('2027-fukuoka'); l jsonb:=public.mission_trip_public_list(); begin
  if s::text like '%010-%' or s::text like '%a@example.com%' or s::text like '%비공개%' or s::text like '%홍길동%' then raise exception 'private data leaked in public snapshot'; end if;
  if (s->'stats'->>'applications')::int<>3 or (s->'stats'->>'waitlist')::int<>0 or (s->'stats'->>'confirmed')::int<>1 then raise exception 'stats wrong %',s->'stats'; end if;
  if s->'stats'->'votes'->'partners'->>'korean_church'<>'1' then raise exception 'vote tally wrong'; end if;
  if (s->>'capacity')::int<>12 or (s->>'revision')::int<>2 then raise exception 'plan update not visible'; end if;
  if jsonb_array_length(s->'posts')<>3 or not (s->'posts')::text like '%홍○○%' then raise exception 'posts wrong %',s->'posts'; end if;
  if (public.mission_trip_public_snapshot('2027-osaka')->>'ok')::boolean or jsonb_array_length(l->'trips')<>1 then raise exception 'draft trip visible'; end if;
end $$;
reset role;
select 'SCENARIO_OK';
