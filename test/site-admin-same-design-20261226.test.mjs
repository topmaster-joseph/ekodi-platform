// SITE-ADMIN-SAME-DESIGN-001 (2026-12-26 소유자 지시): 사이트관리는 최고관리자가 열어도 그 사이트 「사이트관리」와 같은 디자인.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { siteAdminCatalog } from '../site-chrome-runtime.js';
import { siteFunctionGroups, siteFunctionItems } from '../admin-site-functions.js';
import { workspaceAdminPage } from '../workspace-admin-page.js';
import { churchPastorAdminPage } from '../church-pastor-admin-page.js';
import { organizationAdminPage } from '../organization-admin-page.js';
import { storeAdminPage } from '../store-admin-engine.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const hook = {}; vm.runInNewContext(read('shell/site-admin-handoff.js'), { window: { __EKODI_SITE_ADMIN_HANDOFF_TEST: hook }, URL, String, Object, Array });
const catalog = siteAdminCatalog({ tenants: [{ slug: 'ekodi-biz', name: '에코디비즈', status: 'active' }] });
const access = (subject) => { const s = catalog.sites.find((x) => x.subject === subject); return { canManage: true, adminUrl: s.siteEntry, adminHub: { groups: s.groups, aliases: s.aliases } }; };
const at = (p) => 'https://ekodi.kr' + p;

test('예전 관리자 주소는 같은 메뉴가 있는 그 사이트 사이트관리로 이어진다', () => {
  const m = access('ekodimission');
  assert.equal(hook.pick(m, at('/ekodimission/admin/publishing')), '/ekodimission/my/?tab=site&admin=publishing');
  assert.equal(hook.pick(m, at('/ekodimission/admin/marketing')), '/ekodimission/my/?tab=site&admin=publishing');
  assert.equal(hook.pick(m, at('/ekodimission/admin')), '/ekodimission/my/?tab=site');
  assert.equal(hook.pick(m, at('/ekodimission/admin/activities?activity=261225-christmas-open-table')), '/ekodimission/my/?tab=site&admin=christmas');
  assert.equal(hook.pick(access('ekodi-biz'), at('/ekodibiz/admin/publishing/')), '/ekodibiz/?view=my&tab=site&admin=publishing');
  assert.equal(hook.pick(access('pizzamaru'), at('/pizzamaru/admin/orders')), '/pizzamaru/?view=my&tab=site&admin=orders');
});
test('같은 화면이 없거나, 권한이 없거나, 인증에서 돌아오는 주소면 옮기지 않는다', () => {
  const m = access('ekodimission');
  assert.equal(hook.pick(m, at('/ekodimission/admin/unknown')), '');
  assert.equal(hook.pick(m, at('/ekodimission/admin/publishing?connected=youtube')), '');
  assert.equal(hook.pick(m, at('/cheonggye/admin/publishing')), '');
  assert.equal(hook.pick({ ...m, canManage: false }, at('/ekodimission/admin/publishing')), '');
  assert.equal(hook.pick({ ...m, adminUrl: 'https://evil.example/?tab=site' }, at('/ekodimission/admin/publishing')), '');
  assert.equal(hook.pick(null, at('/ekodimission/admin')), '');
});
test('이동 스크립트는 독립 화면에만 있고 사이트관리 프레임에는 없다', async () => {
  const has = async (r) => (await r.text()).includes('/shell/site-admin-handoff.js');
  const store = { slug: 'pizzamaru', name: '피자마루', pathname: '/pizzamaru/admin/orders' };
  assert.equal(await has(workspaceAdminPage('/ekodimission/admin/publishing')), true); assert.equal(await has(workspaceAdminPage('/ekodimission/admin/publishing', { embed: true })), false);
  assert.equal(await has(churchPastorAdminPage()), true); assert.equal(await has(churchPastorAdminPage({ embed: true })), false);
  assert.equal(await has(organizationAdminPage('/hammu/admin')), true); assert.equal(await has(organizationAdminPage('/hammu/admin', { embed: true })), false);
  assert.equal(await has(storeAdminPage(store)), true); assert.equal(await has(storeAdminPage({ ...store, embed: true })), false);
});
test('매장 사이트관리 프레임(?embed=my)도 본문만 열린다', () => {
  assert.match(read('platform-router-entry-worker.js'), /\['cmpmyi','my'\]\.includes\(url\.searchParams\.get\('embed'\)\)/);
  assert.equal(storeAdminPage({ slug: 'pizzamaru', name: '피자마루', embed: true }).headers.get('x-frame-options'), 'SAMEORIGIN');
});
test('최고관리자 사이트별 기능은 사이트관리와 같은 배치·같은 부품을 쓴다', () => {
  const hub = read('admin-site-function-hub.js');
  assert.match(hub, /\/shell\/site-admin-hub\.js/); assert.match(hub, /hub\.mount\(host/); assert.doesNotMatch(hub, /<iframe/);
  const mission = catalog.sites.find((s) => s.subject === 'ekodimission');
  assert.deepEqual(mission.groups.slice(0, 2).map((g) => g.label), ['모임 · 행사', '방송 · 채널']);
  const channels = siteFunctionGroups(mission, 'channels');
  assert.ok(channels.some((g) => g.label === '방송 · 채널' && g.items.some((i) => i.key === 'publishing-auto' && i.view)));
  assert.equal(siteFunctionGroups(mission).flatMap((g) => g.items).length, siteFunctionItems(mission).length);
});
