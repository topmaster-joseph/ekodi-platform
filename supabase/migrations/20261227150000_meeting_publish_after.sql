-- MEETING-PUBLISH-AFTER-001 (2026-12-27 소유자 지시): 모임·행사 자료는 지난 지 1시간 뒤에는 모두 검토 완료로 보고 공개한다.
-- 당일 시작 1시간 전 자동 공개는 그대로 두고, 그때를 놓친 지난 모임(늦게 올린 자료 포함)까지 연다.
--  * 모임마다 한 번만 처리한다(auto_published_at). 그 뒤 관리자가 비공개로 돌리면 다시 열지 않는다.
--  * 지난 모임을 나중에 새로 적는 중인 기록은 만든 지 1시간이 지난 뒤에 연다. 본문과 제목이 모두 빈 기록은 열지 않는다.
create or replace function public.church_worship_auto_publish(p_now timestamptz default now())
returns integer language plpgsql volatile security definer set search_path=pg_catalog as $$
declare local_now timestamp := p_now at time zone 'Asia/Seoul'; opened integer;
begin
  with due as (
    select id, is_published was from public.church_worship_materials
     where service_type in ('sunday','saturday') and service_date<=local_now::date and auto_published_at is null
       and btrim(coalesce(title,'')||coalesce(scripture,''))<>''
       and ((service_date=local_now::date
             and local_now >= service_date::timestamp + make_interval(mins => public.church_worship_start_minutes(service_time)-60))
         or (local_now >= service_date::timestamp + make_interval(mins => public.church_worship_start_minutes(service_time)+60)
             and created_at <= p_now - interval '1 hour'))
     for update
  ), done as (
    update public.church_worship_materials m
       set is_published=true, auto_published_at=p_now,
           updated_at=case when due.was then m.updated_at else p_now end
      from due where m.id=due.id returning due.was
  )
  select count(*) filter (where not was) into opened from done;
  return opened;
end $$;
revoke all on function public.church_worship_auto_publish(timestamptz) from public,anon,authenticated,service_role;

-- 토·일이 아닌 날에도 지난 모임을 확인하도록 한 시간에 한 번 더한다.
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.unschedule(jobid) from cron.job where jobname='meeting-publish-after';
  perform cron.schedule('meeting-publish-after','7 * * * *','select public.church_worship_auto_publish()');
 end if;
end $$;
