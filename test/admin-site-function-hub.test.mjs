import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  SITE_FUNCTIONS, SITE_FUNCTION_SECTIONS, classifySiteAdminItem, flattenSiteAdminHub, siteFunctionItems,
  sitesForFunction, siteFunctionMatrix, orderSitesByPreference, commonSectionForItem,
} from '../admin-site-functions.js';
import { siteAdminCatalog } from '../site-chrome-runtime.js';
import { ADMIN_MENU_GROUPS, ADMIN_MENUS, getAdminMenuItem, adminMenusForGroup } from '../admin-menu-registry.js';
import { PLATFORM_ADMIN_MY_MENU } from '../site-member-menu.js';
import { adminMenuMatches } from '../admin-menu-search.js';

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), 'utf8');
const TENANTS = ['cgma', 'mnubiz', 'ekodi-church', 'ekodi-biz', 'gongbang', 'pizzamaru'].map((slug) => ({ slug, name: slug, status: 'active' }));

test('ADMIN-SITE-FUNCTION-HUB-001: platform menus first, 사이트별 기능 last', () => {
  assert.equal(ADMIN_MENU_GROUPS.at(-1).id, 'sites');
  assert.equal(ADMIN_MENU_GROUPS.at(-1).labels.ko, '사이트별 기능');
  assert.equal(ADMIN_MENU_GROUPS[0].id, 'home');
  const sites = adminMenusForGroup('sites').map((m) => m.id);
  for (const f of SITE_FUNCTIONS) {
    assert.ok(sites.includes(f.section), `${f.section} is a left menu`);
    const item = getAdminMenuItem(f.section);
    assert.equal(item.group, 'sites'); assert.equal(item.superAdminOnly, true);
  }
  assert.ok(sites.includes('site-fn-all') && sites.includes('site-fn-compare') && sites.includes('site-class-all'));
  assert.deepEqual(PLATFORM_ADMIN_MY_MENU.map((g) => g.id), ADMIN_MENU_GROUPS.map((g) => g.id));
});

test('사이트관리 메뉴 키는 기능 분류로 나뉘고, 모르는 키는 이름으로·그래도 모르면 기타로', () => {
  assert.equal(classifySiteAdminItem({ key: 'people' }), 'members');
  assert.equal(classifySiteAdminItem({ key: 'checkin' }), 'events');
  assert.equal(classifySiteAdminItem({ key: 'marketing' }), 'ai');
  assert.equal(classifySiteAdminItem({ key: 'ledger' }), 'finance');
  assert.equal(classifySiteAdminItem({ key: 'pos' }), 'commerce');
  assert.equal(classifySiteAdminItem({ key: 'sosik' }), 'channels');
  assert.equal(classifySiteAdminItem({ key: 'x-new', label: '경영 AI 도우미' }), 'ai');
  assert.equal(classifySiteAdminItem({ key: 'x-new', label: '알 수 없는 화면' }), 'etc');
  // AI-MODULE-COMMON-SITE-001: AI 맞춤설정은 공통설정 짝 링크를 가진다.
  assert.equal(commonSectionForItem({ key: 'marketing' }, 'ai'), 'promotion-autopost');
  assert.equal(commonSectionForItem({ key: 'x-new', label: '경영 AI' }, 'ai'), 'ai-settings');
  for (const s of ['promotion-autopost', 'ai-settings', 'promotion-channels', 'participation', 'finance']) assert.ok(getAdminMenuItem(s), `${s} exists`);
});

test('flatten keeps only same-origin hrefs and the site-admin tab order, once per key', () => {
  const items = flattenSiteAdminHub([
    { id: 'a', label: 'A', items: [{ key: 'people', label: '교적', href: '/ekodichurch/admin/people?embed=my' }, { key: 'evil', label: 'x', href: 'https://evil.example/' }, { key: 'proto', label: 'y', href: '//evil.example' }] },
    { id: 'b', label: 'B', items: [{ key: 'people', label: 'dup', href: '/x' }, { key: 'worship', label: '예배', href: '/ekodichurch/my/?tab=prep', top: true }] },
  ]);
  assert.deepEqual(items.map((i) => i.key), ['people', 'worship']);
  assert.equal(items[1].top, true);
});

test('server catalog reuses the site-admin tab calculation for every site (super admin)', () => {
  const catalog = siteAdminCatalog({ tenants: TENANTS });
  const subjects = catalog.sites.map((s) => s.subject);
  assert.equal(new Set(subjects).size, subjects.length, 'no duplicate site');
  assert.ok(subjects.includes('ekodi-church'));
  assert.ok(subjects.includes('ekodimission'));
  assert.ok(!subjects.includes('mission'), 'mission alias collapses into ekodimission');
  assert.ok(!subjects.includes('jadam'), 'retired site is not listed');
  const church = catalog.sites.find((s) => s.subject === 'ekodi-church');
  assert.equal(church.siteEntry, '/ekodichurch/my/?tab=site');
  const keys = siteFunctionItems(church).map((i) => i.key);
  for (const k of ['care', 'attendance', 'ledger', 'roster', 'sosik', 'publishing', 'marketing']) assert.ok(keys.includes(k), k);
  for (const s of catalog.sites) for (const i of siteFunctionItems(s)) assert.match(i.href, /^\/(?!\/)/);
  const pizza = catalog.sites.find((s) => s.subject === 'pizzamaru');
  assert.ok(siteFunctionItems(pizza, 'commerce').length > 0);
});

test('function site list puts sites with that function first; matrix counts every function', () => {
  const catalog = siteAdminCatalog({ tenants: TENANTS });
  const rows = sitesForFunction(catalog.sites, 'commerce');
  const firstUnavailable = rows.findIndex((r) => !r.available);
  assert.ok(firstUnavailable > 0);
  assert.ok(rows.slice(firstUnavailable).every((r) => !r.available));
  const ordered = orderSitesByPreference(rows, { favorites: [rows.at(-1).subject], recent: [] });
  assert.equal(ordered.at(-1).available, false, 'favorite cannot lift a site without the function above available ones');
  const matrix = siteFunctionMatrix(catalog.sites);
  for (const r of matrix) assert.equal(Object.values(r.counts).reduce((a, b) => a + b, 0), r.total);
});

test('admin-catalog endpoint is super-admin only and read-only', async () => {
  const src = await read('site-chrome-runtime.js');
  const block = src.slice(src.indexOf("if(path==='/v1/site-chrome/admin-catalog')"), src.indexOf("const subjectKey=canonicalSiteSubject(url.searchParams.get('subject_key'));"));
  assert.match(block, /request\.method!=='GET'/);
  assert.match(block, /AUTH_REQUIRED/);
  assert.match(block, /isPlatformAdmin\(who\)\)\)return json\(\{error:'PLATFORM_ADMIN_REQUIRED'\},403\)/);
  assert.doesNotMatch(block, /INSERT|UPDATE|DELETE/);
});

test('hub panel: super-admin gate, same-origin embed frame, URL state, AI common pairing, published assets', async () => {
  const [hub, registry, build, routes, policy] = await Promise.all([read('admin-site-function-hub.js'), read('admin-menu-registry.js'), read('scripts/build.mjs'), read('admin-canonical-routes.js'), read('config/admin-menu-audience-policy.json')]);
  assert.match(hub, /session\?\.role !== 'super_admin'\) return deny\(\)/);
  assert.match(hub, /\/workspace-api\/v1\/site-chrome\/admin-catalog/);
  assert.match(hub, /searchParams\.set\('site'/);
  assert.match(hub, /commonSectionForFunction/);
  assert.match(hub, /item\.top\) \{ window\.open\(item\.href, '_blank', 'noopener'\)/);
  assert.match(hub, /try \{ localStorage\.setItem/);
  assert.match(registry, /import '\.\/admin-site-function-hub\.js';/);
  assert.match(registry, /import '\.\/admin-menu-search\.js';/);
  for (const f of ['admin-site-function-hub.js', 'admin-site-functions.js', 'admin-menu-search.js']) assert.ok(build.includes(`'${f}'`), f);
  const audience = JSON.parse(policy);
  for (const s of SITE_FUNCTION_SECTIONS) {
    assert.ok(routes.includes(`'${s}':'sites'`), `${s} route`);
    assert.equal(audience.classification.entries[s]?.audience, 'platform-super-admin', `${s} audience`);
  }
});

test('menu search matches ignoring spaces and middle dots', () => {
  assert.equal(adminMenuMatches('결제·정산', '결제정산'), true);
  assert.equal(adminMenuMatches('AI 운영센터', 'ai운영'), true);
  assert.equal(adminMenuMatches('도메인', '결제'), false);
  assert.equal(adminMenuMatches('무엇이든', ''), true);
});

test('sites menus are unique sections (no menu owns another menu section)', () => {
  const seen = new Set();
  for (const m of ADMIN_MENUS) for (const s of m.sections) { assert.ok(!seen.has(s), s); seen.add(s); }
});
