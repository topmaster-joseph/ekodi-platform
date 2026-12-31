import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COMMON_SITE_ADMINS, COMMON_SITE_ADMIN_SECTIONS, isCommonSiteAdminPath } from '../common-site-admin.js';
import { siteAdminHubMenuForSite } from '../site-member-menu.js';
import { siteAdminCatalog, SERVICE_SITE_ADMIN_PATHS } from '../site-chrome-runtime.js';
import { isWorkspaceAdminPathShape } from '../workspace-route-policy.js';
import { workspaceAdminScript } from '../workspace-admin-page.js';
import { eligibleSiteImprovementTargets } from '../ekodi-site-improvement-scheduler.js';
import { edocProfile } from '../workspace-edoc-profiles.js';

if (typeof globalThis.HTMLRewriter === 'undefined') globalThis.HTMLRewriter = class { on() { return this; } transform(response) { return response; } };
const { default: router } = await import('../platform-router-entry-worker.js');

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const items = hub => (hub?.groups || []).flatMap(g => g.items);

test('SITE-COMMON-ADMIN-001: 공통 화면은 등록된 메뉴 주소만 맡고 자체 관리 화면은 건드리지 않는다', () => {
  for (const [key, site] of Object.entries(COMMON_SITE_ADMINS)) {
    assert.equal(isCommonSiteAdminPath(`/${key}/admin`), !site.own, key);
    for (const s of COMMON_SITE_ADMIN_SECTIONS) assert.equal(isCommonSiteAdminPath(`/${key}/admin/${s}`), true, `${key}/${s}`);
    assert.equal(isWorkspaceAdminPathShape(`/${key}/admin/overview`), true);
  }
  for (const p of ['/books/admin/royalties', '/publishing/admin/settlement', '/singles/admin', '/invest/admin', '/village/dorim3/admin',
    '/ekodipay/admin/overview', '/constructor/admin/overview', '/photos/admin/finance', '/photos/admin/overview/x', '/admin/services', '/photos'])
    assert.equal(isCommonSiteAdminPath(p), false, p);
  assert.equal(isCommonSiteAdminPath('/ekodilab/admin/finance'), true);
});

test('운영 라우터가 공통 관리 화면을 열고, 마이페이지 프레임에는 본문만 준다', async () => {
  for (const p of ['/photos/admin', '/learn/admin/services', '/singles/admin/overview', '/invest/admin/edocs', '/bible/admin/', '/ekodilab/admin', '/books/admin/services', '/village/admin/overview']) {
    const r = await router.fetch(new Request('https://ekodi.kr' + p), {}, { waitUntil() {} });
    assert.equal(r.status, 200, p);
    assert.match(await r.text(), /data-ekodi-admin-common-engine="workspace"/, p);
  }
  const framed = await (await router.fetch(new Request('https://ekodi.kr/photos/admin/services?embed=my'), {}, { waitUntil() {} })).text();
  assert.match(framed, /data-ekodi-admin-embed="my"/);
});

test('사이트관리 메뉴와 최고관리자 목록이 같은 공통 메뉴를 보인다', () => {
  const { sites } = siteAdminCatalog({ tenants: [{ slug: 'ekodi-lab', name: '에코디연구소', status: 'active' }] });
  for (const [key, site] of Object.entries(COMMON_SITE_ADMINS)) {
    const entry = sites.find(s => s.subject === (site.tenant || key));
    assert.ok(entry, key);
    const keys = items(entry).map(i => i.key);
    for (const k of ['edocs', 'documents', 'services', 'ai-history']) assert.equal(keys.filter(x => x === k).length, 1, `${key}/${k}`);
    if (site.sections !== 'all') assert.equal(keys.includes('home'), Boolean(site.own) && key !== 'gongbang', key); // 공방 업무는 「내 공방」 본문에 있다
  }
  const photos = siteAdminHubMenuForSite('photos', { platformAdmin: true, adminRoot: '/photos/admin' });
  assert.deepEqual(items(photos).map(i => i.href), COMMON_SITE_ADMIN_SECTIONS.map(s => `/photos/admin/${s}?embed=my`));
  assert.equal(siteAdminHubMenuForSite('photos', { adminRoot: '/photos/admin', role: 'member' }), null);
  assert.equal(items(siteAdminHubMenuForSite('photos', { canManage: true, role: 'client_viewer', adminRoot: '/photos/admin' })).some(i => i.key === 'documents'), false);
  assert.equal(SERVICE_SITE_ADMIN_PATHS.learn, '/learn/admin');
  assert.equal(SERVICE_SITE_ADMIN_PATHS.singles, '/singles/admin');
});

test('공통 화면 스크립트는 등록부를 싣고 문법이 맞으며, 전자문서에는 사이트 이름이 나온다', async () => {
  const js = await workspaceAdminScript().text();
  assert.doesNotThrow(() => new Function(js));
  assert.match(js, /const COMMON_SITES=\{"singles"/);
  assert.equal(edocProfile('learn').label, '에코디학습');
});

test('명단 이관은 새 행만 더하고 등록부와 어긋나지 않는다', () => {
  const sql = read('supabase/migrations/20261231140000_common_site_admin_tenants.sql').replace(/--.*$/gm, '');
  assert.doesNotMatch(sql, /\b(update|delete|drop|truncate|grant|revoke)\b/i);
  assert.match(sql, /where not exists \(select 1 from public\.tenants t where t\.slug = v\.slug\)/);
  for (const [, slug, name] of sql.matchAll(/\('([a-z]+)', '([^']+)'\)/g)) assert.equal(COMMON_SITE_ADMINS[slug]?.name, name, slug);
  const fleet = JSON.parse(read('config/site-ai-fleet-inspection.json')).sites;
  for (const [key, site] of Object.entries(COMMON_SITE_ADMINS)) assert.equal(fleet[key]?.tenant, site.tenant || key, key);
});

test('에코디선교회가 정기 자율개선 순번에 들어간다', () => {
  assert.ok(eligibleSiteImprovementTargets().some(s => s.id === 'ekodimission'));
});
