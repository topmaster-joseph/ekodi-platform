import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fleetConfig, fleetSite, fleetTask, grantSql, REVOKE_SQL } from '../scripts/site-ai-fleet-inspection.mjs';
import { normalizeTask } from '../scripts/ekodi-background-browser-worker.mjs';
import { findingsFromAudits } from '../scripts/site-ai-inspection-report.mjs';
import { workspaceAdminCanAccess } from '../workspace-admin-page.js';
import { TENANT_ADMIN_ROLE_CAPABILITIES, TENANT_ADMIN_CAPABILITIES as C } from '../tenant-admin-policy.js';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('SITE-AI-FLEET-INSPECTION-001: only the approved EKODI sites, 상인회 on hold', async () => {
  const config = await fleetConfig();
  assert.deepEqual(Object.keys(config.sites), ['ekodimission', 'ekodibiz', 'ekodicafe', 'ekoditrade', 'ekodilab', 'gongbang',
    'singles', 'invest', 'learn', 'edu', 'books', 'publishing', 'print', 'photos', 'bible', 'admission', 'policy', 'village', 'messenger', 'video', 'music']);
  assert.throws(() => fleetSite(config, 'cgma'), /not in the approved fleet/);
  assert.throws(() => fleetSite(config, 'constructor'), /not in the approved fleet/);
  const wf = await read('.github/workflows/ekodi-site-ai-fleet-inspection.yml');
  assert.match(wf, new RegExp(JSON.stringify(Object.keys(config.sites)).replace(/[[\]]/g, '\\$&')));
  assert.doesNotMatch(wf, /cgma/);
});

test('every admin screen is one the read-only role may open, and every task is read-only', async () => {
  const config = await fleetConfig();
  for (const id of Object.keys(config.sites)) {
    const site = fleetSite(config, id);
    for (const screen of site.admin) assert.equal(workspaceAdminCanAccess('site_ai_auditor', screen), true, `${id}/${screen}`);
    for (const scope of ['admin', 'public']) {
      const raw = fleetTask(id, site, 'desktop', 't', scope);
      if (!site[scope].length) { assert.equal(raw, null); continue; }
      const task = normalizeTask(raw);
      assert.equal(task.allowMutation, false);
      assert.equal(task.mutationPolicy, '');
      assert.equal(task.authenticated, scope === 'admin');
      assert.ok(task.actions.every(a => ['goto', 'waitFor', 'layoutAudit'].includes(a.type)));
      assert.equal(task.actions.filter(a => a.type === 'layoutAudit').length, site[scope].length);
      if (scope === 'admin') assert.equal(task.actions[0].selector, 'html[data-ekodi-tenant-role="site_ai_auditor"]');
    }
  }
});

test('the lane grants only the read-only role and always revokes it', async () => {
  const sql = grantSql('ekodimission');
  assert.match(sql, /'site_ai_auditor'::public\.app_role/);
  assert.doesNotMatch(sql, /tenant_admin|tenant_members/);
  assert.throws(() => grantSql("x' or 1=1"), /invalid tenant/);
  assert.match(REVOKE_SQL, /^delete from public\.site_access_registry where lower\(email\)='browser-verifier@ekodi\.kr' and role::text='site_ai_auditor';/);
  const wf = await read('.github/workflows/ekodi-site-ai-fleet-inspection.yml');
  assert.match(wf, /name: Revoke read-only role\n\s+if: always\(\)/);
  assert.match(wf, /env -u TOKEN_A -u TOKEN_B -u TOKEN_C -u TOKEN_D EKODI_BROWSER_AUTH_HANDOFF_HASH/);
  assert.doesNotMatch(wf, /tenant_admin|upload-artifact|pull_request|self-repair\.mjs (plan|repair|rollback)/);
  const caps = TENANT_ADMIN_ROLE_CAPABILITIES.site_ai_auditor;
  for (const c of [C.financeManage, C.site, C.access, C.language, C.marketing, C.operations, C.activities]) assert.ok(!caps.includes(c), c);
});

test('the role is additive and can never enter tenant_members, where any member may edit stores', async () => {
  const sql = (await read('supabase/migrations/20261231080000_site_ai_auditor_role.sql')).replace(/--.*$/gm, '');
  assert.match(sql, /alter type public\.app_role add value if not exists 'site_ai_auditor'/);
  assert.match(sql, /before insert or update of role on public\.tenant_members\s+for each row when \(new\.role::text = 'site_ai_auditor'\)/);
  assert.doesNotMatch(sql, /\b(drop|delete|truncate|insert into|grant)\b/i);
  assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'), /20261231080000_site_ai_auditor_role\.sql/);
  const post = await read('scripts/sql/site-admin-registry-postflight.sql');
  for (const k of ['site_ai_auditor_role', 'site_ai_auditor_never_member']) assert.ok(post.includes(`'${k}'`), k);
});

test('public pages are not judged by admin-panel rules; admin pages still are', () => {
  const page = { markers: ['auth_wall'], panelVisible: false, panelTextLength: 0 };
  assert.equal(findingsFromAudits([{ ...page, label: 'public-1', path: '/ekodilab/' }]).length, 0);
  assert.equal(findingsFromAudits([{ ...page, label: 'overview', path: '/ekodibiz/admin/overview' }]).length, 2);
  assert.equal(findingsFromAudits([{ ...page, label: 'public-1', path: '/ekodilab/', horizontalOverflow: true }])[0].kind, 'horizontal_overflow');
});
