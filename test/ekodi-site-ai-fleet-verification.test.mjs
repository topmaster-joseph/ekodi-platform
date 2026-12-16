import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { projectSiteAiFleet, verifySiteAiFleet, siteAiStatusLine } from '../ekodi-site-ai-fleet-readonly.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind:(...next) => stmt(sql, next),
    first:async () => db.prepare(sql).get(...args) ?? null,
    all:async () => ({ results:db.prepare(sql).all(...args) }),
  });
  db.exec(`CREATE TABLE customer_tenants(id INTEGER PRIMARY KEY, slug TEXT, status TEXT);
    CREATE TABLE customer_access_grants(tenant_id INTEGER, email TEXT, role TEXT, enabled INTEGER);
    CREATE TABLE site_ai_site_policy(site_key TEXT PRIMARY KEY, enabled INTEGER, reason TEXT);
    CREATE TABLE site_ai_proposals(id TEXT, site_key TEXT, provider TEXT, status TEXT, created_at TEXT);
    CREATE TABLE site_ai_change_requests(id TEXT, site_key TEXT, verdict TEXT, created_at TEXT);
    CREATE TABLE site_ai_activity_log(id TEXT, site_key TEXT, created_at TEXT);`);
  return { raw:db, prepare:sql => stmt(sql) };
}
const site = (id, path) => ({ id, name:id, class:'workspace_user_site', canonicalUrl:`https://ekodi.kr/${path}` });
const registry = { existingWorkspaceSites:[site('ekodi-church','ekodichurch'), site('cgma','cgma'), site('pizzamaru','pizzamaru'), site('mnubiz','mnubiz'), site('ghost','ghost')] };

test('every site gets a verified status and a one-line detail instead of a blanket "unverified"', async () => {
  const DB = d1();
  const now = new Date().toISOString();
  DB.raw.exec(`INSERT INTO customer_tenants VALUES (1,'ekodi-church','active'),(2,'cgma','active'),(3,'pizzamaru','active'),(4,'mnubiz','active');
    INSERT INTO customer_access_grants VALUES (1,'a@x','senior_pastor',1),(2,'b@x','tenant_admin',1),(3,'c@x','member',1),(4,'d@x','owner',1);
    INSERT INTO site_ai_site_policy VALUES ('mnubiz',0,'점검');`);
  DB.raw.prepare('INSERT INTO site_ai_proposals VALUES (?,?,?,?,?)').run('sai_1', 'ekodi-church', 'openai-api', 'applied', now);
  DB.raw.prepare('INSERT INTO site_ai_change_requests VALUES (?,?,?,?)').run('scr_1', 'ekodi-church', 'approved', now);
  const fleet = await verifySiteAiFleet({ DB }, projectSiteAiFleet(registry, [], { ledgerAvailable:true }));
  const by = Object.fromEntries(fleet.entries.map(e => [e.siteId, e]));
  assert.equal(by['ekodi-church'].siteAiStatus, 'active');
  assert.equal(by['ekodi-church'].siteAiRunningVerified, true);
  assert.match(by['ekodi-church'].siteAiVerification.line, /관리자 1명 · AI 실행 \d{4}-\d{2}-\d{2}\(openai-api\) · 30일 제안 1·적용 1·개발요청 1 · 진행 중 1건/);
  assert.equal(by.cgma.siteAiStatus, 'ready');
  assert.match(by.cgma.siteAiVerification.line, /AI 실행 기록 없음/);
  assert.equal(by.pizzamaru.siteAiStatus, 'no_admin');
  assert.equal(by.mnubiz.siteAiStatus, 'paused');
  assert.match(by.mnubiz.siteAiVerification.line, /일시정지\(점검\)/);
  assert.equal(by.ghost.siteAiVerification.status, 'not_registered');
  assert.equal(fleet.verification.tally.active, 1);
  assert.ok(fleet.entries.every(e => e.siteAiVerification.line.length > 5));
});

test('global kill switch and DB failure are reported honestly', async () => {
  const DB = d1();
  DB.raw.exec(`INSERT INTO customer_tenants VALUES (1,'cgma','active'); INSERT INTO customer_access_grants VALUES (1,'a@x','owner',1);`);
  const off = await verifySiteAiFleet({ DB, SITE_AI_DESK_ENABLED:'false' }, projectSiteAiFleet({ existingWorkspaceSites:[site('cgma','cgma')] }, []));
  assert.equal(off.entries[0].siteAiStatus, 'disabled');
  const broken = await verifySiteAiFleet({ DB:{ prepare() { throw new Error('down'); } } }, projectSiteAiFleet({ existingWorkspaceSites:[site('cgma','cgma')] }, []));
  assert.equal(broken.entries[0].siteAiVerification.status, 'check_failed');
  assert.match(siteAiStatusLine({ status:'check_failed' }), /확인필요/);
});

test('super administrator identity check fails closed without a token', async () => {
  const { isPlatformAdminIdentity } = await import('../site-chrome-runtime.js');
  assert.equal(await isPlatformAdminIdentity({ email:'x@ekodi.kr' }), false);
  assert.equal(await isPlatformAdminIdentity(null), false);
});
