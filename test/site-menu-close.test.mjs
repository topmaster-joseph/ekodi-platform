import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { siteMenuClosePageForUrl, allowMenuScriptInCsp, withSiteMenuClose } from '../site-menu-close-guarantee.js';
import { SITE_MEMBER_MENUS, siteMemberMenu } from '../site-member-menu.js';
import { CHURCH_ADMIN_MENU } from '../church-admin-navigation.js';

test('SITE-MENU-UX-001: every ekodi.kr HTML page gets the shared menu script, APIs and shell assets do not', () => {
  assert.equal(siteMenuClosePageForUrl('https://ekodi.kr/ekodichurch/'), true);
  assert.equal(siteMenuClosePageForUrl('https://ekodi.kr/mission/'), true);
  assert.equal(siteMenuClosePageForUrl('https://mall.ekodi.kr/'), true);
  assert.equal(siteMenuClosePageForUrl('https://ekodi.kr/api/x'), false);
  assert.equal(siteMenuClosePageForUrl('https://ekodi.kr/workspace-api/v1/x'), false);
  assert.equal(siteMenuClosePageForUrl('https://ekodi.kr/shell/site-menu-close.js'), false);
  assert.equal(siteMenuClosePageForUrl('https://example.com/'), false);
});

test('SITE-MENU-UX-001: CSP only widens script-src when the shared shell is not already allowed', () => {
  assert.equal(allowMenuScriptInCsp("script-src 'self'", 'ekodi.kr'), "script-src 'self'");
  assert.match(allowMenuScriptInCsp("script-src 'self'", 'mall.ekodi.kr'), /https:\/\/ekodi\.kr\/shell\/site-menu-close\.js/);
  assert.match(allowMenuScriptInCsp("default-src 'none'; script-src https://cdn.example"), /script-src https:\/\/cdn\.example https:\/\/ekodi\.kr\/shell\/site-menu-close\.js/);
});

test('SITE-MENU-UX-001: wrapper leaves non-HTML responses untouched and is idempotent', async () => {
  const worker = { fetch: async () => new Response('{}', { headers: { 'content-type': 'application/json' } }) };
  const wrapped = withSiteMenuClose(worker);
  assert.equal(withSiteMenuClose(wrapped), wrapped);
  const res = await wrapped.fetch(new Request('https://ekodi.kr/ekodichurch/'), {}, {});
  assert.equal(await res.text(), '{}');
});

test('SITE-MENU-UX-001: shared script makes three bars and closes on outside click or Escape', () => {
  const js = readFileSync(new URL('../shell/site-menu-close.js', import.meta.url), 'utf8');
  assert.match(js, /ekodiMenuBars = '3'/);
  assert.match(js, /addEventListener\('click'[\s\S]*insideMenu[\s\S]*closeMenu/);
  assert.match(js, /event\.key !== 'Escape'/);
  assert.match(js, /MutationObserver/);
});

test('SITE-MY-CHANNEL-MENU-001: church and mission channel settings open from each site my page', () => {
  const channels = CHURCH_ADMIN_MENU.find((g) => g.id === 'channels');
  assert.equal(channels.scope, 'dedicated');
  const church = siteMemberMenu('ekodi-church', { platformAdmin: true });
  assert.ok(church.groups.some((g) => g.items.some((i) => i.href === '/ekodichurch/admin/publishing')));
  assert.equal(church.myPath, '/ekodichurch/my/');
  const mission = siteMemberMenu('ekodimission', { platformAdmin: true });
  assert.ok(mission.groups.some((g) => g.items.some((i) => i.href === '/ekodimission/admin/publishing')));
  assert.equal(SITE_MEMBER_MENUS.ekodimission.myPath, '/ekodimission/my/');
  assert.ok(!church.groups.some((g) => g.items.some((i) => i.href.startsWith('/ekodimission/'))));
});
