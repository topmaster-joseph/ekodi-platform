import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { ADMIN_MENU_REGISTRY } from '../admin-menu-registry.js';
import { validateAdminMenuAudience } from '../scripts/validate-admin-menu-audience.mjs';

const policy = JSON.parse(await readFile(new URL('../config/admin-menu-audience-policy.json', import.meta.url), 'utf8'));
const orchestration = JSON.parse(await readFile(new URL('../config/ai-change-orchestration-policy.json', import.meta.url), 'utf8'));
const agentsText = await readFile(new URL('../AGENTS.md', import.meta.url), 'utf8');
const registryIds = ADMIN_MENU_REGISTRY.map(item => item.id);
const base = () => ({ policy: structuredClone(policy), orchestration, registryIds: [...registryIds], superAdminOnlyIds: [], agentsText });

test('every current admin menu has an orchestrator-decided audience', () => {
  assert.deepEqual(validateAdminMenuAudience(base()), []);
});

test('a new admin menu without classification is rejected', () => {
  const input = base();
  input.registryIds.push('new-unclassified-menu');
  const fail = validateAdminMenuAudience(input);
  assert.ok(fail.some(line => line.includes('new-unclassified-menu') && line.includes('no EKODI-orchestrated audience')));
});

test('classification must be decided by the EKODI orchestrator', () => {
  const input = base();
  input.policy.classification.decidedBy = 'claude';
  assert.ok(validateAdminMenuAudience(input).some(line => line.includes('decidedBy')));
});

test('unknown audience and stale entries are rejected', () => {
  const input = base();
  input.policy.classification.entries.health = { audience: 'everyone' };
  input.policy.classification.entries['ghost-menu'] = { audience: 'platform-super-admin' };
  const fail = validateAdminMenuAudience(input);
  assert.ok(fail.some(line => line.includes('unknown audience')));
  assert.ok(fail.some(line => line.includes('ghost-menu') && line.includes('stale')));
});

test('site operations menus must mirror a real site admin menu', () => {
  const input = base();
  input.policy.classification.entries.books = { audience: 'platform-site-operations', siteMenu: 'content.nonexistent' };
  assert.ok(validateAdminMenuAudience(input).some(line => line.includes('must mirror a site admin menu')));
});

test('platform-only menus cannot claim a site mirror, and superAdminOnly cannot become site-admin', () => {
  const input = base();
  input.policy.classification.entries.aiops = { audience: 'platform-super-admin', siteMenu: 'ai.usage' };
  input.policy.classification.entries.admins = { audience: 'site-admin' };
  input.superAdminOnlyIds = ['admins'];
  const fail = validateAdminMenuAudience(input);
  assert.ok(fail.some(line => line.includes('"aiops"') && line.includes('must not declare siteMenu')));
  assert.ok(fail.some(line => line.includes('superAdminOnly menu "admins"')));
});

test('tenant exposure stays behind the human gate and site admins never inherit platform authority', () => {
  const input = base();
  input.policy.audienceChangeGates['toward-tenant-exposure'] = 'orchestrator-autonomous';
  input.policy.audiences['site-admin'].inheritsPlatformAuthority = true;
  const fail = validateAdminMenuAudience(input);
  assert.ok(fail.some(line => line.includes('sovereign human gate')));
  assert.ok(fail.some(line => line.includes('never inherit platform authority')));
});

test('platform-global engines stay platform-only while site-owned menus mirror site admin', () => {
  const entries = policy.classification.entries;
  assert.equal(entries.aiops.audience, 'platform-super-admin');
  for (const id of ['books', 'devotional', 'social', 'ai-membership']) assert.equal(entries[id].audience, 'platform-super-admin', id);
  assert.equal(entries.community.siteMenu, 'content.events');
  assert.equal(entries.communication.siteMenu, 'content.messages');
  assert.equal(entries['site-chrome'].siteMenu, 'settings.chrome');
});

// ADMIN-SITE-SCOPED-001 (owner decision 2026-12-12): manage each site inside that site.
const registryItems = ADMIN_MENU_REGISTRY.map(({ id, group, internal }) => ({ id, group, internal: internal === true }));

test('ADMIN-SITE-SCOPED-001: the current /admin shows site operations only in 사이트관리 or as aggregate views', () => {
  assert.deepEqual(validateAdminMenuAudience({ ...base(), registryItems }), []);
  assert.equal(policy.siteScopedManagement.policyId, 'ADMIN-SITE-SCOPED-001');
});

test('ADMIN-SITE-SCOPED-001: a visible site operations menu outside 사이트관리 is rejected', () => {
  const input = base();
  input.registryItems = [...registryItems, { id: 'community', group: 'services', internal: false }];
  assert.ok(validateAdminMenuAudience(input).some(line => line.includes('"community"') && line.includes('ADMIN-SITE-SCOPED-001')));
});

test('ADMIN-SITE-SCOPED-001: aggregate views must hand edits off to the site admin', () => {
  const input = base();
  input.policy.siteScopedManagement.aggregateViews['users-access'].editHandoff = '/admin/users';
  assert.ok(validateAdminMenuAudience({ ...input, registryItems }).some(line => line.includes('aggregate view "users-access"')));
});

test('ADMIN-SITE-SCOPED-001: the subscribed-church exception and the policy itself cannot be dropped', () => {
  const input = base();
  input.policy.siteScopedManagement.exceptions = [];
  assert.ok(validateAdminMenuAudience(input).some(line => line.includes('subscribed-church')));
  delete input.policy.siteScopedManagement;
  assert.ok(validateAdminMenuAudience(input).some(line => line.includes('must be declared')));
});

test('ADMIN-SITE-SCOPED-001: super admins see a 최고관리자 marker inside a site admin', async () => {
  const header = await readFile(new URL('../shell/unified-user-auth.js', import.meta.url), 'utf8');
  assert.match(header, /function isSiteAdminPath/);
  assert.match(header, /data-ekodi-operator-context/);
  assert.match(header, /T\('최고관리자','Super admin'\)/);
  const isSiteAdminPath = new Function(`${header.match(/function isSiteAdminPath[\s\S]*?\n}/)[0]}; return isSiteAdminPath;`)();
  assert.equal(isSiteAdminPath('/church/admin/worship'), true);
  assert.equal(isSiteAdminPath('/mnubiz/admin'), true);
  assert.equal(isSiteAdminPath('/admin/sites/registry'), false);
  assert.equal(isSiteAdminPath('/church/'), false);
});

test('ADMIN-SITE-SCOPED-001: 경영동문회 site admin home hands off to the in-site member management', async () => {
  const { workspaceAdminScript } = await import('../workspace-admin-page.js');
  const script = await (await workspaceAdminScript()).text();
  assert.ok(script.includes("if(workspace==='mnubiz')rows.push("), 'mnubiz quick action');
  assert.ok(script.includes('href="/mnubiz/members/#mb-admin"'), 'links to the officer member panel inside the site');
});
