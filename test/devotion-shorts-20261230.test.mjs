import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { autopostContentEligible, cancelExpiredShorts, runOwnedTenantAutopostCycle } from '../owned-tenant-autopost-loop.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const MIGRATIONS = ['0016_membership_billing.sql','0026_marketing_publication_queue.sql','0027_marketing_publication_entitlements.sql','0055_channel_automation_core.sql'];
function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE marketing_store_workspaces(store_id TEXT,tenant_slug TEXT);CREATE TABLE ai_agent_actions(id INTEGER PRIMARY KEY)');
  for (const file of MIGRATIONS) db.exec(read(`migrations/${file}`));
  const wrap = (sql, args = []) => ({ bind: (...next) => wrap(sql, next), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => { const r = db.prepare(sql).run(...args); return { meta: { last_row_id: Number(r.lastInsertRowid), changes: Number(r.changes) } }; } });
  return { raw: db, prepare: sql => wrap(sql) };
}
const kst = (offset = 0) => new Date(Date.now() + 9 * 3600000 + offset * 86400000).toISOString().slice(0, 10);
function seed(DB) {
  const at = new Date().toISOString();
  DB.raw.prepare(`INSERT INTO marketing_publish_channels(subject_type,subject_key,provider,channel_type,display_name,external_account_id,credential_ref,status,config_json,created_at,updated_at) VALUES('tenant','ekodi-church','youtube','channel','에코디교회','UC1','','active','{}',?,?)`).run(at, at);
}
async function cycle(DB) {
  const day = kst(), original = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, json: async () => ({ items: [{ site: 'ekodi-church', key: `ekodi-church-devotion-${day}`, title: 't', caption: 'c', linkUrl: `https://ekodi.kr/bible/devotion/${day}`, createdAt: new Date().toISOString(),
    assetUrl: `https://raw.githubusercontent.com/topmaster-joseph/ekodi-platform/media/shorts/ekodi-church/${day}.mp4` }] }) });
  try { return (await runOwnedTenantAutopostCycle({ DB })).results.find(r => r.subjectKey === 'ekodi-church'); } finally { globalThis.fetch = original; }
}

test('the real plan triggers refused church shorts until the internal entitlement exists', async () => {
  const DB = d1(); seed(DB);
  const before = await cycle(DB);
  assert.equal(before.state, 'queue_failed'); assert.match(before.error, /MARKETING_PLAN/);
  await cycle(DB);
  assert.equal(DB.raw.prepare("SELECT count(*) n FROM marketing_publication_audit WHERE action='owned_tenant_autopost_failed'").get().n, 1, '실패 기록은 하루 한 번');
  DB.raw.exec(read('migrations/202612300100_devotion_shorts_entitlement.sql'));
  assert.equal((await cycle(DB)).state, 'queued');
  assert.equal(DB.raw.prepare("SELECT count(*) n FROM marketing_publication_jobs WHERE status='scheduled'").get().n, 1);
});

test('entitlement never overrides a paid plan and touches only church and mission', () => {
  const DB = d1();
  DB.raw.exec("INSERT INTO service_subscriptions(subject_type,subject_key,site,plan_id,status,provider,created_at,updated_at) VALUES('tenant','ekodi-church','marketing','pro','active','toss','x','x')");
  DB.raw.exec(read('migrations/202612300100_devotion_shorts_entitlement.sql'));
  assert.deepEqual(DB.raw.prepare('SELECT subject_key k,plan_id p FROM service_subscriptions ORDER BY 1').all().map(r => `${r.k}:${r.p}`), ['ekodi-church:pro', 'ekodimission:auto']);
});

test('only today\'s automatic short is eligible; human-approved ones keep the 3-day rule', () => {
  const row = (state, day) => ({ approval_state: state, created_at: new Date().toISOString(), content_json: JSON.stringify({ autopostEligible: true, shortsKey: `ekodi-church-devotion-${day}` }) });
  assert.equal(autopostContentEligible(row('auto_approved', kst())), true);
  assert.equal(autopostContentEligible(row('auto_approved', kst(-1))), false);
  assert.equal(autopostContentEligible(row('approved', kst(-1))), true);
});

test('a waiting short from an earlier day is cancelled so it cannot block today', async () => {
  const DB = d1(); seed(DB); DB.raw.exec(read('migrations/202612300100_devotion_shorts_entitlement.sql'));
  await cycle(DB);
  const subject = { subjectType: 'tenant', subjectKey: 'ekodi-church' }, status = () => DB.raw.prepare('SELECT status FROM marketing_publication_jobs').get().status;
  await cancelExpiredShorts({ DB }, subject); assert.equal(status(), 'scheduled');
  await cancelExpiredShorts({ DB }, subject, Date.now() + 86400000); assert.equal(status(), 'cancelled');
});

test('factory renders the devotion with the portrait and the scenes add up to 30 seconds', () => {
  const workflow = read('.github/workflows/ekodi-shorts-factory.yml'), source = read('scripts/ekodi-shorts/render_devotion.py');
  assert.match(workflow, /--portrait education\/study\/live\/img\/instructor\.jpg/);
  for (const dir of ['config/common-scripture', 'config/devotional-activities', 'education/study/live/img']) assert.ok(workflow.includes(`            ${dir}\n`), dir);
  const scenes = [...source.match(/SCENES = \((.*)\)\n/)[1].matchAll(/\('(\w+)', ([\d.]+), ([\d.]+)\)/g)];
  assert.equal(scenes[0][1], 'intro'); assert.equal(scenes.at(-1)[1], 'outro'); assert.equal(scenes.at(-1)[3], '30');
  scenes.slice(1).forEach((s, i) => assert.equal(s[2], scenes[i][3]));
});

test('live highlights are exempt from the same-day rule and expiry', async () => {
  const content = { autopostEligible: true, shortsKey: `live-ekodi-church-${kst(-1)}`, liveHighlight: true };
  assert.equal(autopostContentEligible({ approval_state: 'auto_approved', created_at: new Date().toISOString(), content_json: JSON.stringify(content) }), true);
  const DB = d1(); seed(DB); DB.raw.exec(read('migrations/202612300100_devotion_shorts_entitlement.sql')); await cycle(DB);
  DB.raw.prepare('UPDATE marketing_content_items SET content_json=?').run(JSON.stringify(content));
  await cancelExpiredShorts({ DB }, { subjectType: 'tenant', subjectKey: 'ekodi-church' }, Date.now() + 86400000);
  assert.equal(DB.raw.prepare('SELECT status FROM marketing_publication_jobs').get().status, 'scheduled');
});
