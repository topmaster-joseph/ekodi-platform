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

test('church hub carries only church dedicated menus, links common menus once, and filters by role', () => {
  const all = siteAdminHubMenu('ekodi-church', { platformAdmin: true });
  // SITE-MY-DEDICATED-ONLY-001 (2026-12-14 소유자 지시): 마이페이지에는 전용메뉴만, 공통메뉴는 관리자 화면 링크 하나.
  // SITE-NEWSLETTER-WEEKLY-001 (2026-12-19): 전용메뉴 + 모든 사이트 공통 「소식지 관리」 하나.
  // SITE-LEDGER-HUB-001 (2026-12-20): 수입지출 원장·교인명부도 사이트관리 안에.
  assert.deepEqual(keys(all).sort(), [...CHURCH_ADMIN_MENU.filter((g) => g.scope === 'dedicated').flatMap((g) => g.tabs.map((t) => t.key)).filter((k) => k !== 'worship' && k !== 'care'), 'ledger', 'roster', 'consents', 'statistics', 'history', 'sosik'].sort());
  // CHURCH-MY-ADMIN-CLEANUP-001 (2026-12-20): 「예배 · 말씀」은 교회 사이트관리의 「예배설정」 탭과 같아 버튼 줄에서 뺀다.
  assert.ok(!keys(all).includes('worship'));
  for (const common of ['services', 'access', 'chrome']) assert.ok(!keys(all).includes(common), common);
  assert.ok(keys(all).includes('publishing'));
  assert.equal(all.commonHref, '/ekodichurch/admin/services');
  for (const i of all.groups.flatMap((g) => g.items)) {
    if (i.key === 'worship') { assert.equal(i.top, true); assert.equal(i.href, '/ekodichurch/my/?tab=prep'); }
    else if (i.key === 'sosik') { assert.equal(i.top, false); assert.equal(i.href, '/sosik/ekodichurch/admin?embed=my'); }
    else if (i.key === 'ledger' || i.key === 'roster') { assert.equal(i.top, false); assert.equal(i.href, `/ekodichurch/${i.key}?embed=my`); }
    else if (i.key === 'consents') assert.equal(i.href, '/ekodichurch/roster/consents?embed=my');
    else if (i.key === 'statistics') assert.equal(i.href, '/ekodichurch/roster/statistics?embed=my');
    else assert.equal(i.href, `/ekodichurch/admin/${i.key}?embed=my`);
  }
  assert.equal(siteAdminHubMenu('ekodi-church', { role: 'member' }), null, 'members see no admin tab');
  assert.equal(siteAdminHubMenu('ekodi-church', { role: '' }), null);
  const treasurer = keys(siteAdminHubMenu('ekodi-church', { role: 'church_treasurer' }));
  assert.ok(treasurer.includes('offerings') && !treasurer.includes('access') && !treasurer.includes('care'));
  // CHURCH-ROSTER-CARE-001 (2026-12-25): 돌봄은 교인명부로 합쳐져 돌봄 담당에게도 교인명부가 보이고, 재정 담당에게는 보이지 않는다.
  assert.ok(!treasurer.includes('roster'));
  assert.ok(keys(siteAdminHubMenu('ekodi-church', { role: 'care_staff' })).includes('roster'));
  assert.ok(!keys(siteAdminHubMenu('ekodimission', { role: 'care_staff' })).includes('roster'));
});

test('mission hub uses mission admin pages and the prep room', () => {
  const m = siteAdminHubMenu('ekodimission', { role: 'tenant_admin' });
  assert.ok(!keys(m).includes('services') && keys(m).includes('publishing') && keys(m).includes('activities'));
  assert.equal(m.commonHref, '/ekodimission/admin/services');
  assert.deepEqual(m.groups.map((g) => g.id), ['mission', 'channels', 'newsletter', 'ledgers', 'history']);
  // SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23): 채널·소식지는 「소통 · 홍보」, 원장은 「재무 · 문서」 분류(공통 분류와 같은 이름).
  assert.deepEqual(m.groups.map((g) => g.label), ['선교회 운영', '소통 · 홍보', '소통 · 홍보', '재무 · 문서', '연혁']);
  const sat = m.groups.flatMap((g) => g.items).find((i) => i.key === 'saturday');
  // SITE-ADMIN-HUB-FLAT-002 (2026-12-20): 토요모임은 바로 아래 프레임(?embed=my)에서 열리고, 「운영 홈」 대신 세부 메뉴가 같은 줄에 있다.
  assert.equal(sat.label, '토요모임'); assert.equal(sat.href, '/ekodimission/prep/?embed=my'); assert.equal(sat.top, false);
  assert.ok(!keys(m).includes('overview') && ['christmas', 'edocs', 'work'].every((k) => keys(m).includes(k)));
  assert.equal(m.groups[0].items.find((i) => i.key === 'yearend').href, '/ekodimission/saturday/2026-12-26/manage?embed=my');
  assert.equal(m.groups[0].items.find((i) => i.key === 'christmas').href, '/ekodimission/admin/activities?activity=261225-christmas-open-table&embed=my');
  assert.ok(m.groups.flatMap((g) => g.items).filter((i) => !i.top && !['sosik', 'saturday', 'christmas', 'yearend'].includes(i.key)).every((i) => /^\/ekodimission\/(?:admin\/[a-z-]+|ledger|roster|roster\/consents|members\/requests)\?embed=my$/.test(i.href)));
  assert.equal(m.groups.find((g) => g.id === 'newsletter').items[0].href, '/sosik/ekodimission/admin?embed=my');
  assert.deepEqual(Object.keys(SITE_ADMIN_HUB_MENUS).sort(), ['ekodi-church', 'ekodimission']);
});

test('admin pages may be framed only same-origin (church, mission and every site admin menu since SITE-MYPAGE-PERSONAL-001), body only', () => {
  assert.ok(SITE_ADMIN_FRAME_ROOT.test('/ekodimission/admin/services'));
  assert.ok(SITE_ADMIN_FRAME_ROOT.test('/ekodichurch/admin/care'));
  const router = read('platform-router-entry-worker.js');
  assert.match(router, /SITE-ADMIN-HUB-001/);
  const rule = router.match(/url\.searchParams\.get\('embed'\)==='my'&&(\/\^\\\/\(\?!cgma\\\/\)[^ ]*?\/i)\.test\(url\.pathname\)/);
  assert.ok(rule, 'embed=my rule');
  const re = vm.runInNewContext(rule[1]);
  for (const path of ['/ekodimission/admin/services', '/ekodichurch/admin/care', '/mnubiz/admin/overview']) assert.ok(re.test(path), path);
  for (const path of ['/cgma/admin/member', '/mnubiz/admin', '/a/b/admin/overview']) assert.equal(re.test(path), false, path);
  assert.match(read('workspace-admin-page.js'), /html\[data-ekodi-admin-embed="my"\] #sectionNav\.church-admin-detail-tabs,/);
});

test('site access sends hub menu and points 사이트관리 to the My page tab', () => {
  const src = read('site-chrome-runtime.js');
  assert.match(src, /adminHub=siteAdminHubMenu\(subjectKey,\{role,platformAdmin\}\)/);
  assert.match(src, /hubPath\|\|tenantAdminRoot\(tenant\.slug\)/);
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

// SITE-ADMIN-HUB-INVIEW-001 (2026-12-20 소유자 지시): 세부 메뉴를 누르면 스크롤 없이 메뉴 바로 아래에 화면이 보인다.
test('picking a hub menu keeps the menu bar and opened screen in view without manual scrolling', () => {
  const js = read('shell/site-admin-hub.js');
  assert.match(js, /function keepInView\(\)/);
  assert.match(js, /picked=true;highlight\(item,true\);keepInView\(\);/, 'a user pick scrolls the bar into view at once');
  assert.match(js, /if\(picked\)\{picked=false;requestAnimationFrame\(keepInView\);\}/, 're-aligns once the new screen has loaded');
  assert.match(js, /new w\.ResizeObserver\(\(\)=>fit\(false\)\)/, 'resize must not reset the frame to 520px on every change');
  assert.doesNotMatch(js, /new ResizeObserver\(fit\)/);
  assert.match(js, /prefers-reduced-motion/);
});

// MYPAGE-MEMBER-ONLY-001 (2026-12-20 소유자 지시): 마이페이지는 관리자도 회원 화면만, 관리기능은 사이트관리·플랫폼관리에서만.
test('my page shows the member view only, even for admins', () => {
  const my = read('shell/site-mypage.js');
  assert.doesNotMatch(my, /overview=1|참여관리 요약'/, 'no attendance-manage card on My page');
  assert.match(my, /MANAGE_SECTIONS=new Set\(\['admin'/, 'member-space admin pane is not a My page tab');
  assert.doesNotMatch(my, /이 사이트의 관리 메뉴는 위/);
  const menu = read('shell/site-member-menu.js');
  assert.match(menu, /function onMyPage\(\)/);
  assert.match(menu, /const groups=!memberOnly&&/);
  assert.match(menu, /if\(!memberOnly&&data\?\.canManage===true/);
  assert.match(menu, /if\(!memberOnly&&data\?\.platformAdmin===true\)/);
  assert.match(menu, /onMyPage\(\)\?Promise\.resolve\(\{status:0,data:null\}\):presence\(tenant,'&overview=1'/);
  const mission = read('space/ekodimission-my.js');
  assert.match(mission, /if\(prepSub\)prepSub\.hidden=true;/);
});
