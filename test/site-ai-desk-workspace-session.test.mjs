import test from 'node:test';
import assert from 'node:assert/strict';
import { siteAiDeskAsset } from '../site-ai-desk-ui.js';

// 2026-12-07 logged-in EKODI browser proof: a site admin who signed in on the site-admin page
// (session kept in sessionStorage 'ekodi-workspace-admin-session') got 401 from /api/site-ai/status,
// because the desk only read the central sb-*-auth-token storage.
async function tokenFn() {
  const js = await siteAiDeskAsset(new Request('https://ekodi.kr/site-ai-desk.js')).text();
  const start = js.indexOf('function token(){');
  const end = js.indexOf('\nfunction el(');
  return js.slice(start, end);
}
function run(src, session, local = {}) {
  const store = (o) => ({ getItem: (k) => (k in o ? o[k] : null), get length() { return Object.keys(o).length; }, key: (i) => Object.keys(o)[i] });
  const fn = new Function('document', 'sessionStorage', 'localStorage', `${src};return token();`);
  return fn({ documentElement: { dataset: {} } }, store(session), store(local));
}

test('site AI desk uses the site-admin login session when there is no central session', async () => {
  const src = await tokenFn();
  const future = Math.floor(Date.now() / 1000) + 3600;
  assert.equal(run(src, { 'ekodi-workspace-admin-session': JSON.stringify({ accessToken: 'ws-token', expiresAt: future }) }), 'ws-token');
});

test('expired site-admin session is ignored; central session still wins', async () => {
  const src = await tokenFn();
  const past = Math.floor(Date.now() / 1000) - 10, future = Math.floor(Date.now() / 1000) + 3600;
  assert.equal(run(src, { 'ekodi-workspace-admin-session': JSON.stringify({ accessToken: 'old', expiresAt: past }) }), '');
  assert.equal(run(src,
    { 'ekodi-workspace-admin-session': JSON.stringify({ accessToken: 'ws-token', expiresAt: future }) },
    { 'sb-renzehysxirjilvdxacv-auth-token': JSON.stringify({ access_token: 'central', expires_at: future }) }), 'central');
});

test('desk waits for a session instead of calling /status anonymously, and can rebuild after a refusal', async () => {
  const js = await siteAiDeskAsset(new Request('https://ekodi.kr/site-ai-desk.js')).text();
  const load = js.slice(js.indexOf('async function load('), js.indexOf('async function propose('));
  assert.match(load, /^async function load\(show=false\)\{if\(!token\(\)\)\{awaitSession\(\);return\}/);
  assert.match(load, /root\?\.remove\(\);root=null;return/);
  assert.match(js, /function awaitSession\(\)\{if\(sessionWaits\+\+>=30\)return;setTimeout/);
  new Function(js.replace(/^\(\(\)=>\{/, '(()=>{return;')); // still parses as a script
});
