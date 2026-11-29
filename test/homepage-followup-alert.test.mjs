import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { homepageFollowupStage, runHomepageFollowupAlerts } from '../homepage-followup-alert.js';

function fakeDb() {
  const rows = new Set();
  return { rows, prepare(sql) { return { bind(...args) { this.args = args; return this; },
    async run() { if (sql.startsWith('INSERT')) rows.add(this.args[0]); return {}; },
    async first() { return rows.has(this.args[0]) ? { hit: 1 } : null; } }; } };
}
const env = (db) => ({ MY_SUPABASE_URL: 'https://x.supabase.co', MY_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x', DB: db });
const queue = (items) => async (url, init) => {
  assert.equal(url, 'https://x.supabase.co/rest/v1/rpc/homepage_followup_queue');
  assert.equal(init.method, 'POST');
  return new Response(JSON.stringify(items), { status: 200 });
};
// 금 2026-11-27 10:00 KST 접수 → 첫 답변 기한 월 11-30 18:00 KST
const ITEM = { ref: '0123456789abcdef', created_at: '2026-11-27T01:00:00Z', status: 'received' };

test('stage follows the sales plan deadlines (next business day 18:00 KST, +3d, +7d)', () => {
  assert.equal(homepageFollowupStage(ITEM, Date.parse('2026-11-30T08:59:00Z')), null);
  assert.equal(homepageFollowupStage(ITEM, Date.parse('2026-11-30T09:01:00Z')), 'first-response');
  assert.equal(homepageFollowupStage(ITEM, Date.parse('2026-12-03T09:01:00Z')), 'followup-3d');
  assert.equal(homepageFollowupStage(ITEM, Date.parse('2026-12-07T09:01:00Z')), 'followup-7d');
  assert.equal(homepageFollowupStage({ ...ITEM, status: 'published' }, Date.parse('2026-12-07T09:01:00Z')), null);
});

test('alerts once per request stage, without personal data, linking to the admin page', async () => {
  const db = fakeDb(); const sent = [];
  const notify = async (_env, notice) => { sent.push(notice); return { ok: true }; };
  const now = Date.parse('2026-11-30T09:10:00Z');
  const first = await runHomepageFollowupAlerts(env(db), { now, transport: queue([ITEM]), notify });
  assert.deepEqual(first, { ok: true, alerted: 1, open: 1 });
  assert.equal(sent[0].source, 'homepage');
  assert.equal(sent[0].link, 'https://ekodi.kr/homepage/admin');
  assert.match(sent[0].lines[0], /첫 답변 기한 경과 1건/);
  assert.doesNotMatch(JSON.stringify(sent[0]), /@|010-/);
  const again = await runHomepageFollowupAlerts(env(db), { now: now + 600000, transport: queue([ITEM]), notify });
  assert.equal(again.alerted, 0);
  assert.equal(sent.length, 1);
});

test('failed notification is retried next cycle; bad refs and disabled flag are ignored', async () => {
  const db = fakeDb(); let calls = 0;
  const now = Date.parse('2026-11-30T09:10:00Z');
  const failing = await runHomepageFollowupAlerts(env(db), { now, transport: queue([ITEM, { ref: 'bad', created_at: ITEM.created_at, status: 'received' }]), notify: async () => { calls++; return { ok: false, code: 'NO_OPERATOR_CHANNEL' }; } });
  assert.equal(failing.ok, false); assert.equal(failing.pending, 1); assert.equal(db.rows.size, 0);
  const off = await runHomepageFollowupAlerts({ ...env(db), HOMEPAGE_FOLLOWUP_ALERTS_ENABLED: 'false' }, { now, transport: queue([ITEM]), notify: async () => { calls++; return { ok: true }; } });
  assert.equal(off.skipped, 'disabled'); assert.equal(calls, 1);
});

test('queue function exposes no personal columns and is registered for deployment', async () => {
  const sql = await readFile(new URL('../supabase/migrations/20261129170000_homepage_followup_queue.sql', import.meta.url), 'utf8');
  const body = sql.slice(sql.indexOf('as $$'), sql.lastIndexOf('$$'));
  for (const column of ['display_name', 'email', 'phone', 'contact_name', 'message', 'monthly_estimate']) assert.equal(body.includes(column), false, column);
  const deploy = await readFile(new URL('../.github/workflows/deploy-space.yml', import.meta.url), 'utf8');
  assert.match(deploy, /apply_migration "supabase\/migrations\/20261129170000_homepage_followup_queue\.sql"/);
});
