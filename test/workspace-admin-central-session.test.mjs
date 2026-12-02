import test from 'node:test';
import assert from 'node:assert/strict';
import { workspaceAdminScript } from '../workspace-admin-page.js';

const source = async () => { const s = workspaceAdminScript(); return s instanceof Response ? s.text() : String(s); };

test('운영공간은 같은 출처의 중앙 EKODI 로그인을 이어받아 별도 로그인을 요구하지 않는다', async () => {
  const js = await source();
  assert.match(js, /const CENTRAL_SESSION_KEY='sb-'\+new URL\(SUPABASE_URL\)\.hostname\.split\('\.'\)\[0\]\+'-auth-token'/);
  assert.match(js, /function centralSession\(\)\{try\{if\(sessionStorage\.getItem\(ADMIN_SSO_SUPPRESS_KEY\)==='1'\)return null\}/, '이 탭에서 로그아웃한 경우에는 이어받지 않는다');
  assert.match(js, /function storedSession\(\)\{[^\n]*const central=centralSession\(\)/);
  assert.match(js, /function writeCentralSession\(v\)\{if\(v\?\.source!=='central'\)return;/, '갱신한 토큰을 중앙 세션에 되돌려 써서 중앙 로그인을 끊지 않는다');
  assert.match(js, /if\(s\.source\)session\.source=s\.source;/);
});

test('로그인 전 화면에는 로그아웃 버튼을 보이지 않는다', async () => {
  const js = await source();
  assert.match(js, /function loginPanel\([^)]*\)\{const logoutButton=\$\('workspaceLogout'\);if\(logoutButton\)logoutButton\.hidden=true;/);
});
