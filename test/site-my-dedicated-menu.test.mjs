// SITE-MY-DEDICATED-MENU-001 (2026-12-12 소유자 지시): 전용메뉴는 마이페이지(권한별), 공통메뉴는 사이트 관리자,
// 최고관리자 전용 메뉴는 최고관리자 전용 페이지(ekodi.kr/admin)로만.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { SITE_MEMBER_MENUS, siteMemberMenu, siteMyPath, siteMyMenuHref, siteDedicatedKeys, siteMemberSubjectForPath, PLATFORM_ADMIN_HOME } from '../site-member-menu.js';
import { CHURCH_ADMIN_MENU } from '../church-admin-navigation.js';
import { siteMemberMenuPageForUrl, ensureSiteMemberMenu, allowScriptInCsp, withSiteMemberMenu } from '../site-member-menu-guarantee.js';
import { workspaceAdminScript, WORKSPACE_SITE_MY_PATHS } from '../workspace-admin-page.js';

const keys = (menu) => menu.groups.flatMap((g) => g.items.map((i) => i.key));

test('church dedicated menu is exactly the admin registry dedicated groups (one source)', () => {
  const expected = CHURCH_ADMIN_MENU.filter((g) => g.scope === 'dedicated').flatMap((g) => g.tabs.map((t) => t.key));
  assert.deepEqual([...siteDedicatedKeys('ekodi-church')], expected);
  assert.equal(siteMyPath('ekodi-church'), '/ekodichurch/my/');
  assert.equal(siteMyMenuHref('ekodichurch'), '/ekodichurch/my/#site-member-menu');
});

test('menu follows the church role capabilities and defaults to deny', () => {
  assert.deepEqual(siteMemberMenu('ekodi-church', { role: '' }).groups, []);
  assert.deepEqual(siteMemberMenu('ekodi-church', { role: 'member' }).groups, []);
  assert.deepEqual(siteMemberMenu('ekodi-church', { role: 'unknown_role' }).groups, []);
  const treasurer = keys(siteMemberMenu('ekodi-church', { role: 'church_treasurer' }));
  assert.ok(treasurer.includes('offerings') && treasurer.includes('receipts') && treasurer.includes('overview'));
  assert.ok(!treasurer.includes('people') && !treasurer.includes('care'), '재정 담당은 교적·돌봄을 보지 않는다');
  const care = keys(siteMemberMenu('ekodi-church', { role: 'care_staff' }));
  assert.ok(care.includes('care') && care.includes('attendance') && !care.includes('people'), '「교적 · 가정」은 2026-12-20 삭제');
  assert.ok(!care.includes('offerings') && !care.includes('banking'), '돌봄 담당은 재정을 보지 않는다');
  const pastor = keys(siteMemberMenu('ekodi-church', { role: 'senior_pastor' }));
  assert.deepEqual(pastor, [...siteDedicatedKeys('ekodi-church')]);
  for (const g of siteMemberMenu('ekodi-church', { role: 'senior_pastor' }).groups) for (const i of g.items) assert.match(i.href, /^\/ekodichurch\//);
});

test('super admin sees every dedicated menu, and platform menus only as one link to the super admin page', () => {
  const menu = siteMemberMenu('ekodi-church', { role: '', platformAdmin: true });
  assert.equal(menu.role, 'super_admin');
  assert.deepEqual(keys(menu), [...siteDedicatedKeys('ekodi-church')]);
  assert.equal(menu.platformAdminHref, PLATFORM_ADMIN_HOME);
  for (const href of menu.groups.flatMap((g) => g.items.map((i) => i.href))) assert.doesNotMatch(href, /^\/admin(\/|$)/, '플랫폼 메뉴를 사이트 메뉴에 섞지 않는다');
  assert.equal(siteMemberMenu('ekodi-church', { role: 'pastor' }).platformAdminHref, null);
});

test('other registered sites use the same engine (mission, CGMA, EKODI BIZ)', () => {
  // EKODI-PARTICIPATION-001 (2026-12-13): 경영동문회 joins via the unified site 마이페이지 (/my/?site=mnubiz).
  assert.deepEqual(Object.keys(SITE_MEMBER_MENUS).sort(), ['cgma', 'ekodi-biz', 'ekodi-church', 'ekodimission', 'jubilee', 'mnubiz', 'open']);
  assert.equal(siteMemberSubjectForPath('/cgma/admin/member'), 'cgma');
  assert.equal(siteMemberSubjectForPath('/ekodibiz/admin'), 'ekodi-biz');
  assert.equal(siteMemberSubjectForPath('/mission/my/'), 'ekodimission');
  assert.equal(siteMyPath('cgma'), '/cgma/my/');
  assert.deepEqual(keys(siteMemberMenu('ekodimission', { role: 'tenant_admin' })), ['saturday', 'activities', 'publishing', 'marketing']);
  const viewer = keys(siteMemberMenu('cgma', { role: 'viewer' }));
  assert.deepEqual(viewer, [], 'viewer has no CGMA dedicated operations');
  assert.ok(keys(siteMemberMenu('cgma', { role: 'manager' })).includes('member'));
  assert.equal(WORKSPACE_SITE_MY_PATHS.ekodibiz, '/my/?site=ekodi-biz');
  assert.equal(siteMemberMenu('not-a-site', { platformAdmin: true }).groups.length, 0);
});

test('the My page script is injected only on registered site My pages', () => {
  for (const url of ['https://ekodi.kr/ekodichurch/my/', 'https://ekodi.kr/ekodichurch/my', 'https://ekodi.kr/ekodimission/my/', 'https://ekodi.kr/church/mypage/', 'https://ekodi.kr/my/?site=cgma'])
    assert.equal(siteMemberMenuPageForUrl(url), true, url);
  for (const url of ['https://ekodi.kr/ekodichurch/admin/care', 'https://ekodi.kr/ekodichurch/my/giving/', 'https://ekodi.kr/my/', 'https://ekodi.kr/my/?site=nope', 'https://ekodi.kr/jadam/my/', 'https://evil.example/ekodichurch/my/', 'https://ekodi.kr/auth/'])
    assert.equal(siteMemberMenuPageForUrl(url), false, url);
  assert.match(allowScriptInCsp("default-src 'none'; script-src https://cdn.example"), /script-src https:\/\/cdn\.example https:\/\/ekodi\.kr\/shell\/site-member-menu\.js/);
  assert.equal(allowScriptInCsp("script-src 'self'"), "script-src 'self'");
  const plain = new Response('<p>x</p>', { headers: { 'content-type': 'text/html' } });
  assert.equal(ensureSiteMemberMenu(plain, new Request('https://ekodi.kr/ekodichurch/my/')), plain, 'Node has no HTMLRewriter: unchanged');
  const wrapped = withSiteMemberMenu({ fetch: async () => new Response('ok') });
  assert.equal(withSiteMemberMenu(wrapped), wrapped, 'idempotent');
});

test('browser script and CSS are CSP-safe, display-only and never mix super admin menus', () => {
  const js = readFileSync(new URL('../shell/site-member-menu.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../shell/site-member-menu.css', import.meta.url), 'utf8');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.match(js, /workspace-api\/v1\/site-chrome\/access/);
  assert.match(js, /href\.startsWith\('\/'\)&&!href\.startsWith\('\/\/'\)/, 'only same-origin relative links are rendered');
  assert.match(js, /최고관리자 전용 · 전체관리/);
  assert.doesNotMatch(js, /innerHTML/, 'server labels are rendered as text');
  assert.doesNotMatch(js, /createElement\('style'\)/);
  assert.match(css, /@media\(max-width:620px\)/);
  assert.match(css, /word-break:keep-all/);
});

test('site access API returns the role-filtered My page menu (display only)', () => {
  const src = readFileSync(new URL('../site-chrome-runtime.js', import.meta.url), 'utf8');
  assert.match(src, /memberMenu=siteMemberMenu\(subjectKey,\{role,platformAdmin\}\)/);
  assert.match(src, /'private, no-store'/);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /export default withSiteMemberMenu\(/);
});

test('other site admins split common vs My page dedicated navigation without competing menu families', async () => {
  const js = await workspaceAdminScript().text();
  assert.doesNotThrow(() => new vm.Script(js));
  assert.match(js, /const SITE_MY_PATHS=\{/);
  assert.match(js, /label:'마이페이지 · 전용메뉴'/);
  assert.match(js, /'전용메뉴 · 마이페이지에서 열기'/);
  assert.match(js, /workspace!=='ekodichurch'/);
  assert.doesNotMatch(js, /label:'공통메뉴'/);
});

test('handoff links leave the embedded admin frame and the My page is told how many menus rendered', () => {
  const nav = readFileSync(new URL('../church-admin-navigation.js', import.meta.url), 'utf8');
  assert.match(nav, /window\.top!==window\.self\)link\.target='_top'/);
  const js = readFileSync(new URL('../shell/site-member-menu.js', import.meta.url), 'utf8');
  assert.match(js, /new CustomEvent\('ekodi:site-member-menu'/);
});
