-- 2026-12-10 EKODI 동행: 행사·모임 대상 나이(전 연령 0 / 만 19세 이상 19). 소유자 승인 후 운영 DB에 적용함.
-- 참가비가 있고 대상이 만 19세 이상인 행사·모임만 본인인증을 요구한다(singles-api social.ts).
-- Additive: 기존 행사는 기본값 19(만 19세 이상)로 유지된다.
alter table public.singles_events add column if not exists min_age smallint not null default 19;
alter table public.singles_events drop constraint if exists singles_events_min_age_check;
alter table public.singles_events add constraint singles_events_min_age_check check (min_age in (0,19));
