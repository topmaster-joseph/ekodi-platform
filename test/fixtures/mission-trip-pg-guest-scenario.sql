-- Guest application proof (runs after the main scenario: capacity 12, 11 seats used).
\set ON_ERROR_STOP 1
create function pg_temp.expect_error(p_sql text,p_code text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if position(p_code in sqlerrm)>0 then return; end if;
    raise exception 'expected % but got %',p_code,sqlerrm;
  end;
  raise exception 'expected % but statement succeeded: %',p_code,p_sql;
end $$;
grant execute on function pg_temp.expect_error(text,text) to anon,authenticated;
create temp table before_people as select count(*) n from public.people;
set role anon;
select set_config('test.uid','',false),set_config('test.operator','',false);
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-fukuoka','{"name":"박비회","phone":"010-7777-8888"}')$q$,'PRIVACY_CONSENT_REQUIRED');
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-fukuoka','{"name":"","phone":"010-7777-8888","consent":true}')$q$,'NAME_REQUIRED');
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-fukuoka','{"name":"박비회","phone":"","consent":true}')$q$,'PHONE_INVALID');
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-fukuoka','{"name":"박비회","phone":"----------","consent":true}')$q$,'PHONE_INVALID');
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-osaka','{"name":"박비회","phone":"010-7777-8888","consent":true}')$q$,'TRIP_NOT_FOUND');
select pg_temp.expect_error($q$select public.mission_trip_apply('2027-fukuoka','{"name":"박비회","phone":"010-7777-8888","consent":true}')$q$,'permission denied');
do $$ declare first jsonb; again jsonb; member jsonb; begin
  first:=public.mission_trip_guest_apply('2027-fukuoka','{"name":"박비회","phone":"010-7777-8888","consent":true}');
  again:=public.mission_trip_guest_apply('2027-fukuoka','{"name":"다른이름","phone":"+82 10 7777 8888","consent":true}');
  member:=public.mission_trip_guest_apply('2027-fukuoka','{"name":"다른이름","phone":"01012345678","consent":true}');
  if first is distinct from again or first is distinct from member then raise exception 'response reveals an existing application'; end if;
  perform public.mission_trip_guest_apply('2027-fukuoka','{"name":"정대기","phone":"010-9999-0000","companions":1,"consent":true}');
end $$;
reset role;
do $$ begin
  if (select count(*) from public.activity_participations where source_ref='mission_trip_guest')<>2 then raise exception 'duplicate phone created a second application'; end if;
  if (select string_agg(d.applicant_name||':'||p.status,',' order by p.submitted_at,p.status) from public.activity_participations p join public.mission_trip_application_details d on d.participation_id=p.id where p.source_ref='mission_trip_guest') not in ('박비회:applied,정대기:waitlist') then raise exception 'guest status wrong'; end if;
  if (select count(*) from public.people)<>(select n+2 from before_people) then raise exception 'people changed unexpectedly'; end if;
  if (select applicant_name from public.mission_trip_application_details where phone='010-1234-5678')<>'홍길동' then raise exception 'guest changed a member application'; end if;
end $$;
set role authenticated;
select set_config('test.uid','00000000-0000-0000-0000-00000000000a',false);
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-fukuoka','{"name":"홍길동","phone":"010-5555-6666","consent":true}')$q$,'permission denied');
reset role;
set role anon;
select set_config('test.uid','',false);
do $$ begin for i in 1..18 loop perform public.mission_trip_guest_apply('2027-fukuoka',jsonb_build_object('name','반복신청','phone','010-3000-'||lpad(i::text,4,'0'),'consent',true)); end loop; end $$;
select pg_temp.expect_error($q$select public.mission_trip_guest_apply('2027-fukuoka','{"name":"초과신청","phone":"010-4000-0001","consent":true}')$q$,'GUEST_RATE_LIMIT');
reset role;
select 'GUEST_OK';
