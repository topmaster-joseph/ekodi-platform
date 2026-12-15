import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildApplicationPush, describeKind, runOnlineApplicationPushWatch } from '../online-application-push-watch.js';

// 2026-12-15 회장 요청: 모든 온라인 신청 → 휴대폰 알림(건수만, 개인정보 제외)
const VAPID_ENV = { NOTIFICATION_VAPID_PUBLIC_KEY: 'pub', NOTIFICATION_VAPID_PRIVATE_JWK: JSON.stringify({ kty: 'EC', crv: 'P-256' }),
  POINTS_SUPABASE_URL: 'https://renzehysxirjilvdxacv.supabase.co/', POINTS_SERVICE_ROLE_KEY: 'sb_secret_x', POINTS_SOURCE_ENV: 'production' };
function fakeDb() {
  const state = { cursor: null };
  return { state, prepare(sql) { return { _sql: sql, _args: [], bind(...a) { this._args = a; return this; },
    async run() { if (/INSERT INTO operator_application_push_cursor/.test(this._sql)) state.cursor = this._args[0];
      else if (/SET checked_until=\?/.test(this._sql)) state.cursor = this._args[0]; return {}; },
    async first() { return state.cursor ? { checked_until: state.cursor } : null; } }; } };
}

test('labels and message never carry personal data', () => {
  assert.equal(describeKind('cgma_assembly').label, '총회 참가신청');
  assert.equal(describeKind('access:cgma').label, '회원 신청 · 청계면상인회');
  assert.equal(describeKind('access:<script>').label, '회원 신청 · script');
  const one = buildApplicationPush([{ kind: 'cgma_assembly', count: 2 }]);
  assert.equal(one.title, '새 총회 참가신청 2건');
  assert.match(one.targetPath, /^\/cgma\/programs\/assembly\/2026\//);
  const many = buildApplicationPush([{ kind: 'cgma_assembly', count: 1 }, { kind: 'access:cgma', count: 3 }]);
  assert.equal(many.title, '새 온라인 신청 4건');
  assert.equal(many.body, '총회 참가신청 1건\n회원 신청 · 청계면상인회 3건');
  assert.equal(many.targetPath, '/cgma/admin');
  assert.equal(buildApplicationPush([]), null);
  assert.equal(buildApplicationPush([{ kind: 'cgma_ai_edu', count: 0 }]), null);
});

test('first run only records a starting point; next run alerts new applications in the window once', async () => {
  const db = fakeDb(); const env = { ...VAPID_ENV, DB: db };
  const calls = []; const pushes = [];
  const transport = async (url, init) => { calls.push({ url, body: JSON.parse(init.body), headers: init.headers }); return { ok: true, json: async () => [{ kind: 'cgma_assembly', count: 1, latest: 'x' }] }; };
  const send = async (_env, push) => { pushes.push(push); return { ok: true, sent: 1 }; };
  const first = await runOnlineApplicationPushWatch(env, { now: Date.parse('2026-12-15T07:00:00Z'), transport, send });
  assert.deepEqual(first, { initialized: true }); assert.equal(calls.length, 0); assert.equal(pushes.length, 0);
  const second = await runOnlineApplicationPushWatch(env, { now: Date.parse('2026-12-15T07:10:00Z'), transport, send });
  assert.equal(second.notified, 1); assert.equal(pushes[0].title, '새 총회 참가신청 1건');
  assert.equal(calls[0].url, 'https://renzehysxirjilvdxacv.supabase.co/rest/v1/rpc/ekodi_operator_online_applications');
  assert.deepEqual(calls[0].body, { p_since: '2026-12-15T07:00:00.000Z', p_until: '2026-12-15T07:10:00.000Z' });
  assert.equal(calls[0].headers.apikey, 'sb_secret_x'); assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(db.state.cursor, '2026-12-15T07:10:00.000Z');
});

test('a failed lookup keeps the window so nothing is missed; disabled and unconfigured skip', async () => {
  const db = fakeDb(); db.state.cursor = '2026-12-15T07:00:00.000Z';
  const r = await runOnlineApplicationPushWatch({ ...VAPID_ENV, DB: db }, { now: Date.parse('2026-12-15T07:10:00Z'), transport: async () => ({ ok: false, status: 500 }), send: async () => { throw Error('no'); } });
  assert.equal(r.ok, false); assert.equal(db.state.cursor, '2026-12-15T07:00:00.000Z');
  assert.deepEqual(await runOnlineApplicationPushWatch({ ...VAPID_ENV, DB: db, OPERATOR_APPLICATION_PUSH_ENABLED: 'false' }), { skipped: 'disabled' });
  assert.deepEqual(await runOnlineApplicationPushWatch({ DB: db }), { skipped: 'not-ready' });
  assert.deepEqual(await runOnlineApplicationPushWatch({ ...VAPID_ENV, DB: db, POINTS_SUPABASE_URL: 'https://evil.example/' }), { skipped: 'source-unavailable' });
});

test('SQL returns counts only, service-role only, excludes on-site and imported entries; cron wires the watch', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261215160000_operator_online_application_alerts.sql', import.meta.url), 'utf8');
  assert.match(sql, /revoke all on function public\.ekodi_operator_online_applications\(timestamptz,timestamptz\) from public, anon, authenticated;/);
  assert.match(sql, /grant execute on function public\.ekodi_operator_online_applications\(timestamptz,timestamptz\) to service_role;/);
  assert.match(sql, /jsonb_build_object\('kind',kind,'count',n,'latest',latest\)/);
  assert.doesNotMatch(sql.split('\n').filter(l => !l.trim().startsWith('--')).join('\n'), /\b(email|contact_phone|phone|name|store_name|shop_name|business_name)\b\s*(,|as|\))/);
  assert.match(sql, /coalesce\(e\.value->>'checkin',''\)<>'qr'/); assert.match(sql, /coalesce\(c\.intake_source,''\)<>'import'/);
  const worker = readFileSync(new URL('../mission-control-entry-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /runOnlineApplicationPushWatch\(env/);
});
