import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const policy = JSON.parse(await readFile(new URL('../config/admin-role-navigation.json', import.meta.url), 'utf8'));
const registry = await readFile(new URL('../admin-menu-registry.js', import.meta.url), 'utf8');
const sidebar = await readFile(new URL('../admin-sidebar.js', import.meta.url), 'utf8');
const storeAdmin = await readFile(new URL('../store-admin-engine.js', import.meta.url), 'utf8');
const churchAdmin = await readFile(new URL('../church-pastor-admin-page.js', import.meta.url), 'utf8');
const workspaceAdmin = await readFile(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');

test('platform super admin owns explicit platform control navigation', () => {
  const profile = policy.profiles['platform-super-admin'];
  assert.equal(profile.surface, '/admin');
  assert.equal(profile.maySeeControlPlane, true);
  assert.deepEqual(profile.groups.map(group => group.id), ['home', 'sites', 'ai', 'services', 'finance', 'ops', 'settings', 'accounts']);
  assert.deepEqual(profile.groups.map(group => group.labelKo), ['홈', '사이트관리', 'AI 운영', '서비스·엔진', '재무', '운영·안정성', '설정·연동', '계정·보안']);
  assert.match(profile.siteOperationsRule, /ADMIN-AUDIENCE-001/);
  for (const label of profile.groups.map(group => group.labelKo)) assert.match(registry, new RegExp(label));
  assert.match(sidebar, /isPlatformSuperAdminSurface/);
  assert.match(sidebar, /renderSidebarDetails\(nav, globals, group, displayedSection \|\| section, locale\)/);
});

test('delegated managers use site-owned task menus rather than a reduced platform menu', () => {
  const profile = policy.profiles['delegated-manager'];
  assert.equal(profile.surfacePattern, '/{site-or-workspace}/admin');
  assert.equal(profile.maySeeControlPlane, false);
  assert.ok(profile.mustNotShow.includes('global deployment'));
  assert.ok(profile.mustNotShow.includes('global AI policy'));
  assert.ok(profile.mustNotShow.includes('platform-wide administrators'));
  assert.deepEqual(policy.domainProjections.workspace['delegated-manager'], ['운영','고객·업무','마케팅','경영','운영도구','사이트 관리']);
  assert.deepEqual(policy.domainProjections.store['delegated-manager'], ['현황','주문·매출','메뉴·재고','고객·리뷰','홍보·채널','운영·설정']);
  assert.deepEqual(policy.domainProjections.church['delegated-manager'], ['현황','교인·돌봄','예배·사역','기록·AI','사이트·권한']);
});

test('local operators see only high-frequency domain tasks', () => {
  const profile = policy.profiles['local-operator'];
  assert.equal(profile.maySeeControlPlane, false);
  assert.equal(profile.configurationLast, true);
  for (const forbidden of ['platform settings','administrator management','security policy','deployment controls','cross-tenant data']) {
    assert.ok(profile.mustNotShow.includes(forbidden));
  }
  assert.deepEqual(policy.domainProjections.store['local-operator'], ['오늘 주문','메뉴·품절','고객·리뷰','홍보·채널']);
  assert.deepEqual(policy.domainProjections.church['local-operator'], ['오늘 일정','출석·교인','예배·사역','신청·연락']);
});

test('role projection never changes authority source of truth', () => {
  assert.equal(policy.authorityModel, 'Person + Workspace + Role + Capability');
  assert.match(policy.principles.join(' '), /never widens authorization/i);
});


test('tenant admin implementations render distinct delegated and local navigation groups', () => {
  assert.match(storeAdmin, /const DELEGATED_GROUPS=/);
  assert.match(storeAdmin, /const LOCAL_GROUPS=/);
  assert.match(storeAdmin, /groupsForRole/);
  assert.match(storeAdmin, /오늘 주문/);
  assert.match(storeAdmin, /메뉴 · 품절/);
  // ADMIN-SITE-SCOPED-001 (2026-12-12): the church admin renders one menu, CHURCH_ADMIN_MENU
  // (church-admin-navigation.js); the unused parallel role arrays were removed.
  assert.match(churchAdmin, /groups:CHURCH_ADMIN_MENU/);
  assert.doesNotMatch(churchAdmin, /const (DELEGATED|LOCAL|VIEWER)_GROUPS=/);
  assert.doesNotMatch(churchAdmin, /groupsForRole/);
  assert.match(workspaceAdmin, /const standardRootGroups=/);
  assert.match(workspaceAdmin, /const localRootGroups=/);
  assert.match(workspaceAdmin, /label:'운영'/);
  assert.match(workspaceAdmin, /label:'고객 · 업무'/);
  assert.match(workspaceAdmin, /label:'마케팅'/);
  assert.match(workspaceAdmin, /label:'경영'/);
  assert.match(workspaceAdmin, /label:'운영도구'/);
  assert.match(workspaceAdmin, /label:'사이트 관리'/);
  assert.match(workspaceAdmin, /오늘 할 일/);
  assert.match(workspaceAdmin, /소통 · 콘텐츠/);
  assert.match(workspaceAdmin, /업무 처리/);
  for (const source of [storeAdmin, churchAdmin, workspaceAdmin]) {
    assert.match(source, /roleNavigationProfiles/);
    assert.match(source, /ekodiAdminNavigationProfile/);
  }
});
