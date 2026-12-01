import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('DEV repair is a minimal exact slice of existing canonical migrations',()=>{
 const sql=read('scripts/sql/mission-christmas-2026-dev-prerequisites.sql');
 const close=read('supabase/migrations/20260930162000_activity_event_close_archive.sql');
 const fee=read('supabase/migrations/20261002131500_mission_participant_payments_messaging.sql');
 assert.ok(sql.includes(close.slice(close.indexOf('create or replace function public.activity_registration_is_open'),close.indexOf('create or replace function public.activity_public_registration_status'))));
 assert.ok(sql.includes(fee.slice(fee.indexOf('alter table public.activity_participations'),fee.indexOf('create table if not exists public.activity_message_campaigns'))));
 assert.doesNotMatch(sql,/create table|activity_admin_message|activity_media_links|insert into public.activities/i);
 assert.match(sql,/CHRISTMAS_DEV_PARITY_STATE_CHANGED/);
});
test('repair guarded by exact development project, missing-only state and baseline proof',()=>{
 const script=read('scripts/deploy-mission-christmas-2026-schema.sh');
 assert.match(script,/if \[ "\$project" = lxcxwbdwwojjkgybbqii \] && jq -e/);
 assert.match(script,/\.payment_columns==0 and \.christmas_records==0/);
 assert.match(script,/\.payment_columns==6/);
 assert.match(script,/Baseline incomplete or partially installed/);
 assert.equal((script.match(/query scripts\/sql\/mission-christmas-2026-dev-prerequisites.sql false/g)||[]).length,1);
});
