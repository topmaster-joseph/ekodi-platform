import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');
const admin=read('auth-site/admin-auth.js');
const bridge=read('auth-site/google-origin-bridge.js');
const html=read('auth-site/google-origin-bridge.html');
const router=read('platform-router-entry-worker.js');
const site=read('site-worker.js');
const build=read('scripts/build.mjs');
test('canonical admin auth resolves the Google origin bridge from the active identity environment',()=>{
  assert.match(admin,/GOOGLE_BRIDGE_ORIGIN=runtime\.authOrigin/);
  assert.match(admin,/window\.open\(target\.href,'ekodi_google_origin_bridge'/);
  assert.match(admin,/event\.origin!==GOOGLE_BRIDGE_ORIGIN/);
  assert.doesNotMatch(admin,/loadGoogleLibrary\(/);
});
test('bridge validates request and returns credential only to canonical EKODI',()=>{
  assert.match(bridge,/targetOrigin:'https:\/\/ekodi\.kr'/);
  assert.match(bridge,/clientId===EXPECTED_CLIENT/);
  assert.match(bridge,/window\.opener\.postMessage/);
  assert.match(html,/accounts\.google\.com\/gsi\/client/);
});
test('canonical auth path owns the Google bridge and the legacy auth host is retired',()=>{
  assert.doesNotMatch(router,/auth\.ekodi\.kr/);
  assert.doesNotMatch(site,/auth\.ekodi\.kr/);
  assert.match(build,/google-origin-bridge\.html/);
  assert.match(admin,/new URL\('\/auth\/google-origin-bridge',GOOGLE_BRIDGE_ORIGIN\)/);
});
test('pre-opened bridge closes itself once the opener left /auth without using it',async()=>{
  const {readFileSync:rf}=await import('node:fs');
  const src=rf(new URL('../auth-site/google-origin-bridge.js',import.meta.url),'utf8');
  assert.match(src,/const closeIfOpenerMovedOn=\(\)=>\{/);
  assert.match(src,/if\(started\)return false;/);
  assert.match(src,/sawAuthPage\|\|Date\.now\(\)-waitStartedAt>6000/);
  assert.match(src,/const notifyReady=\(\)=>\{if\(closeIfOpenerMovedOn\(\)\)return;/);
});
test('pre-opened bridge keeps watching past 15s and closes once the opener finishes signing in (2026-12-07)',()=>{
  const src=read('auth-site/google-origin-bridge.js');
  const adminSrc=read('auth-site/admin-auth.js');
  assert.match(src,/EKODI 창에서 로그인을 진행하고 있습니다/);
  assert.match(src,/if\(closeIfOpenerMovedOn\(\)\)\{clearInterval\(watcher\);return\}/);
  assert.match(src,/Date\.now\(\)-watchStartedAt>600000/);
  assert.match(src,/data\.type==='ekodi-google-origin-bridge-dismiss'/);
  assert.match(adminSrc,/function navigateToAdmin\(result\)\{\n  dismissPreopenedBridge\(\);/);
  assert.match(adminSrc,/type:'ekodi-google-origin-bridge-dismiss'\},GOOGLE_BRIDGE_ORIGIN/);
});

// 소유자 보고 2026-12-06: 이미 로그인한 관리자에게 갈 곳 없는 Google 팝업이 남는다.
//
// 2026-12-12 기록: 이 수정은 PR #11123 으로 12-05 에 올라갔으나 충돌·적색 검사로
// 일주일 묵으며 반영되지 못했다. 그래서 현재 main 위에 다시 세웠다. 묵은 PR 은
// 고쳤다는 기록만 남기고 실제로는 고치지 않는다.
test('already signed-in admin is not shown an orphan Google bridge popup',()=>{
  const direct=read('admin-direct-google.js');
  assert.match(direct,/function hasCentralSession\(\)/);
  assert.match(direct,/auth\.searchParams\.get\('switch'\)!=='1'&&hasCentralSession\(\)\)return;/);
  // 순서가 핵심이다. 팝업이 열린 뒤에 건너뛰면 이미 떠 버린 창이 남는다.
  assert.ok(direct.indexOf('hasCentralSession())return;')<direct.indexOf('popup=openBridge(auth)'),
    '건너뛰기가 팝업을 여는 것보다 뒤에 있다');
  // '다른 계정으로 로그인'(?switch=1)은 그대로 열려야 한다 — 막으면 계정 전환이 불가능해진다.
  assert.match(direct,/switch'\)!=='1'/,'계정 전환 경로까지 막았다');
  const adminAuth=read('auth-site/admin-auth.js');
  assert.match(adminAuth,/closePreopenedBridgeForCentralLogin\(\);\n  return continueWithCentralGoogle\(\);/);
  // 아직 준비 중인 다리 창도 준비되는 즉시 닫는다 — 닫기 전에 열리면 그 창이 남는다.
  assert.match(adminAuth,/if\(closePreopenedOnReady\)\{try\{event\.source\.close\(\)\}catch\{\}return\}/);
});

// ── 글자가 아니라 동작을 본다 ──────────────────────────────────────
//
// 위 시험들은 소스에 그 문장이 있는지만 봤다. 변이 시험을 돌려 보니 세션 판정의
// 속을 비워도(토큰 확인 제거, 사용자 확인 없이 참) 전부 통과했다. 그래서 함수를
// 꺼내 가짜 저장소로 실제로 돌린다.

/** 소스에서 함수 하나를 꺼내 샌드박스에서 돌린다. 이름이 바뀌면 시끄럽게 깨진다. */
function runHasCentralSession(stored) {
  const src = read('admin-direct-google.js');
  const key = src.match(/const CENTRAL_SESSION_KEY='([^']+)'/);
  assert.ok(key, 'CENTRAL_SESSION_KEY 를 찾지 못했다');
  const fn = src.match(/function hasCentralSession\(\)\{[\s\S]*?\n\}/);
  assert.ok(fn, 'hasCentralSession 를 찾지 못했다');
  const localStorage = { getItem: k => (k === key[1] ? stored : null) };
  // eslint-disable-next-line no-new-func
  return Function('localStorage', `const CENTRAL_SESSION_KEY=${JSON.stringify(key[1])};${fn[0]};return hasCentralSession()`)(localStorage);
}

test('중앙 세션 판정: 토큰과 사용자가 모두 있어야 참이다', () => {
  const user = { email: 'joseph@ekodi.kr' };
  // 참이어야 하는 것들
  assert.equal(runHasCentralSession(JSON.stringify({ access_token: 'a', user })), true);
  assert.equal(runHasCentralSession(JSON.stringify({ refresh_token: 'r', user })), true);
  assert.equal(runHasCentralSession(JSON.stringify({ currentSession: { access_token: 'a', user } })), true);

  // 거짓이어야 하는 것들 — 하나라도 참이 되면 로그인하지 않은 사람의 팝업까지 막는다.
  assert.equal(runHasCentralSession(null), false, '저장된 것이 없는데 세션이 있다고 했다');
  assert.equal(runHasCentralSession('null'), false);
  assert.equal(runHasCentralSession('{}'), false, '빈 객체를 세션으로 인정했다');
  assert.equal(runHasCentralSession(JSON.stringify({ user })), false, '토큰 없이 세션으로 인정했다');
  assert.equal(runHasCentralSession(JSON.stringify({ access_token: 'a' })), false, '사용자 없이 세션으로 인정했다');
  assert.equal(runHasCentralSession(JSON.stringify({ access_token: 'a', user: { email: '   ' } })), false,
    '빈 이메일을 사용자로 인정했다');
  assert.equal(runHasCentralSession('깨진 json {{{'), false, '깨진 값에 터졌다');
});

/** 닫기 함수도 꺼내 돌린다. 창 객체는 가짜로 만든다. */
function runClosePreopened({ preopenedRequested, closed = false }) {
  const src = read('auth-site/admin-auth.js');
  const fn = src.match(/function closePreopenedBridgeForCentralLogin\(\)\{[\s\S]*?\n\}/);
  assert.ok(fn, 'closePreopenedBridgeForCentralLogin 를 찾지 못했다');
  const state = { closeCalls: 0 };
  const win = { closed, close() { state.closeCalls += 1; } };
  // eslint-disable-next-line no-new-func
  const run = Function('preopenedRequested', 'preopenedBridgeWindow', 'state', `
    let closePreopenedOnReady=false;
    ${fn[0]};
    closePreopenedBridgeForCentralLogin();
    state.closePreopenedOnReady=closePreopenedOnReady;
    return state;`);
  return run(preopenedRequested, win, state);
}

test('닫기: 미리 열지 않았으면 아무것도 건드리지 않는다', () => {
  const out = runClosePreopened({ preopenedRequested: false });
  assert.equal(out.closeCalls, 0, '열지도 않은 창을 닫으려 했다');
  assert.notEqual(out.closePreopenedOnReady, true, '열지도 않았는데 닫기 표시를 켰다');
});

test('닫기: 미리 열었으면 지금 닫고, 준비되면 닫도록 표시한다', () => {
  const out = runClosePreopened({ preopenedRequested: true });
  assert.equal(out.closeCalls, 1, '떠 있는 창을 닫지 않았다');
  assert.equal(out.closePreopenedOnReady, true, '아직 준비 중인 창을 닫도록 표시하지 않았다');
});

test('닫기: 이미 닫힌 창은 다시 닫지 않는다', () => {
  const out = runClosePreopened({ preopenedRequested: true, closed: true });
  assert.equal(out.closeCalls, 0);
  assert.equal(out.closePreopenedOnReady, true, '그래도 준비되면 닫도록 표시해야 한다');
});
test('admin sign-in shows a visible progress message while it waits',()=>{
  const handoff=read('admin-direct-google.js');
  assert.match(admin,/function progress\(text\)\{notice\(text,'loading'\)\}/);
  const central=admin.slice(admin.indexOf('async function offerCentralGoogleContinue'));
  assert.ok(central.indexOf("progress(`로그인 중입니다…")<central.indexOf("request('/api/ekodi/admin/config')"),'progress must show before the first network wait');
  assert.match(admin,/progress\('로그인 중입니다… 관리자 권한을 확인하고 있습니다\.'\)/);
  assert.match(admin,/progress\('로그인 완료 · 관리자 화면을 여는 중입니다…'\)/);
  assert.match(handoff,/link\.textContent='로그인 중…'/);
  assert.match(handoff,/event\.persisted&&link/);
});
