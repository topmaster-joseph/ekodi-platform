import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildAuthorizeRequest,
  chatgptSignInConfig,
  exchangeAuthorizationCode,
  needsRefresh,
  pkceChallenge,
  refreshTokenBundle,
  safeReturnTo,
} from '../chatgpt-signin-provider-adapter.js';
import { resolveAiAccessRoute } from '../ai-access-orchestration.js';
import { createPersonalProvider, personalAiProviders, personalCredentialProviderIds, firstConnectionGuide } from '../personal-ai-provider-registry.js';
import { handleUserAiControl } from '../user-ai-control.js';

const root = new URL('..', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');

test('ChatGPT sign-in stays disabled until OpenAI issues a client ID', () => {
  assert.equal(chatgptSignInConfig({}).enabled, false);
  const config = chatgptSignInConfig({ OPENAI_SIWC_CLIENT_ID:'client_test' });
  assert.equal(config.enabled, true);
  assert.equal(config.redirectUri, 'https://ekodi.kr/api/user-ai/oauth/chatgpt/callback');
  assert.match(config.scopes, /chatgpt\.tokens\.use\.direct/);
  assert.match(config.scopes, /offline_access/);
});

test('authorize request uses PKCE S256, state, nonce and the OpenAI resource', async () => {
  const config = chatgptSignInConfig({ OPENAI_SIWC_CLIENT_ID:'client_test' });
  const url = new URL(await buildAuthorizeRequest(config, { state:'s1', verifier:'v'.repeat(48), nonce:'n1' }));
  assert.equal(url.origin + url.pathname, 'https://auth.openai.com/api/accounts/authorize');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.equal(url.searchParams.get('code_challenge'), await pkceChallenge('v'.repeat(48)));
  assert.equal(url.searchParams.get('state'), 's1');
  assert.equal(url.searchParams.get('resource'), 'https://api.openai.com/v1');
  assert.equal(url.searchParams.has('client_secret'), false);
});

test('return address is limited to EKODI domains (no open redirect)', () => {
  assert.equal(safeReturnTo('https://ekodi.kr/church/'), 'https://ekodi.kr/church/');
  assert.equal(safeReturnTo('https://ekodi.kr.evil.example/x'), 'https://ekodi.kr/my/#personal-ai');
  assert.equal(safeReturnTo('https://evil.example/ekodi.kr'), 'https://ekodi.kr/my/#personal-ai');
  assert.equal(safeReturnTo('javascript:alert(1)'), 'https://ekodi.kr/my/#personal-ai');
});

test('token exchange records plan-usage grant and refresh keeps the refresh token', async () => {
  const config = chatgptSignInConfig({ OPENAI_SIWC_CLIENT_ID:'client_test' });
  let posted = '';
  const fetchImpl = async (url, options) => { posted = options.body; return new Response(JSON.stringify({ access_token:'at1', refresh_token:'rt1', expires_in:3600, scope:'openid offline_access chatgpt.tokens.use.direct' }), { status:200 }); };
  const bundle = await exchangeAuthorizationCode(config, { code:'c1', verifier:'v1' }, fetchImpl);
  assert.equal(bundle.planUsage, true);
  assert.match(posted, /grant_type=authorization_code/);
  assert.match(posted, /code_verifier=v1/);
  const denied = await exchangeAuthorizationCode(config, { code:'c1', verifier:'v1' }, async () => new Response(JSON.stringify({ access_token:'at', scope:'openid profile email' }), { status:200 }));
  assert.equal(denied.planUsage, false);
  assert.equal(needsRefresh({ access_token:'a', expires_at:Date.now() + 10_000 }), true);
  const refreshed = await refreshTokenBundle(config, bundle, async () => new Response(JSON.stringify({ access_token:'at2', expires_in:3600 }), { status:200 }));
  assert.equal(refreshed.access_token, 'at2');
  assert.equal(refreshed.refresh_token, 'rt1');
});

test('registry exposes ChatGPT account as a once-connected personal credential', async () => {
  assert.ok(personalCredentialProviderIds().includes('chatgpt-plan'));
  assert.equal(personalAiProviders().find(p => p.id === 'chatgpt-plan')?.kind, 'personal-oauth');
  assert.equal(firstConnectionGuide(['chatgpt-plan']), null);
  let request = null;
  const provider = createPersonalProvider('chatgpt-plan', { accessToken:'oauth-token-abc', fetchImpl:async (url, options) => { request = { url, options }; return new Response(JSON.stringify({ id:'r1', model:'gpt', output_text:'ChatGPT 플랜 응답' }), { status:200 }); } });
  const result = await provider.invoke({ message:'안녕하세요' });
  assert.equal(result.text, 'ChatGPT 플랜 응답');
  assert.equal(request.options.headers.authorization, 'Bearer oauth-token-abc');
  assert.equal(JSON.parse(request.options.body).metadata.ekodi_funding, 'personal-chatgpt-plan');
});

test('a selected personal account is used directly instead of the web hand-off', () => {
  const base = { mode:'auto', intent:'interactive', surface:'user', aiRequired:true, hasPersonalApi:true, personalApiAllowed:true, personalWebAvailable:true, sponsoredAvailable:false, sponsoredRemaining:0 };
  assert.equal(resolveAiAccessRoute(base).route, 'personal-web');
  assert.equal(resolveAiAccessRoute({ ...base, personalAccountSelected:true }).route, 'personal-api');
  assert.equal(resolveAiAccessRoute({ ...base, personalAccountSelected:true, personalApiAllowed:false }).route, 'personal-web');
  assert.equal(resolveAiAccessRoute({ ...base, personalAccountSelected:true, mode:'off' }).route, 'core-only');
});

test('callback with unknown state redirects safely without touching credentials', async () => {
  const statements = [];
  const db = {
    prepare(sql) { const stmt = { sql, args:[], bind(...args) { stmt.args = args; return stmt; }, first:async () => null, run:async () => { statements.push(sql); return {}; }, all:async () => ({ results:[] }) }; return stmt; },
    batch:async () => [],
  };
  const response = await handleUserAiControl(new Request('https://ekodi.kr/api/user-ai/oauth/chatgpt/callback?state=nope&code=x'), { DB:db, OPENAI_SIWC_CLIENT_ID:'c' });
  assert.equal(response.status, 302);
  assert.match(response.headers.get('location'), /^https:\/\/ekodi\.kr\/my\/#ekodi-ai=chatgpt-expired$/);
  assert.equal(statements.some(sql => /user_ai_credentials/.test(sql)), false);
});

test('shared shell bundles the personal AI switch on every site without reviving the bottom box', () => {
  const worker = read('ekodi-shell-worker.js');
  assert.match(worker, /personalAiUrl\.pathname='\/personal-ai-switch\.js'/);
  assert.match(worker, /\$\{personalAi\}\\n`/);
  const sw = read('shell/personal-ai-switch.js');
  assert.match(sw, /window\.EKODIPersonalAI=Object\.freeze/);
  assert.match(sw, /oauth\/chatgpt\/start/);
  assert.match(sw, /ekodiShellSurface==='admin'/);
  assert.doesNotMatch(sw, /data-ekodi-user-ai-entry=/);
  assert.doesNotMatch(sw, /localStorage\.setItem/);
  assert.match(read('shell/user-ai-entry.js'), /__EKODI_USER_AI_ENTRY_RETIRED__/);
});

// Owner decision 2026-12-02: ChatGPT 로그인(client ID)이 열리기 전에는 API 키 연결을 먼저 보여 준다.
// 로그인이 열리면 다시 로그인 우선 + API 키는 접힌 고급 항목.
test('connection UI is login-first when ChatGPT sign-in is open, API-key-first until then', () => {
  const ui = read('my/user-ai-provider-ui.js');
  assert.match(ui, /data-login-first/);
  assert.match(ui, /signInOpen \? '' : ' open'/);
  assert.match(ui, /signInOpen \? '고급: API 키로 연결 \(선택\)' : 'API 키로 연결 \(지금 사용 가능\)'/);
  assert.match(ui, /signInOpen \? oauthBlock \+ apiSection : apiSection \+ oauthBlock/);
  // 승인 전 비활성 ChatGPT 로그인 카드는 숨기고, 웹 AI는 한 줄 바로가기로 보여 준다.
  assert.match(ui, /provider\.connected \|\| provider\.signInAvailable/);
  assert.match(ui, /data-personal-ai-weblinks/);
  assert.doesNotMatch(ui, /function webProviderCard/);
  assert.equal(firstConnectionGuide([]).recommendedProvider, 'chatgpt-plan');
  assert.match(firstConnectionGuide([]).steps[0], /ChatGPT로 로그인/);
  const closed = firstConnectionGuide([], { chatgptSignInEnabled:false });
  assert.equal(closed.recommendedProvider, 'openai-api');
  assert.match(closed.steps[1], /API 키로 연결/);
  assert.equal(firstConnectionGuide(['openai-api'], { chatgptSignInEnabled:false }), null);
});

test('personal AI picker styles survive style-src self CSP and render as a mobile sheet', () => {
  const sw = read('shell/personal-ai-switch.js');
  assert.match(sw, /new CSSStyleSheet\(\)/);
  assert.match(sw, /styleSheet\.replaceSync\(STYLE\)/);
  assert.match(sw, /document\.adoptedStyleSheets=\[\.\.\.document\.adoptedStyleSheets,styleSheet\]/);
  assert.ok(sw.indexOf('adoptedStyleSheets') < sw.indexOf("document.createElement('style')"), 'CSSOM sheet must be tried before the inline <style> fallback');
  assert.match(sw, /@media \(max-width:600px\)\{\s*\.ekodi-pai-backdrop\{align-items:flex-end;padding:0\}/);
  assert.match(sw, /env\(safe-area-inset-bottom/);
  assert.match(sw, /className:'ekodi-pai-x'/);
  assert.match(sw, /className:'ekodi-pai-badge',textContent:T\('사용 중','In use'\)/);
  assert.doesNotMatch(sw, /textContent:id===current\?'●':'○'/);
});
