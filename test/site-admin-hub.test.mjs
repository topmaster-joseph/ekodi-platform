// SITE-ADMIN-HUB-001 (2026-12-13 소유자 지시): 헤더 「사이트관리」 → 교회·선교회 마이페이지 「사이트관리」 탭.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { siteAdminHubMenu, siteAdminHubPath, SITE_ADMIN_HUB_MENUS } from '../site-member-menu.js';
import { CHURCH_ADMIN_MENU } from '../church-admin-navigation.js';
import { SITE_ADMIN_FRAME_ROOT } from '../platform-security-policy.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const keys = (m) => (m?.groups || []).flatMap((g) => g.items.map((i) => i.key));

test('사이트관리 goes to the site My page admin tab (church, mission)', () => {
  assert.equal(siteAdminHubPath('ekodi-church'), '/ekodichurch/my/?tab=admin');
  assert.equal(siteAdminHubPath('ekodichurch'), '/ekodichurch/my/?tab=admin');
  assert.equal(siteAdminHubPath('mission'), '/ekodimission/my/?tab=admin');
  assert.equal(siteAdminHubPath('cgma'), '');
});

test('church hub carries every admin menu (common first) and filters by role', () => {
  const all = siteAdminHubMenu('ekodi-church', { platformAdmin: true });
  assert.deepEqual(keys(all).sort(), CHURCH_ADMIN_MENU.flatMap((g) => g.tabs.map((t) => t.key)).sort());
  assert.equal(all.groups[0].id, 'services');
  for (const i of all.groups.flatMap((g) => g.items)) {
    if (i.key === 'worship') { assert.equal(i.top, true); assert.equal(i.href, '/ekodichurch/my/?tab=prep'); }
    else assert.equal(i.href, `/ekodichurch/admin/${i.key}?embed=my`);
  }
  assert.equal(siteAdminHubMenu('ekodi-church', { role: 'member' }), null, 'members see no admin tab');
  assert.equal(siteAdminHubMenu('ekodi-church', { role: '' }), null);
  const treasurer = keys(siteAdminHubMenu('ekodi-church', { role: 'church_treasurer' }));
  assert.ok(treasurer.includes('offerings') && !treasurer.includes('access') && !treasurer.includes('care'));
});

test('mission hub uses mission admin pages and the prep room', () => {
  const m = siteAdminHubMenu('ekodimission', { role: 'tenant_admin' });
  assert.ok(keys(m).includes('services') && keys(m).includes('publishing') && keys(m).includes('activities'));
  const sat = m.groups.flatMap((g) => g.items).find((i) => i.key === 'saturday');
  assert.equal(sat.href, '/ekodimission/prep/'); assert.equal(sat.top, true);
  assert.ok(m.groups.flatMap((g) => g.items).filter((i) => !i.top).every((i) => /^\/ekodimission\/admin\/[a-z-]+\?embed=my$/.test(i.href)));
  assert.deepEqual(Object.keys(SITE_ADMIN_HUB_MENUS).sort(), ['ekodi-church', 'ekodimission']);
});

test('admin pages may be framed only same-origin for church and mission, body only', () => {
  assert.ok(SITE_ADMIN_FRAME_ROOT.test('/ekodimission/admin/services'));
  assert.ok(SITE_ADMIN_FRAME_ROOT.test('/ekodichurch/admin/care'));
  const router = read('platform-router-entry-worker.js');
  assert.match(router, /SITE-ADMIN-HUB-001/);
  assert.match(router, /ekodichurch\|ekodimission\|mission\)\\\/admin/);
  assert.match(read('workspace-admin-page.js'), /html\[data-ekodi-admin-embed="my"\] #sectionNav\.church-admin-detail-tabs,/);
});

test('site access sends hub menu and points 사이트관리 to the My page tab', () => {
  const src = read('site-chrome-runtime.js');
  assert.match(src, /adminHub=siteAdminHubMenu\(subjectKey,\{role,platformAdmin\}\)/);
  assert.match(src, /hubPath\|\|`\$\{canonicalPath\(tenant\.slug\)\}\/admin`/);
});

test('hub browser script is display-only, same-origin and CSP-safe; mission My page hosts it', () => {
  const js = read('shell/site-admin-hub.js');
  assert.doesNotThrow(() => new vm.Script(js));
  assert.match(js, /href\.startsWith\('\/'\)&&!href\.startsWith\('\/\/'\)/);
  assert.doesNotMatch(js, /innerHTML|createElement\('style'\)/);
  assert.match(js, /최고관리자 전용 · 전체관리/);
  assert.match(js, /ekodi:site-admin-hub/);
  const page = read('space/ekodimission-my.page');
  assert.match(page, /id="tab-admin"[^>]*hidden><small>ADMIN<\/small><strong>사이트관리<\/strong>/);
  assert.match(page, /data-ekodi-site-admin-hub="ekodimission"/);
  assert.match(page, /\/shell\/site-admin-hub\.js/);
  assert.match(page, /\/shell\/site-admin-hub\.css/);
  assert.match(read('space/ekodimission-my.js'), /ekodi:site-admin-hub/);
  assert.match(read('shell/site-admin-hub.css'), /@media\(max-width:620px\)/);
});
