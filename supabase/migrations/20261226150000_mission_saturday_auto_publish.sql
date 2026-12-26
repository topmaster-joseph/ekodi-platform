-- MISSION-SATURDAY-AUTO-PUBLISH-001 (2026-12-26 소유자 승인): 에코디선교회 토요모임도 당일 시작 1시간 전에 자동 공개한다.
-- CHURCH-WORSHIP-AUTO-PUBLISH-001 함수의 대상에 토요모임만 더한다. 나머지 규칙(모임마다 한 번, 빈 기록 제외, 미리 공개 가능)은 같다.
create or replace function public.church_worship_auto_publish(p_now timestamptz default now())
returns integer language plpgsql volatile security definer set search_path=pg_catalog as $$
declare local_now timestamp := p_now at time zone 'Asia/Seoul'; opened integer;
begin
  with due as (
    select id, is_published was from public.church_worship_materials
     where service_type in ('sunday','saturday') and service_date=local_now::date and auto_published_at is null
       and btrim(coalesce(title,'')||coalesce(scripture,''))<>''
       and local_now >= service_date::timestamp + make_interval(mins => public.church_worship_start_minutes(service_time)-60)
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

-- 한국시간 토요일 0시~9시는 UTC 금요일이라 기존 토·일 예약이 돌지 않는다. 이른 아침 모임도 제시간에 열리도록 그 시간만 더한다.
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.unschedule(jobid) from cron.job where jobname='mission-saturday-auto-publish-early';
  perform cron.schedule('mission-saturday-auto-publish-early','*/5 15-23 * * 5','select public.church_worship_auto_publish()');
 end if;
end $$;
