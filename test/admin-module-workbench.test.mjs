import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MODULE_VIEWS, LEGACY_SECTION_FUNCTION, shortModuleName, sitesForView, visibleModules } from '../admin-module-workbench.js';
import { ADMIN_MENU_REGISTRY, ADMIN_MENUS } from '../admin-menu-registry.js';
import { siteAdminCatalog } from '../site-chrome-runtime.js';
import { adminEmbedAllowed, withAdminEmbed } from '../admin-embed-policy.js';
const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const source = read('common-services-admin.js');
const groups = [...source.split('const MODULE_FUNCTIONS=Object.freeze([')[1].split(']);')[0].matchAll(/\{id:'([^']+)',label:'([^']+)',modules:\[([^\]]+)\]/g)].map((m) => ({ id: m[1], label: m[2], modules: [...m[3].matchAll(/'([^']+)'/g)].map((v) => v[1]) }));

test('every function tab opens at least one module and every view belongs to a registered module', () => {
  assert.equal(groups.length, 8);
  for (const g of groups) assert.ok(visibleModules(g).length, g.id);
  const ids = new Set(groups.flatMap((g) => g.modules));
  for (const id of Object.keys(MODULE_VIEWS)) assert.ok(ids.has(id), id);
  for (const fn of Object.values(LEGACY_SECTION_FUNCTION)) assert.ok(groups.some((g) => g.id === fn), fn);
});
test('admin views point at real admin sections and may be embedded; site views exist on a real site menu', () => {
  const sections = new Set(ADMIN_MENU_REGISTRY.map((m) => m.id));
  const catalog = siteAdminCatalog({ tenants: ['ekodi-church', 'ekodi-biz', 'mnubiz'].map((slug) => ({ slug, name: slug, status: 'active' })) });
  for (const [id, view] of Object.entries(MODULE_VIEWS)) {
    if (view.kind === 'page') {
      if (view.href.startsWith('/admin/')) assert.ok(sections.has(view.href.split('/')[3].split('?')[0]), id);
      assert.equal(adminEmbedAllowed(new Request('https://ekodi.kr' + view.href)), true, id);
    }
    if (view.kind === 'pages') for (const [, href] of view.pages) assert.equal(adminEmbedAllowed(new Request('https://ekodi.kr' + href)), true, href);
    if (view.kind === 'site') assert.ok(sitesForView(catalog.sites, view.keys).length, id);
  }
});
test('names are short, and the menu draws its own tabs instead of a second strip', () => {
  assert.equal(shortModuleName('회의록 모듈 AI'), '회의록'); assert.equal(shortModuleName('외부 API 연동 엔진'), '외부 API'); assert.equal(shortModuleName('OpenAI 연동'), 'OpenAI');
  assert.equal(ADMIN_MENUS.find((m) => m.id === 'engines').ownTabs, true);
  assert.match(read('admin-sidebar.js'), /activeMenu\?\.menu\?\.ownTabs \? \[\]/);
});
test('embedding stays closed except for listed screens, with the marker, on ekodi.kr, for ekodi.kr itself', async () => {
  const entry = withAdminEmbed({ fetch: async () => new Response('<p>x', { headers: { 'content-type': 'text/html', 'x-frame-options': 'DENY', 'content-security-policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'self'" } }) });
  const get = (url, init) => entry.fetch(new Request(url, init));
  const open = await get('https://ekodi.kr/admin/services/points?embed=admin');
  assert.equal(open.headers.get('content-security-policy'), "default-src 'self'; frame-ancestors 'self'; base-uri 'self'"); assert.equal(open.headers.get('x-frame-options'), 'SAMEORIGIN');
  for (const url of ['https://ekodi.kr/admin/services/points', 'https://ekodi.kr/admin/?embed=admin', 'https://ekodi.kr/auth/?embed=admin', 'https://ekodi.kr/pay/?embed=admin', 'https://other.kr/admin/services/points?embed=admin'])
    assert.equal((await get(url)).headers.get('x-frame-options'), 'DENY', url);
});
test('a permission notice is shown inside the tab instead of a blank frame; redirects are untouched', async () => {
  const at = (status) => withAdminEmbed({ fetch: async () => new Response(status === 302 ? null : '<p>x', { status, headers: { 'content-type': 'text/html', 'x-frame-options': 'DENY' } }) }).fetch(new Request('https://ekodi.kr/guro/manage?embed=admin'));
  assert.equal((await at(403)).headers.get('x-frame-options'), 'SAMEORIGIN'); assert.equal((await at(403)).status, 403);
  assert.equal((await at(302)).headers.get('x-frame-options'), 'DENY');
});
test('super admins open every site: an unregistered site falls back only for a server-confirmed platform admin', () => {
  const page = read('workspace-admin-page.js');
  assert.match(page, /if\(list\.some\(row=>row\?\.platform_admin_active===true\)\)return\{tenantId:''/);
  const session = read('admin-site-session.js');
  assert.match(session, /session\.token\(\)/); assert.match(session, /RESTORE_WAIT_MS/); assert.match(session, /window\.top !== window\.self/);
});

test('login restore leaves the admin only while the requesting screen is on view, once', async () => {
  const { restoreMemberSession } = await import('../admin-site-session.js');
  const store = new Map(), went = [], keep = {};
  const stubs = { window: {}, sessionStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }, location: { href: 'https://ekodi.kr/admin/services/engine-all', assign: (u) => went.push(u) } };
  stubs.window.top = stubs.window.self = stubs.window;
  for (const [k, v] of Object.entries(stubs)) { keep[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); }
  try {
    assert.equal(restoreMemberSession({ isConnected: true, getClientRects: () => [] }), false);
    assert.equal(restoreMemberSession(), false); assert.equal(went.length, 0); assert.equal(store.size, 0);
    const shown = { isConnected: true, getClientRects: () => [{}] };
    assert.equal(restoreMemberSession(shown), true); assert.match(went[0], /^\/auth\//);
    assert.equal(restoreMemberSession(shown), false); assert.equal(went.length, 1);
  } finally { for (const [k, d] of Object.entries(keep)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; } }
});
test('production menu E2E compares the full registry and still clicks each left-menu target', () => {
  const e2e = read('scripts/verify-admin-production-ui-e2e.mjs');
  assert.match(e2e, /productionOrder\.length !== registryOrder\.length/); assert.match(e2e, /ekodi-admin-member-restore/);
});

test('ADMIN-BOOT-SCREEN-001: admin styles are never a stale root copy and boot shows one notice', () => {
  const services = read('common-services-admin.js');
  assert.match(services, /style\.href='\/admin\/common-services-admin\.css'/); assert.match(services, /styleReady\.then/);
  assert.match(read('confirmation-admin.js'), /'\/admin\/confirmation-admin\.css'/);
  const css = read('admin-shell.css');
  assert.match(css, /data-ekodi-admin-booting\]:not\(\[data-ekodi-admin-ready=true\]\)\{\nbody::before\{content:'관리자 화면을 여는 중입니다'/);
  assert.match(css, /#ekodiAssistBootstrap,#ekodiAssistDock\{visibility:hidden!important\}/);
  const shell = read('admin-authenticated-shell.js');
  assert.ok(shell.indexOf('await Promise.all(W)') > 0 && shell.indexOf('await Promise.all(W)') < shell.lastIndexOf('announceReady()'));
});

test('a module frame stays covered until the chosen admin menu is the one on view', async () => {
  const { frameSettled } = await import('../admin-module-workbench.js');
  const frame = (panels, { ready = 'true', section = 'admins', login = true } = {}) => ({ contentWindow: { EKODIAdminPanels: { current: () => section } }, contentDocument: { documentElement: { dataset: { ekodiAdminReady: ready } }, querySelector: (q) => q === '#loginScreen' ? { hidden: login } : {}, querySelectorAll: () => panels.map((panel) => ({ dataset: { panel }, getClientRects: () => [{}] })) } });
  assert.equal(frameSettled(frame(['finance', 'communication'])), false);
  assert.equal(frameSettled(frame(['admins'], { ready: 'loading' })), false);
  assert.equal(frameSettled(frame(['admins'])), true);
  assert.equal(frameSettled(frame(['finance'], { login: false })), true);
  assert.equal(frameSettled({ contentDocument: { querySelector: () => null } }), true);
});

test('a late administrator panel reopens the requested menu, and the login card waits for the session check', () => {
  const access = read('google-admin-auth.js');
  assert.match(access, /updateBulkState\(\);\s*\/\/[^\n]*\n\s*window\.dispatchEvent\(new CustomEvent\('ekodi-feature-installed', \{ detail: \{ section: 'admins' \} \}\)\)/);
  assert.match(read('admin-menu-layout.js'), /addEventListener\('ekodi-feature-installed',scheduleNav\)/);
  // 로그인 카드가 세션 확인을 기다리는 방식은 test/admin-boot-reveal.test.mjs 가 동작으로 검사한다.
  // 여기서 고정 시간(.6s)을 글자로 못 박아 두었더니 상태 기반으로 고치려면 이 줄을 지워야 했다.
  assert.match(read('admin-shell.css'), /html\[data-ekodi-auth-pending\] #loginScreen\{visibility:hidden\}/);
});

test('ADMIN-MINIMAL-VIEW-001: copy and counters collapse by default, alerts never do', () => {
  const css = read('admin-design-engine.css').split('ADMIN-MINIMAL-VIEW-001')[1];
  assert.ok(css, 'minimal view block');
  assert.match(css, /html:not\(\[data-admin-detail\]\) \.content h2\+p:not\(\[role\],\[class\*="error"\]/);
  assert.match(css, /:not\(:has\(a,button,input,select\)\)/);
  assert.match(css, /\.ekodi-access-metrics/);
  for (const keep of ['finance-note', 'storage-banner', 'devotional-note', 'ekodi-sf-note']) assert.ok(!css.includes(keep), `${keep} stays visible`);
  const runtime = read('admin-menu-runtime.js');
  assert.match(runtime, /설명·현황 보기/); assert.match(runtime, /addEventListener\('storage'/);
  assert.match(read('admin-module-workbench.js'), /const HIDE = \['\.ekodi-cg-watermark'/);
});

test('phone keeps every function and module tab on screen (no sideways scrolling)', () => {
  const css = read('common-services-admin.css');
  assert.match(css, /\.mwb-top,\.mwb-sub\{display:flex;flex-wrap:wrap/);
  assert.doesNotMatch(css, /\.mwb-(?:top|sub)[^}]*(?:flex-wrap:nowrap|overflow-x)/);
});
