import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleObligations, recordDueReminders, reminderStage, daysUntil } from '../sites/ekodi-insurance/api/obligations.js';

class Statement { constructor(stmt, args = []) { this.stmt = stmt; this.args = args; } bind(...args) { return new Statement(this.stmt, args); } async all() { return { results: this.stmt.all(...this.args) }; } async first() { return this.stmt.get(...this.args) || null; } async run() { const r = this.stmt.run(...this.args); return { meta: { changes: r.changes } }; } }
class D1 { constructor(db) { this.db = db; } prepare(sql) { return new Statement(this.db.prepare(sql)); } }
const dir = new URL('../sites/ekodi-insurance/api/migrations/', import.meta.url);
function setup() {
  const db = new DatabaseSync(':memory:');
  for (const name of fs.readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) db.exec(fs.readFileSync(new URL(name, dir), 'utf8'));
  return { db, env: { DB: new D1(db) } };
}
const req = (path, method = 'GET', body) => new Request(`https://insurance.test${path}`, { method, headers: { 'content-type': 'application/json', 'x-ekodi-actor': 'joseph@ekodi.kr' }, body: body ? JSON.stringify(body) : undefined });

test('BBQ 무안청계점 재난배상책임보험 is seeded with provided facts only and stays unverified', async () => {
  const { env } = setup();
  const r = await handleObligations(req('/api/internal/obligations'), env);
  assert.equal(r.status, 200);
  const bbq = r.body.obligations.find((x) => x.id === 'obl_bbq-cheonggye-disaster');
  assert.equal(bbq.facilityRef, 'C2605094139');
  assert.equal(bbq.dueDate, '2026-12-17');
  assert.equal(bbq.authorityPhone, '061-450-4174');
  assert.equal(bbq.status, 'needs_check');
  assert.equal(bbq.checklist.length, 8);
  assert.ok(bbq.checklist.every((c) => c.s === 'unverified'));
  const pizza = r.body.obligations.find((x) => x.id === 'obl_pizzamaru-mnu-disaster');
  assert.equal(pizza.legalClass, 'unverified');
  assert.equal(pizza.daysLeft, null);
});

test('reminder stages follow D-30/14/7/3/1 in Korea time and stop when done', () => {
  const at = (iso) => new Date(iso);
  assert.equal(daysUntil('2026-12-17', at('2026-12-14T14:00:00Z')), 3); // 23:00 KST 12-14
  assert.equal(daysUntil('2026-12-17', at('2026-12-14T15:30:00Z')), 2); // 00:30 KST 12-15
  assert.equal(reminderStage('2026-12-17', 'needs_check', at('2026-12-14T03:00:00Z')), 'd3');
  assert.equal(reminderStage('2026-12-17', 'needs_check', at('2026-11-20T03:00:00Z')), 'd30');
  assert.equal(reminderStage('2026-12-17', 'needs_check', at('2026-12-16T03:00:00Z')), 'd1');
  assert.equal(reminderStage('2026-12-17', 'needs_check', at('2026-12-18T03:00:00Z')), 'overdue');
  assert.equal(reminderStage('2026-12-17', 'evidence_verified', at('2026-12-16T03:00:00Z')), null);
  assert.equal(reminderStage('2026-12-17', 'needs_check', at('2026-10-01T03:00:00Z')), null);
});

test('scheduler records each reminder once', async () => {
  const { env, db } = setup();
  const now = new Date('2026-12-14T03:00:00Z');
  const first = await recordDueReminders(env, now);
  assert.deepEqual(first, [{ id: 'obl_bbq-cheonggye-disaster', stage: 'd3' }]);
  assert.deepEqual(await recordDueReminders(env, now), []);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM insurance_obligation_events WHERE action='reminder_d3'").get().n, 1);
});

test('completion requires evidence; checklist and audit are recorded', async () => {
  const { env, db } = setup();
  let r = await handleObligations(req('/api/internal/obligations/obl_bbq-cheonggye-disaster', 'PUT', { status: 'enrolled' }), env);
  assert.equal(r.status, 409);
  assert.equal(r.body.error, 'completion_requires_evidence');
  r = await handleObligations(req('/api/internal/obligations/obl_bbq-cheonggye-disaster', 'PUT', { status: 'checking', checklist: [{ k: 'existing_contract', q: '기존 계약', s: 'confirmed', n: '기관 통화 확인' }, { k: 'x', q: 'y', s: 'bogus' }] }), env);
  assert.equal(r.status, 200);
  assert.equal(r.body.obligation.status, 'checking');
  assert.equal(r.body.obligation.verifiedCount, 1);
  assert.equal(r.body.obligation.checklist[1].s, 'unverified');
  const ev = db.prepare("SELECT actor,action FROM insurance_obligation_events WHERE obligation_id='obl_bbq-cheonggye-disaster' ORDER BY id DESC").get();
  assert.equal(ev.actor, 'joseph@ekodi.kr');
  assert.equal(ev.action, 'update:needs_check->checking');
});

test('connector health cannot claim query_ready without proof', async () => {
  const { env, db } = setup();
  const now = new Date().toISOString();
  db.prepare("INSERT OR IGNORE INTO insurance_practices(id,slug,owner_type,display_name,status,created_at,updated_at) VALUES('prc_primary','p','person','P','active',?,?)").run(now, now);
  db.prepare("INSERT OR IGNORE INTO insurance_affiliations(id,practice_id,carrier_key,carrier_name,relationship_type,status,created_at,updated_at) VALUES('aff_lotte-primary','prc_primary','lotte','롯데손해보험','planner','pending',?,?)").run(now, now);
  db.prepare("INSERT OR IGNORE INTO insurance_provider_connectors(id,affiliation_id,provider_key,label,created_at,updated_at) VALUES('cnx_lotte-wonder','aff_lotte-primary','lotte-wonder','Wonder',?,?)").run(now, now);
  let r = await handleObligations(req('/api/internal/connector-health'), env);
  assert.equal(r.body.connectors[0].state, 'auth_required'); // seeded honestly by 0008
  assert.match(r.body.connectors[0].detail, /실제 조회 성공 기록 없음/);
  r = await handleObligations(req('/api/internal/connector-health/cnx_lotte-wonder', 'PUT', { state: 'query_ready', detail: '' }), env);
  assert.equal(r.status, 409);
  r = await handleObligations(req('/api/internal/connector-health/cnx_lotte-wonder', 'PUT', { state: 'auth_required', detail: '설계사 로그인 필요' }), env);
  assert.equal(r.status, 200);
});

test('admin wiring: proxy paths, tab, loader, build and deploy lists', () => {
  const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.match(read('insurance-control-proxy.js'), /\/api\/internal\/obligations/);
  assert.match(read('insurance-control-proxy.js'), /\/api\/internal\/connector-health/);
  assert.match(read('sites/ekodi-insurance/public/admin-console.js'), /id: 'duty', label: '의무보험'/);
  assert.match(read('insurance-admin.js'), /import\('\.\/insurance-obligations-admin\.js'\)/);
  assert.match(read('scripts/build.mjs'), /'insurance-obligations-admin\.js','insurance-obligations-admin\.css'/);
  assert.match(read('.github/workflows/deploy-site-core.yml'), /- 'insurance-obligations-admin\.js'/);
  assert.match(read('sites/ekodi-insurance/api/worker.js'), /recordDueReminders/);
  assert.doesNotMatch(read('insurance-obligations-admin.js'), /password\s*[:=]/i);
});
