-- CHURCH-WORSHIP-AUTO-PUBLISH-001 (2026-12-26 소유자 지시): 에코디교회 모임 자료는 당일 시작 1시간 전에 자동으로 공개한다.
-- 관리자는 언제든지 미리 공개할 수 있다(기존 is_published 그대로 사용, 화면·권한 변경 없음).
--  * 대상: 주일모임(service_type='sunday')의 주보·PPT·말씀나눔. 토요모임은 에코디선교회 소속이라 포함하지 않는다.
--  * 한 모임에 한 번만 처리한다(auto_published_at). 그 뒤 관리자가 비공개로 돌리면 다시 열지 않는다.
--  * 본문과 제목이 모두 비어 있는 기록은 열지 않는다.
alter table public.church_worship_materials add column if not exists auto_published_at timestamptz;
comment on column public.church_worship_materials.auto_published_at is '당일 1시간 전 자동 공개를 처리한 시각(모임마다 한 번)';

-- '일요일 오전 11시', '오후 3시 30분', '11:00' → 하루의 분. 읽을 수 없으면 정기 시간인 오전 11시.
create or replace function public.church_worship_start_minutes(p_time text)
returns integer language sql immutable set search_path=pg_catalog as $$
  with t as (select regexp_match(coalesce(p_time,''),'(\d{1,2})\s*(?::|시)\s*(\d{1,2})?') m),
  v as (select m[1]::int h, coalesce(m[2],'0')::int mi from t)
  select coalesce((select case when h>23 or mi>59 then null
    when p_time ~ '오후|(^|\s)[Pp][Mm]' and h<12 then (h+12)*60+mi
    when p_time ~ '오전' and h=12 then mi
    else h*60+mi end from v),660);
$$;

create or replace function public.church_worship_auto_publish(p_now timestamptz default now())
returns integer language plpgsql volatile security definer set search_path=pg_catalog as $$
declare local_now timestamp := p_now at time zone 'Asia/Seoul'; opened integer;
begin
  with due as (
    select id, is_published was from public.church_worship_materials
     where service_type='sunday' and service_date=local_now::date and auto_published_at is null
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
revoke all on function public.church_worship_start_minutes(text) from public,anon,authenticated,service_role;
revoke all on function public.church_worship_auto_publish(timestamptz) from public,anon,authenticated,service_role;

-- pg_cron이 있는 환경(운영)에서만 등록. 한국시간 주일은 UTC 토·일에 걸친다.
do $$ begin
 if exists(select 1 from pg_extension where extname='pg_cron') then
  perform cron.unschedule(jobid) from cron.job where jobname='church-worship-auto-publish';
  perform cron.schedule('church-worship-auto-publish','*/5 * * * 0,6','select public.church_worship_auto_publish()');
 end if;
end $$;
