import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildHomepageInsights, runHomepageWeeklyReport, homepageWeekKey, isHomepageReportHour } from '../homepage-insights.js';
import { ekodiBizHomepageServiceHtml } from '../ekodibiz-homepage-service-page.js';

const mon9 = Date.parse('2026-12-14T00:20:00Z'); // 월 09:20 KST

test('report hour and week key follow Korean time', () => {
  assert.equal(isHomepageReportHour(mon9), true);
  assert.equal(isHomepageReportHour(Date.parse('2026-12-14T02:00:00Z')), false);
  assert.equal(homepageWeekKey(mon9), '2026-12-14');
  assert.equal(homepageWeekKey(Date.parse('2026-12-20T14:00:00Z')), '2026-12-14'); // 일 23시
});

test('insights compare with last week and turn signals into owned suggestions', () => {
  const cur = { requests: 4, subscribe: 1, consult: 3, by_segment: { church: 3, business: 1 }, waiting_publish: 2, published_total: 5, published_new: 1, sites_without_photo: 2, median_hours_to_publish: 90 };
  const r = buildHomepageInsights(cur, { requests: 10 });
  assert.match(r.lines[0], /신청 4건 \(지난주보다 -6\)/);
  assert.match(r.lines[2], /교회 3/);
  const ids = r.actions.map((a) => a.id);
  assert.ok(ids.includes('publish-waiting'));
  assert.ok(ids.includes('low-subscribe'));
  assert.ok(r.actions.length <= 4);
  for (const a of r.actions) assert.ok(['operator', 'site-ai'].includes(a.owner));
  assert.deepEqual(buildHomepageInsights({ requests: 0 }).actions.map((a) => a.id), ['no-requests']);
});

function fakeDb() {
  const rows = new Map();
  return { rows, prepare(sql) { const st = { args: [], bind(...a) { st.args = a; return st; },
    async run() { if (/INSERT OR REPLACE/.test(sql)) rows.set(st.args[0], { week: st.args[0], metrics: st.args[1] }); return {}; },
    async first() { if (/WHERE week = \?/.test(sql)) return rows.get(st.args[0]) || null; if (/week < \?/.test(sql)) { const ks = [...rows.keys()].filter((k) => k < st.args[0]).sort(); return ks.length ? rows.get(ks.at(-1)) : null; } return null; } }; return st; } };
}

test('weekly report sends once per week, learns from the stored previous week, and never leaks PII', async () => {
  const DB = fakeDb();
  DB.rows.set('2026-12-07', { week: '2026-12-07', metrics: JSON.stringify({ requests: 2 }) });
  const sent = [];
  const env = { MY_SUPABASE_URL: 'https://x.supabase.co', MY_SUPABASE_PUBLISHABLE_KEY: 'pk', DB };
  const transport = async (url, init) => { assert.match(url, /rpc\/homepage_insights$/); assert.equal(JSON.parse(init.body).p_days, 7); return new Response(JSON.stringify({ requests: 5, subscribe: 3, consult: 2, by_segment: { church: 2 } })); };
  const notify = async (_e, notice) => { sent.push(notice); return { ok: true }; };
  const r1 = await runHomepageWeeklyReport(env, { now: mon9, transport, notify });
  assert.equal(r1.ok, true); assert.equal(sent.length, 1);
  assert.match(sent[0].lines[0], /지난주보다 \+3/);
  assert.equal(sent[0].link, 'https://ekodi.kr/homepage/admin');
  const r2 = await runHomepageWeeklyReport(env, { now: mon9 + 60000, transport, notify });
  assert.equal(r2.skipped, 'already-reported'); assert.equal(sent.length, 1);
  assert.equal((await runHomepageWeeklyReport(env, { now: Date.parse('2026-12-15T00:20:00Z'), transport, notify })).skipped, 'not-report-hour');
});

test('insights RPC returns aggregates only', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261211010000_homepage_insights.sql', import.meta.url), 'utf8');
  for (const pii of ['email', 'phone', 'display_name', 'message', 'contact_name']) assert.ok(!new RegExp(`'${pii}'|r\\.${pii}`).test(sql), pii);
  assert.match(sql, /security definer/);
});

test('every inline script on the homepage service page parses', () => {
  const html = ekodiBizHomepageServiceHtml();
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 1);
  for (const sc of scripts) assert.doesNotThrow(() => new Function(sc));
  assert.match(html, /data-hp-tell="1"/);
});

test('photo count uses the real media table (homepage_sites has no hero column)', () => {
  const sql = readFileSync(new URL('../supabase/migrations/20261211010000_homepage_insights.sql', import.meta.url), 'utf8');
  assert.ok(!/\bhero is null\b/.test(sql));
  assert.match(sql, /from public\.homepage_site_media m where m\.slug = hs\.slug/);
});
