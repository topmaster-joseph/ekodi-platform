import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  handleAdminGoogleAuth,
  googleIdentitiesOf,
  googleIdentityMatchesAccount,
} from '../admin-google-auth.js';
import { tenantAdminCan, tenantAdminCapabilitiesForRole, tenantAdminNavigationProfile } from '../tenant-admin-policy.js';

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ORIGIN = 'https://ekodi.kr';
const USER_ID = '11111111-1111-4111-8111-111111111111';
const PERSON_ID = '22222222-2222-4222-8222-222222222222';
const SUPER = { id: 7, email: 'topmaster.joseph@gmail.com', role: 'super_admin', status: 'active', google_sub: 'google-sub-1', required_hd: null };

function registryIdentity(provider = 'google', email = SUPER.email, extra = {}) {
  return { id: 'i-' + provider, provider, email, status: 'active', is_current: true, ...extra };
}

function fakeDb(accounts = [SUPER]) {
  const audits = [];
  const db = {
    audits,
    batch: async () => [],
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...values) { args = values; return stmt; },
        async run() {
          if (/INSERT INTO admin_audit|INSERT INTO audit/i.test(sql)) audits.push(args);
          return { meta: { last_row_id: 99 } };
        },
        async all() { return { results: [] }; },
        async first() {
          if (/DELETE FROM ekodi_admin_login_challenges/.test(sql)) return { nonce_hash: 'x' };
          if (/FROM admin_google_accounts/.test(sql)) return accounts.find(row => row.email === args[0]) || null;
          if (/FROM admins WHERE email/.test(sql)) {
            const row = accounts.find(item => item.email === args[0]);
            return row ? { id: row.id, email: row.email, role: row.role } : null;
          }
          return null;
        },
      };
      return stmt;
    },
  };
  return db;
}

function withFetch(user, { platformAdmin = true, verifiedEmails = [SUPER.email], identities = [registryIdentity()] } = {}) {
  const original = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const href = String(url);
    const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (href.endsWith('/auth/v1/user')) return reply(user);
    if (href.includes('/rpc/current_ekodi_billing_identity')) return reply({ person_id: PERSON_ID, ekodi_id: 'EK-1', auth_user_ids: [USER_ID], verified_emails: verifiedEmails });
    if (href.includes('/access-api/platform-authority')) return reply({ platformAdmin });
    if (href.endsWith('/identity-api/identities')) return reply({ person: { id: PERSON_ID }, identities });
    throw new Error('unexpected fetch ' + href);
  };
  return () => { globalThis.fetch = original; };
}

async function consoleLogin(user, options = {}) {
  const restore = withFetch(user, options);
  try {
    const db = fakeDb(options.accounts);
    const env = { DB: db, ALLOWED_ORIGINS: ORIGIN, GOOGLE_IDENTITY_ORIGIN: ORIGIN, EKODI_ADMIN_FEDERATED_LOGIN_ENABLED: 'true' };
    const request = new Request(`${ORIGIN}/api/ekodi/admin/login`, {
      method: 'POST',
      headers: { origin: ORIGIN, authorization: 'Bearer central-access-token', 'content-type': 'application/json' },
      body: JSON.stringify({ nonce: 'a'.repeat(48), returnTo: options.returnTo || 'https://ekodi.kr/admin/' }),
    });
    const response = await handleAdminGoogleAuth(request, env);
    return { status: response.status, body: await response.json() };
  } finally { restore(); }
}

// EKODI's Google login issues a Supabase *email* session: no provider "google" here.
const baseUser = () => ({ id: USER_ID, email: SUPER.email, email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: { provider: 'email' }, identities: [] });

test('중앙 EKODI 로그인이 같은 등록 Google 계정이면 관리자 화면에 다시 로그인하지 않는다', async () => {
  const result = await consoleLogin(baseUser());
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.role, 'super_admin');
  assert.equal(result.body.provider, 'ekodi');
  assert.ok(result.body.token);
});

test('카카오·네이버 세션은 서버가 최고관리자로 확인하지 않으면 관리자 화면에서 거절된다', async () => {
  // 같은 Person에 Google이 연결돼 있어도 이번 세션이 카카오로 들어왔고, 플랫폼 권한이 없으면 거절.
  const result = await consoleLogin(baseUser(), { platformAdmin: false, identities: [registryIdentity('kakao'), registryIdentity('google', SUPER.email, { is_current: false })] });
  assert.equal(result.status, 403);
  assert.equal(result.body.code, 'ADMIN_CONSOLE_GOOGLE_ONLY');
});

test('헤더에 전체관리를 보여 준 서버 확인(최고관리자)은 어떤 로그인 경로든 다시 인증하지 않는다 (2026-12-06)', async () => {
  const result = await consoleLogin(baseUser(), { platformAdmin: true, identities: [registryIdentity('kakao'), registryIdentity('google', SUPER.email, { is_current: false })] });
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.equal(result.body.role, 'super_admin');
});

test('최고관리자가 아닌 운영자 계정은 Google 세션이 아니면 계속 거절된다', async () => {
  const OPERATOR = { ...SUPER, id: 8, role: 'operator' };
  const result = await consoleLogin(baseUser(), { platformAdmin: true, accounts: [OPERATOR], identities: [registryIdentity('kakao')] });
  assert.equal(result.status, 403);
  assert.equal(result.body.code, 'ADMIN_CONSOLE_GOOGLE_ONLY');
});

test('등록되지 않은 다른 Google 계정은 거절된다', async () => {
  const result = await consoleLogin(baseUser(), { platformAdmin: false, identities: [registryIdentity('google', 'someone@gmail.com')] });
  assert.equal(result.status, 403);
  assert.equal(result.body.code, 'ADMIN_CONSOLE_GOOGLE_ONLY');
});

test('최고관리자는 서버의 플랫폼 권한 확인이 없으면 이어받기가 거절된다', async () => {
  const result = await consoleLogin(baseUser(), { platformAdmin: false });
  assert.equal(result.status, 403);
  assert.equal(result.body.code, 'PLATFORM_AUTHORITY_REQUIRED');
});

test('Google proof comes from the EKODI login_identities registry of the current session', () => {
  const [google] = googleIdentitiesOf({ identities: [registryIdentity('google', 'TopMaster.Joseph@gmail.com')] });
  assert.equal(google.email, SUPER.email);
  assert.equal(googleIdentityMatchesAccount(google, SUPER), true);
  assert.equal(googleIdentityMatchesAccount(google, { ...SUPER, required_hd: 'ekodi.kr' }), false, 'Workspace 도메인 계정은 직접 Google 인증 유지');
  assert.deepEqual(googleIdentitiesOf({ identities: [registryIdentity('google', SUPER.email, { status: 'detached' })] }), []);
  assert.deepEqual(googleIdentitiesOf({ identities: [registryIdentity('google', SUPER.email, { is_current: false })] }), []);
  assert.deepEqual(googleIdentitiesOf(null), []);
});

test('관리자 로그인 화면은 중앙 로그인이 있으면 Google 재인증 없이 바로 진행하고, switch=1이면 다른 계정을 고를 수 있다', () => {
  const surface = read('auth-site/admin-auth.js');
  assert.match(surface, /관리자 화면으로 바로 이동합니다/);
  assert.match(surface, /if\(!await offerCentralGoogleContinue\(\)\)\{await prepare\(\);await showEkodiAlternative\(\);\}/);
  assert.match(surface, /params\.get\('switch'\)==='1'/, '다른 계정으로 로그인 경로 유지');
  // 관리자 진입 스크립트는 첫 화면 용량 한도(44.5KB) 안에서 변경하지 않는다.
  assert.doesNotMatch(read('admin-central-handoff.js'), /autoSso|ekodi-admin-continue/);
});

test('최고관리자는 모든 사이트 관리자 화면에서 전체 권한과 전체 메뉴를 가진다', () => {
  assert.deepEqual([...tenantAdminCapabilitiesForRole('super_admin')], ['*']);
  assert.equal(tenantAdminCan('super_admin', 'tenant.finance.manage'), true);
  assert.equal(tenantAdminCan('super_admin', 'tenant.access.manage'), true);
  assert.equal(tenantAdminNavigationProfile('super_admin'), 'delegated-manager');
  // 사이트 관리자는 자기 역할의 메뉴만: 마케터는 재정·권한 관리 불가.
  assert.equal(tenantAdminCan('marketer', 'tenant.finance.manage'), false);
  assert.equal(tenantAdminCan('marketer', 'tenant.access.manage'), false);
});

test('사이트 관리자 화면은 중앙 EKODI 로그인을 이어받고 로그아웃한 탭에서만 멈춘다', () => {
  for (const [path, suppress] of [
    ['church-pastor-admin-page.js', 'ekodi-church-admin-sso-suppress-v1'],
    ['site-history-admin-page.js', 'ekodi-church-admin-sso-suppress-v1'],
    ['business/app.js', 'ekodi-business-sso-suppress-v1'],
    ['management/app.js', 'ekodi-management-sso-suppress-v1'],
  ]) {
    const source = read(path);
    assert.match(source, /sb-renzehysxirjilvdxacv-auth-token/, path);
    assert.ok(source.includes(suppress), path);
    assert.match(source, /function writeCentralSession\(/, path);
  }
  // 갱신 시 source를 보존해야 중앙 세션의 갱신 토큰이 끊기지 않는다.
  assert.match(read('business/app.js'), /if\(state\.session\?\.source\)data\.source=state\.session\.source;saveSession\(data\)/);
  assert.match(read('church-pastor-admin-page.js'), /const source=s\.source;s=normalize\(d,s\);if\(source\)s\.source=source;save\(s\)/);
});
