import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=read('supabase/migrations/20261213030000_presence_qr_checkin.sql');
const edge=read('supabase/functions/presence-attendance-api/index.ts');
const workflow=read('.github/workflows/deploy-presence.yml');
const operator=read('presence/operator.js');

test('QR is additive: no new presence table, every session gets a token automatically',()=>{
  assert.doesNotMatch(sql,/create table/i);
  assert.match(sql,/add column if not exists qr_token text/);
  assert.match(sql,/create trigger presence_sessions_issue_qr before insert on presence_private\.sessions/);
  assert.match(sql,/presence_sessions_qr_token[\s\S]*where qr_token is not null/);
});

test('check-in demands a valid open session, its current token, time window and a confirmed email',()=>{
  assert.match(sql,/p_token !~ '\^\[0-9a-f\]\{40\}\$'/);
  assert.match(sql,/s\.qr_token<>p_token/);
  assert.match(sql,/s\.status<>'open'/);
  assert.match(sql,/interval '3 hours'[\s\S]*interval '12 hours'/);
  assert.match(sql,/v_confirmed is null/);
  assert.match(sql,/where tenant_id=v_tenant and id=p_session/,'session lookup is tenant-scoped');
});

test('a QR never invents identity: only roster matches attend, others wait for a human',()=>{
  for(const source of ['presence_registry','church_roster','tenant_member','site_access'])assert.ok(sql.includes(`'${source}'`),source);
  assert.match(sql,/insert into presence_private\.observations\(tenant_id,session_id,origin,provisional_label,claimant_id\)\s*values\(v_tenant,s\.id,'qr'/);
  assert.match(sql,/on conflict \(tenant_id,session_id,claimant_id\) where claimant_id is not null do nothing/);
  assert.match(sql,/verification_method[\s\S]*'qr',p_actor/);
  assert.match(sql,/v_person_status='withdrawn'/);
  assert.match(sql,/pg_advisory_xact_lock/);
});

test('QR attendance is not a point award',()=>{
  assert.doesNotMatch(sql,/award_activity\(|award_verified_attendance\(/);
});

test('service-role only RPCs; staff console re-checks staff authority',()=>{
  assert.match(sql,/revoke all on function public\.presence_qr_admin\(text,uuid,uuid,boolean\) from public,anon,authenticated/);
  assert.match(sql,/revoke all on function public\.presence_qr_check_in\(text,uuid,uuid,text\) from public,anon,authenticated/);
  const admin=sql.slice(sql.indexOf('function public.presence_qr_admin'),sql.indexOf('function public.presence_qr_check_in'));
  assert.match(admin,/presence_staff_allowed\(v_tenant,p_actor\)/);
  assert.equal((sql.match(/coalesce\(auth\.jwt\(\)->>'role',''\) <> 'service_role'/g)||[]).length,2);
});

test('edge function validates QR input and only reflects fixed QR error codes',()=>{
  assert.match(edge,/body\.action==='qr_check_in'\|\|body\.action==='rotate_qr'/);
  assert.match(edge,/QR_TOKEN_RE = \/\^\[0-9a-f\]\{40\}\$\//);
  assert.match(edge,/name='presence_qr_check_in'/);
  assert.match(edge,/new Set\(\['qr_invalid','qr_session_not_open','qr_outside_window','identity_required'\]\)/);
  assert.match(edge,/if\(!actor\) return reply\(\{error:'AUTH_REQUIRED'\},401,origin\)/);
});

test('guarded Presence release applies the QR migration after the base migrations, staging first',()=>{
  const loops=workflow.match(/for migration in [^;]+;/g)||[];
  assert.equal(loops.length,2);
  for(const loop of loops)assert.match(loop,/presence_api_functions\.sql supabase\/migrations\/20261213030000_presence_qr_checkin\.sql supabase\/migrations\/20261213120000_presence_qr_approval\.sql supabase\/migrations\/20261213150000_presence_participation_overview\.sql supabase\/migrations\/20261219130000_presence_worship_checkin\.sql supabase\/migrations\/20261220090000_presence_attendance_manage\.sql supabase\/migrations\/20261225130000_presence_checkin_window_6h\.sql supabase\/migrations\/20261226010000_presence_superadmin_manage\.sql supabase\/migrations\/20261226030000_superadmin_participation_all\.sql;/);
  assert.match(workflow,/test\/presence-qr-checkin\.test\.mjs/);
});

test('operator console links every meeting to its QR screen',()=>{
  assert.match(operator,/data-qr-console href="\/checkin\/manage"/);
  assert.match(operator,/\/checkin\/manage\?site=\$\{tenant==='ekodi-church'\?'church':'mission'\}/);
  assert.equal(operator,read('space/ekodimission-presence-operator.js'));
});
