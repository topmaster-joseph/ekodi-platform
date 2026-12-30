-- MISSION-TRIP-HOST-001 (소유자 지시 2026-12-30): 2027 후쿠오카 선교여행은 에코디선교회 단독 주관. 에코디교회 공동주관 표시를 한 번만 해제한다.
-- 변경이력에 남기며, 이후 운영자가 화면에서 공동주관을 다시 추가하면 건드리지 않는다. 신청자·회계 자료에는 영향이 없다.
with target as (
  select a.id,c.tenant_id,c.role from public.mission_trip_cohosts c
  join public.activities a on a.id=c.activity_id join public.tenants h on h.id=a.workspace_tenant_id and h.slug='ekodimission'
  where a.metadata->>'series_key'='mission-trip' and a.metadata->>'trip_slug'='2027-fukuoka' and c.tenant_id=public.travel_org_tenant('ekodichurch')
    and not exists(select 1 from public.mission_trip_audit l where l.activity_id=a.id and l.action='cohost_mission_only')
),
released as (
  delete from public.mission_trip_cohosts c using target x where c.activity_id=x.id and c.tenant_id=x.tenant_id returning c.activity_id
)
insert into public.mission_trip_audit(activity_id,action,summary,before_value,after_value)
select x.id,'cohost_mission_only','에코디선교회 단독 주관: 에코디교회 공동주관 해제',jsonb_build_object('org','ekodichurch','role',x.role),jsonb_build_object('org','ekodichurch','active',false)
from target x join released r on r.activity_id=x.id;
