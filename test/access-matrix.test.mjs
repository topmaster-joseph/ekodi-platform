import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ACCESS_ITEMS, accessMatrixDecision, applyAccessToMenu, canonicalAccessSite, effectiveAccessActions, normalizeAccessActions } from '../access-matrix-core.js';
import { cleanAccessRules, handleAccessMatrix } from '../access-matrix-control.js';
import { canonicalSiteSubject } from '../site-chrome-runtime.js';
import { describeChanges, toggleAccess } from '../admin-access-matrix.js';
import { ADMIN_MENU_REGISTRY, adminMenuTabs } from '../admin-menu-registry.js';
import { handleWorkspaceDocuments } from '../workspace-documents-api.js';

const read = (f) => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
function database() {
  const db = new DatabaseSync(':memory:');
  db.exec("CREATE TABLE customer_tenants(id INTEGER PRIMARY KEY,slug TEXT,name TEXT,status TEXT);CREATE TABLE customer_access_grants(tenant_id INTEGER,email TEXT,role TEXT,enabled INTEGER);INSERT INTO customer_tenants VALUES(1,'ekodichurch','Site A','active'),(2,'cgma','Site B','active');INSERT INTO customer_access_grants VALUES(1,'manager@example.com','admin',1),(1,'member@example.com','member',1)");
  db.exec(read('migrations/202612230200_access_matrix.sql'));
  const prepare = (sql, args = []) => ({ bind: (...a) => prepare(sql, a), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) });
  return { DB: { prepare, batch: async (list) => { db.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); db.exec('COMMIT'); return out; } catch (e) { db.exec('ROLLBACK'); throw e; } } } };
}
const SUPER = { role: 'super_admin', email: 'owner@example.com' };
const call = (env, path = '', method = 'GET', body, session = SUPER, origin = 'https://ekodi.kr') => handleAccessMatrix(new Request('https://ekodi.kr/api/control/access-matrix' + path, { method, headers: { origin }, body: body && JSON.stringify(body) }), env, session);

test('no rule keeps the role as it is; a rule narrows; a person rule wins over everyone', () => {
  assert.equal(effectiveAccessActions([], { item: 'documents' }), null);
  const rules = [{ item: 'documents', principal: '*', actions: ['read'] }, { item: 'documents', principal: 'a@example.com', actions: ['read', 'write'] }];
  assert.deepEqual(effectiveAccessActions(rules, { item: 'documents', email: 'b@example.com' }), ['read']);
  assert.deepEqual(effectiveAccessActions(rules, { item: 'documents', email: 'A@example.com' }), ['read', 'write']);
  assert.deepEqual(normalizeAccessActions('documents', ['delete', 'pay']), ['read', 'delete']);
  assert.deepEqual(effectiveAccessActions([{ item: 'finance', principal: '*', actions: [] }], { item: 'banking' }), []);
});

test('site keys agree with the shared site-chrome names', () => {
  for (const s of ['ekodichurch', 'ekodibiz', 'ekodilab', 'cheonggye', 'yogurtpurple', 'cgma', 'mnubiz']) assert.equal(canonicalAccessSite(s), canonicalSiteSubject(s));
});

test('super admin saves, everyone else is refused, stale saves conflict, and revert restores', async () => {
  const env = database();
  for (const session of [{ role: 'operator' }, { role: 'admin' }, null]) assert.equal((await call(env, '', 'GET', undefined, session)).status, 403);
  const list = await call(env);
  const church = list.body.sites.find((s) => s.site === 'ekodi-church');
  assert.ok(church.items.some((i) => i.key === 'documents') && church.locked.length);
  assert.ok(!church.items.some((i) => i.key === 'festival'));
  const detail = await call(env, '/ekodichurch');
  assert.deepEqual(detail.body.people, [{ email: 'manager@example.com', role: 'admin' }]);
  const rules = [{ item: 'documents', principal: '*', actions: ['read'] }];
  assert.equal((await call(env, '/ekodi-church', 'PUT', { revision: 0, rules }, SUPER, 'https://evil.example')).status, 403);
  const saved = await call(env, '/ekodi-church', 'PUT', { revision: 0, rules });
  assert.equal(saved.status, 200); assert.deepEqual(saved.body.rules, rules);
  assert.equal((await call(env, '/ekodi-church', 'PUT', { revision: 0, rules: [] })).status, 409);
  assert.deepEqual((await call(env, '/ekodi-church')).body.rules, rules);
  assert.equal((await accessMatrixDecision(env, { site: 'ekodichurch', item: 'documents', action: 'write', email: 'manager@example.com' })).code, 'ACCESS_MATRIX_DENIED');
  assert.equal((await accessMatrixDecision(env, { site: 'cgma', item: 'documents', action: 'write' })).allowed, true);
  const back = await call(env, '/ekodi-church/revert', 'POST', { revision: saved.body.revision });
  assert.deepEqual(back.body.rules, []); assert.equal(back.body.history[0].action, 'revert');
  assert.equal((await call(env, '/nope')).status, 404);
});

test('unknown items, actions, principals and duplicates are rejected', () => {
  const ok = { item: 'documents', principal: '*', actions: ['read'] };
  assert.ok(cleanAccessRules('cgma', [ok]));
  for (const bad of [{ ...ok, item: 'secrets' }, { ...ok, actions: ['pay'] }, { ...ok, principal: 'x' }, { ...ok, item: 'booths' }]) assert.equal(cleanAccessRules('cgma', [bad]), null);
  assert.equal(cleanAccessRules('cgma', [ok, ok]), null);
});

test('missing table keeps current behaviour; any other read failure stays closed', async () => {
  const failing = (message) => ({ DB: { prepare: () => ({ bind: () => ({ all: async () => { throw new Error(message); } }) }) } });
  assert.equal((await accessMatrixDecision(failing('no such table: access_matrix_rules'), { site: 'cgma', item: 'documents' })).allowed, true);
  assert.equal((await accessMatrixDecision(failing('timeout'), { site: 'cgma', item: 'documents' })).status, 503);
});

test('menu hides unreadable items and marks read-only ones', () => {
  const menu = { groups: [{ id: 'g', items: [{ key: 'documents', label: '문서함' }, { key: 'access', label: '권한' }, { key: 'chrome', label: '헤더' }] }] };
  const out = applyAccessToMenu(menu, [{ item: 'documents', principal: '*', actions: ['read'] }, { item: 'members', principal: '*', actions: [] }]);
  assert.deepEqual(out.groups[0].items.map((i) => i.label), ['문서함 (읽기)', '헤더']);
});

test('document API asks the matrix with the action it is about to perform', async () => {
  const seen = [];
  const resolveAuthority = async (_r, _e, o) => { seen.push([o.accessItem, o.accessAction]); return { ok: false, status: 403 }; };
  const id = '00000000-0000-4000-8000-000000000000';
  const { WORKSPACE_DOCUMENTS_PREFIX: prefix } = await import('../workspace-documents-api.js');
  for (const [path, method] of [['', 'GET'], [`/${id}/archive`, 'POST']]) await handleWorkspaceDocuments(new Request(`https://ekodi.kr${prefix}/cgma${path}`, { method, headers: { origin: 'https://ekodi.kr', 'x-ekodi-doc-request': '1' } }), { DB: {} }, { resolveAuthority });
  assert.deepEqual(seen, [['documents', undefined], ['documents', 'delete']]);
});

test('every editable item has a server gate, and platform scope is decided before the matrix', () => {
  const gates = { members: 'customer-google-prereg.js', documents: 'workspace-documents-api.js', edocs: 'cgma-edoc-api.js', minutes: 'workspace-minutes-api.js', booths: 'cgmurrc-booth-api.js', opinions: 'cgmurrc-opinion-api.js', festival: 'motor-festival-registration-api.js', confirmations: 'payment-receipt-confirmation-control.js', finance: 'finance-banking-worker.js' };
  assert.deepEqual(Object.keys(gates).sort(), Object.keys(ACCESS_ITEMS).sort());
  for (const [item, file] of Object.entries(gates)) assert.match(read(file), new RegExp(`(?:accessItem|item): ?'${item}'`), file);
  assert.match(read('tenant-access-authority.js'), /authority\.scope==='platform'\)return authority;\n  const decision=await accessMatrixDecision/);
});

test('admin screen: registered for the super admin only, with consistent checkbox rules', () => {
  assert.equal(ADMIN_MENU_REGISTRY.find((i) => i.id === 'access-matrix').superAdminOnly, true);
  assert.ok(adminMenuTabs('access-matrix').includes('users-access'));
  assert.deepEqual(toggleAccess([], 'write', true), ['read', 'write']);
  assert.deepEqual(toggleAccess(['read', 'write'], 'read', false), []);
  assert.deepEqual(describeChanges([{ key: 'd', label: '문서함' }], { d: ['read', 'write'] }, { d: [] }), ['문서함: 읽기·수정 → 접근 안 됨']);
});
