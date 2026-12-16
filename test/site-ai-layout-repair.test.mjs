import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import {
  applyLayoutOps, planLayoutRepair, repairLayout, rollbackLayout, readLayout, handleSiteAdminLayout,
  PROTECTED_MENU_KEYS, SITE_AI_SYSTEM_IDENTITY, SITE_AI_SYSTEM_METADATA,
} from '../site-admin-layout.js';
import { judge } from '../scripts/site-ai-self-repair.mjs';
import { DISCRETION_PROFILES, SITE_AI_SCOPE } from '../ekodi-site-ai-authority.js';

// Minimal D1 adapter over node:sqlite.
function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    run: async () => { db.prepare(sql).run(...args); return { success: true }; },
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { prepare: sql => stmt(sql) };
}

test('authority: church is a content-profile site whose site AI may repair autonomously', () => {
  assert.equal(SITE_AI_SCOPE.church.profile, 'content');
  assert.ok(DISCRETION_PROFILES.content.autonomous.includes('repair'));
  assert.ok(!DISCRETION_PROFILES.money.autonomous.includes('repair'));
});

test('site AI can hide/relabel ordinary menus but never sensitive ones', () => {
  const r = applyLayoutOps({}, [{ op: 'hide', key: 'languages' }, { op: 'hide', key: 'offerings' }, { op: 'label', key: 'people', label: 'x' }, { op: 'align', value: 'left' }]);
  assert.deepEqual(r.layout.hidden, ['languages']);
  assert.equal(r.layout.align, 'left');
  assert.deepEqual(r.refused.map(x => x.reason), ['SENSITIVE_MENU_CENTRAL_REVIEW', 'SENSITIVE_MENU_CENTRAL_REVIEW']);
  for (const k of ['people', 'care', 'offerings', 'banking', 'accounting', 'receipts', 'access']) assert.ok(PROTECTED_MENU_KEYS.includes(k));
});

test('planner: layout fixes local, sensitive/engine findings to central', () => {
  const plan = planLayoutRepair([
    { kind: 'centered_layout', where: '/ekodichurch/admin/worship', repairClass: 'site_layout' },
    { kind: 'error_marker', marker: 'managed_site_not_found', where: '/ekodichurch/admin/languages', repairClass: 'site_or_engine' },
    { kind: 'error_marker', marker: 'auth_wall', where: '/ekodichurch/admin/worship', repairClass: 'site_or_engine' },
    { kind: 'error_marker', marker: 'load_failed', where: '/ekodichurch/admin/publishing', repairClass: 'site_or_engine' },
    { kind: 'duplicate_menu', where: '/ekodichurch/admin/overview', key: 'members', repairClass: 'site_menu' },
    { kind: 'error_marker', where: '/ekodichurch/admin/offerings', repairClass: 'sensitive_central' },
    { kind: 'embedded_frame', where: '/ekodichurch/admin/design', repairClass: 'site_or_engine' },
  ]);
  assert.deepEqual(plan.ops.map(o => `${o.op}:${o.key || o.value}`), ['align:left', 'hide:languages']);
  assert.equal(plan.central.length, 6);
  assert.ok(!plan.ops.some(o => o.key === 'worship' || o.key === 'publishing'));
});

test('ledger: versioned repair, daily limit, one-call rollback', async () => {
  const db = d1();
  const a = await repairLayout(db, 'ekodichurch', { ops: [{ op: 'hide', key: 'languages' }], actor: 'sys', actorRole: 'site_ai' });
  assert.equal(a.changed, true); assert.equal(a.version, 1); assert.equal(a.previousVersion, 0);
  const b = await repairLayout(db, 'ekodichurch', { ops: [{ op: 'align', value: 'left' }], actor: 'sys', actorRole: 'site_ai' });
  assert.equal(b.version, 2);
  const back = await rollbackLayout(db, 'ekodichurch', { toVersion: 1, actor: 'sys' });
  assert.equal(back.rolledBackTo, 1);
  const now = await readLayout(db, 'ekodichurch');
  assert.deepEqual(now.layout, { hidden: ['languages'], labels: {}, align: 'default' });
  const empty = await rollbackLayout(db, 'ekodichurch', { toVersion: 0, actor: 'sys' });
  assert.deepEqual(empty.layout.hidden, []);
});

test('API: public read; repair only for the verified system site AI or site managers', async () => {
  const db = d1();
  const env = { DB: db, ALLOW_MUTATIONS: 'true' };
  const req = (method, body) => new Request('https://ekodi.kr/x', { method, body: body ? JSON.stringify(body) : undefined });
  const base = { subjectKey: 'ekodichurch', canManage: async () => false, isPlatformAdmin: async () => false };
  const get = await handleSiteAdminLayout(req('GET'), env, { ...base, path: '/v1/site-chrome/admin-layout', identity: async () => null });
  assert.equal(get.status, 200);
  const stranger = await handleSiteAdminLayout(req('POST', { ops: [{ op: 'hide', key: 'languages' }] }), env, { ...base, path: '/v1/site-chrome/admin-layout/repair', identity: async () => ({ email: 'someone@example.com', system: SITE_AI_SYSTEM_METADATA }) });
  assert.equal(stranger.status, 403);
  const spoof = await handleSiteAdminLayout(req('POST', { ops: [{ op: 'hide', key: 'languages' }] }), env, { ...base, path: '/v1/site-chrome/admin-layout/repair', identity: async () => ({ email: SITE_AI_SYSTEM_IDENTITY, system: '' }) });
  assert.equal(spoof.status, 403);
  const logged = [];
  const ok = await handleSiteAdminLayout(req('POST', { ops: [{ op: 'hide', key: 'languages' }, { op: 'hide', key: 'receipts' }] }), env, { ...base, path: '/v1/site-chrome/admin-layout/repair', identity: async () => ({ email: SITE_AI_SYSTEM_IDENTITY, system: SITE_AI_SYSTEM_METADATA }), recordActivity: e => logged.push(e) });
  const body = await ok.json();
  assert.equal(ok.status, 200); assert.equal(body.actorRole, 'site_ai'); assert.equal(body.refused[0].reason, 'SENSITIVE_MENU_CENTRAL_REVIEW');
  assert.equal(logged[0].event, 'layout_repaired');
  const canonical = await handleSiteAdminLayout(req('GET'), env, { ...base, subjectKey: 'ekodi-church', path: '/v1/site-chrome/admin-layout', identity: async () => null });
  assert.equal(canonical.status, 200);
  const other = await handleSiteAdminLayout(req('GET'), env, { ...base, subjectKey: 'ekodimall', path: '/v1/site-chrome/admin-layout', identity: async () => null });
  assert.equal(other.status, 404);
});

test('judge keeps only a repair that reduces findings without introducing new ones', () => {
  const f = (k, w) => ({ kind: k, where: w });
  assert.equal(judge([f('centered_layout', '/a'), f('error_marker', '/b')], [f('error_marker', '/b')]).verdict, 'keep');
  assert.equal(judge([f('centered_layout', '/a')], [f('centered_layout', '/a')]).verdict, 'rollback');
  assert.equal(judge([f('centered_layout', '/a'), f('x', '/c')], [f('panel_hidden', '/a')]).verdict, 'rollback');
});

test('nav honors the layout but keeps the current page reachable; workflow rolls back automatically', async () => {
  const nav = await readFile(new URL('../church-admin-navigation.js', import.meta.url), 'utf8');
  assert.match(nav, /\/workspace-api\/v1\/site-chrome\/admin-layout\?subject_key=/);
  assert.match(nav, /!hiddenKeys\.has\(tab\.key\)\|\|tab\.key===activeKey/);
  const wf = await readFile(new URL('../.github/workflows/ekodi-site-ai-self-inspection.yml', import.meta.url), 'utf8');
  assert.match(wf, /site-ai-self-repair\.mjs repair/);
  assert.match(wf, /site-ai-self-repair\.mjs judge/);
  assert.match(wf, /site-ai-self-repair\.mjs rollback/);
});
