// CHURCH-WORSHIP-AUTO-PUBLISH-001 (2026-12-26 소유자 지시): 교회 모임 자료는 당일 1시간 전 자동 공개, 관리자는 언제든 미리 공개.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const sql=readFileSync(new URL('../supabase/migrations/20261226110000_church_worship_auto_publish.sql',import.meta.url),'utf8');
const yml=readFileSync(new URL('../.github/workflows/deploy-church-worship-auto-publish.yml',import.meta.url),'utf8');

test('주일모임만, 한국시간 당일 시작 1시간 전부터 연다',()=>{
  assert.match(sql,/at time zone 'Asia\/Seoul'/);
  assert.match(sql,/service_type='sunday' and service_date=local_now::date/);
  assert.match(sql,/church_worship_start_minutes\(service_time\)-60/);
  assert.match(sql,/cron\.schedule\('church-worship-auto-publish','\*\/5 \* \* \* 0,6'/);
});
test('모임마다 한 번만 처리해 관리자의 비공개 전환을 되돌리지 않는다',()=>{
  assert.match(sql,/auto_published_at is null/);
  assert.match(sql,/set is_published=true, auto_published_at=p_now/);
});
test('외부에서 부를 수 없고 자료를 지우지 않는다',()=>{
  assert.match(sql,/revoke all on function public\.church_worship_auto_publish\(timestamptz\) from public,anon,authenticated,service_role;/);
  assert.doesNotMatch(sql,/\b(drop|delete|truncate|create policy|grant)\b/i);
  assert.match(sql,/btrim\(coalesce\(title,''\)\|\|coalesce\(scripture,''\)\)<>''/);
});
test('개발 확인 뒤 운영에 적용하고 공식 릴리스에서만 실행한다',()=>{
  assert.match(yml,/for ref in "\$STAGING_PROJECT_REF" "\$PRODUCTION_PROJECT_REF"/);
  assert.match(yml,/validate-ekodi-ai-change-orchestration\.mjs --release/);
});

// MISSION-SATURDAY-AUTO-PUBLISH-001 (2026-12-26 소유자 승인): 선교회 토요모임도 같은 규칙.
const sat=readFileSync(new URL('../supabase/migrations/20261226150000_mission_saturday_auto_publish.sql',import.meta.url),'utf8');
test('토요모임을 더하되 규칙은 그대로다',()=>{
  const body=s=>s.slice(s.indexOf('create or replace function public.church_worship_auto_publish'),s.indexOf('return opened;'));
  assert.equal(body(sat),body(sql).replace("service_type='sunday'","service_type in ('sunday','saturday')"));
  assert.match(sat,/revoke all on function public\.church_worship_auto_publish\(timestamptz\) from public,anon,authenticated,service_role;/);
  assert.match(sat,/'\*\/5 15-23 \* \* 5'/);
  assert.doesNotMatch(sat,/\b(drop|delete|truncate|create policy|grant)\b/i);
});

// MEETING-PUBLISH-AFTER-001 (2026-12-27 소유자 지시): 지난 지 1시간이 넘은 모임 자료는 모두 공개.
const after=readFileSync(new URL('../supabase/migrations/20261227150000_meeting_publish_after.sql',import.meta.url),'utf8');
test('지난 모임은 1시간 뒤 공개하고, 처리한 뒤 비공개로 돌린 자료는 다시 열지 않는다',()=>{
  assert.match(after,/service_date<=local_now::date and auto_published_at is null/);
  assert.match(after,/church_worship_start_minutes\(service_time\)\+60/);
  assert.match(after,/created_at <= p_now - interval '1 hour'/);
  assert.match(after,/cron\.schedule\('meeting-publish-after','7 \* \* \* \*'/);
  assert.match(after,/revoke all on function public\.church_worship_auto_publish\(timestamptz\) from public,anon,authenticated,service_role;/);
  assert.doesNotMatch(after,/\b(drop|delete|truncate|create policy|grant)\b/i);
  assert.match(yml,/MIGRATION: supabase\/migrations\/20261227150000_meeting_publish_after\.sql/);
});
