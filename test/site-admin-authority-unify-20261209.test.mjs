// SITE-ADMIN-AUTHORITY-UNIFY-001 (owner approval 2026-12-09): the EKODI browser proved that a 선교회
// site admin registered in the central login server could open the admin screens but was refused by
// 문서함 (D1 customer_access_grants had no row). The central registry now also counts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  resolveTenantAccessAuthority, centralSiteAdminRole, CENTRAL_SITE_ADMIN_ROLES, WORKSPACE_CENTRAL_SITE,
} from '../tenant-access-authority.js';

const TENANTS = { ekodimission: { id: 11, slug: 'ekodimission', status: 'active' }, cgma: { id: 3, slug: 'cgma', status: 'active' } };
const GRANTS = [
  { tenant_id: 11, email: 'disabled@ekodi.test', role: 'tenant_admin', enabled: 0, expires_at: null },
  { tenant_id: 3, email: 'd1admin@ekodi.test', role: 'admin', enabled: 1, expires_at: null },
];
function db() {
  const st = (sql, args = []) => ({
    bind: (...v) => st(sql, v),
    async first() {
      if (/FROM customer_tenants WHERE slug = \?/.test(sql)) return TENANTS[args[0]] || null;
      if (/admin_google_accounts/.test(sql)) return null;
      if (/FROM customer_access_grants/.test(sql)) return GRANTS.find(g => g.tenant_id === args[0] && g.email === args[1]) || null;
      return null;
    },
    async all() { return { results: [] }; },
    async run() { return { success: true }; },
  });
  return { prepare: sql => st(sql), batch: async items => items.map(() => ({ success: true })), exec: async () => ({}) };
}
function asUser(email, fn) {
  const original = globalThis.fetch;
  globalThis.fetch = async url => String(url).includes('/auth/v1/user')
    ? new Response(JSON.stringify({ id: 'u-' + email, email, email_confirmed_at: '2026-01-01T00:00:00Z' }), { status: 200 })
    : new Response('{}', { status: 404 });
  return Promise.resolve().then(fn).finally(() => { globalThis.fetch = original; });
}
const req = new Request('https://ekodi.kr/api/workspace/documents?tenant=ekodimission', { headers: { authorization: 'Bearer user-token' } });
const central = rows => { const calls = []; const f = async r => { calls.push(r.headers.get('authorization')); return rows; }; f.calls = calls; return f; };

test('a central 선교회 tenant_admin without a D1 grant is accepted as a site admin', async () => {
  const fetchCentral = central([{ site: 'mission', tenant: 'ekodimission', authorization_role: 'tenant_admin' }]);
  const a = await asUser('missionadmin@ekodi.test', () => resolveTenantAccessAuthority(req, { DB: db() }, { tenantSlug: 'ekodimission', fetchCentral }));
  assert.equal(a.ok, true);
  assert.equal(a.scope, 'tenant');
  assert.equal(a.role, 'tenant_admin');
  assert.equal(a.source, 'central-site-access');
  assert.equal(a.canManageAllTenants, false);
  assert.equal(fetchCentral.calls[0], 'Bearer user-token'); // the person's own token, not a service key
});

test('central members, other sites and unknown people stay refused', async () => {
  for (const rows of [
    [{ site: 'mission', authorization_role: 'member' }],
    [{ site: 'church', authorization_role: 'tenant_admin' }],
    [],
  ]) {
    const a = await asUser('someone@ekodi.test', () => resolveTenantAccessAuthority(req, { DB: db() }, { tenantSlug: 'ekodimission', fetchCentral: central(rows) }));
    assert.equal(a.ok, false); assert.equal(a.code, 'TENANT_ACCESS_MANAGE_FORBIDDEN');
  }
});

test('an explicitly disabled D1 grant is not overridden by the central registry', async () => {
  const fetchCentral = central([{ site: 'mission', authorization_role: 'tenant_admin' }]);
  const a = await asUser('disabled@ekodi.test', () => resolveTenantAccessAuthority(req, { DB: db() }, { tenantSlug: 'ekodimission', fetchCentral }));
  assert.equal(a.ok, false);
  assert.equal(fetchCentral.calls.length, 0);
});

test('an existing D1 managing grant is used as before, without asking the central server', async () => {
  const fetchCentral = central([]);
  const a = await asUser('d1admin@ekodi.test', () => resolveTenantAccessAuthority(req, { DB: db() }, { tenantSlug: 'cgma', fetchCentral }));
  assert.equal(a.ok, true); assert.equal(a.role, 'admin'); assert.equal(a.source, undefined);
  assert.equal(fetchCentral.calls.length, 0);
});

test('workspace slugs map to central site keys only through the fixed table', () => {
  assert.deepEqual({ ...WORKSPACE_CENTRAL_SITE }, { ekodichurch: 'church', ekodimission: 'mission', cgma: 'cgma', cheonggye: 'cgma' });
  assert.equal(centralSiteAdminRole([{ site: 'church', authorization_role: 'senior_pastor' }], 'ekodichurch'), 'senior_pastor');
  assert.equal(centralSiteAdminRole([{ site: 'cgma', authorization_role: 'tenant_admin' }], 'ekodimission'), '');
  assert.equal(centralSiteAdminRole('not-a-list', 'cgma'), '');
  assert.ok(!CENTRAL_SITE_ADMIN_ROLES.includes('member'));
  assert.ok(!CENTRAL_SITE_ADMIN_ROLES.includes('platform_admin')); // platform scope keeps its own path
});

test('the central read uses the allowlisted RPC with the publishable key only', () => {
  const src = readFileSync(new URL('../tenant-access-authority.js', import.meta.url), 'utf8');
  assert.match(src, /\/rest\/v1\/rpc\/current_site_activity_contexts/);
  assert.match(src, /sb_publishable_/);
  assert.doesNotMatch(src, /service_role|SUPABASE_SERVICE/);
});

// COMMON-SITE-DOC-ACCESS-001 (owner approval 2026-12-31)
test('동행·투자의 중앙 등록 관리자는 자기 사이트의 전자문서·문서함만 열 수 있다', async () => {
  const run = (tenantSlug, accessItem, rows) => asUser('delegate@ekodi.test', () =>
    resolveTenantAccessAuthority(req, { DB: db() }, { tenantSlug, accessItem, fetchCentral: central(rows) }));
  const admin = t => [{ site: t, tenant: t, authorization_role: 'tenant_admin' }];
  for (const site of ['singles', 'invest']) for (const item of ['edocs', 'documents']) {
    const a = await run(site, item, admin(site));
    assert.equal(a.ok, true, `${site}/${item}`);
    assert.equal(a.scope, 'tenant'); assert.equal(a.tenantSlug, site); assert.equal(a.tenantId, null); assert.equal(a.canManageAllTenants, false);
  }
  assert.equal((await run('invest', 'documents', admin('singles'))).ok, false); // 다른 사이트 관리자
  assert.equal((await run('singles', 'documents', [{ site: 'singles', tenant: 'singles', authorization_role: 'member' }])).ok, false);
  assert.equal((await run('singles', 'documents', [])).ok, false);
  for (const item of ['', 'members', 'finance']) assert.equal((await run('singles', item, admin('singles'))).ok, false, item); // 다른 기능
  assert.equal((await run('learn', 'documents', admin('learn'))).ok, false); // 승인하지 않은 사이트
});
