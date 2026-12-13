// AUTH-INAPP-BROWSER-001 (2026-12-08): 앱 안의 브라우저(카카오톡 등)에서 에코디 로그인을 열면
// Google이 403 disallowed_useragent 로 막는다. 로그인 화면은 기본 브라우저로 넘기거나 안내해야 한다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../auth-site/inapp-browser.js', import.meta.url), 'utf8');
const load = () => { const sandbox = { URL }; vm.runInNewContext(SRC, sandbox); return sandbox.EkodiInAppBrowser; };
const UA = {
  kakaoAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S921N Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36;KAKAOTALK 2410560',
  kakaoIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KAKAOTALK 10.9.0',
  naverAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S921N; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36 NAVER(inapp; search; 2000; 12.10.0)',
  instaIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 Mobile/22B83 Instagram 357.0.0',
  chromeAndroid: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36',
  safariIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S921N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
};
const HREF = 'https://ekodi.kr/auth/?returnTo=%2Fcgma%2Fadmin%2Faccounting';

test('normal browsers are left alone', () => {
  const m = load();
  for (const k of ['chromeAndroid', 'safariIos', 'samsung', 'desktop']) assert.equal(m.plan(UA[k], HREF), null, k);
});

test('KakaoTalk is sent once to the default browser with the same login address (returnTo kept)', () => {
  const m = load();
  for (const k of ['kakaoAndroid', 'kakaoIos']) {
    const p = m.plan(UA[k], HREF);
    assert.equal(p.kind, 'kakaotalk');
    assert.equal(p.auto, 'kakaotalk://web/openExternal?url=' + encodeURIComponent(HREF));
    assert.equal(decodeURIComponent(p.auto.split('url=')[1]), HREF);
    assert.equal(p.button.href, p.auto);
  }
});

test('other Android in-app browsers get a Chrome intent; iOS ones get copy guidance', () => {
  const m = load();
  const n = m.plan(UA.naverAndroid, HREF);
  assert.equal(n.kind, 'naver'); assert.equal(n.auto, '');
  assert.equal(n.button.href, 'intent://ekodi.kr/auth/?returnTo=%2Fcgma%2Fadmin%2Faccounting#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=' + encodeURIComponent(HREF) + ';end');
  const i = m.plan(UA.instaIos, HREF);
  assert.equal(i.kind, 'instagram'); assert.equal(i.button, null); assert.equal(i.copy, true);
});

test('auto-redirect happens only once per tab and never on normal browsers', () => {
  assert.match(SRC, /const TRIED_KEY = 'ekodi-inapp-external-tried'/);
  // only after the page has loaded, so a WebView that does not handle the scheme still shows the login page
  assert.match(SRC, /root\.addEventListener\('load', go, \{ once: true \}\)/);
  assert.match(SRC, /root\.setTimeout\(\(\) => \{ try \{ root\.location\.href = p\.auto; \} catch \{\} \}, 600\)/);
  assert.doesNotMatch(SRC, /if \(!tried\) root\.location\.href = p\.auto;/);
  // other login methods are not hidden
  assert.doesNotMatch(SRC, /googleButtonHost|federatedButtonHost|display\s*=\s*'none'/);
});

test('central login page loads the guard early and the router serves it uncached', () => {
  const html = readFileSync(new URL('../auth-site/index.html', import.meta.url), 'utf8');
  const a = html.indexOf('/auth-bootstrap.js'), b = html.indexOf('/inapp-browser.js?v=20261208-inapp-2');
  assert.ok(a > 0 && b > a && b < html.indexOf('</head>'));
  const router = readFileSync(new URL('../canonical-surface-router.js', import.meta.url), 'utf8');
  assert.match(router, /const AUTH_ASSETS=new Set\(\['\/auth\.js','\/auth-bootstrap\.js','\/inapp-browser\.js',/);
  assert.match(router, /const AUTH_CRITICAL_ASSETS=new Set\(\['\/auth\.js','\/auth-bootstrap\.js','\/inapp-browser\.js',/);
  assert.match(readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8'), /'auth-bootstrap\.js', 'inapp-browser\.js',/);
});

test('KakaoTalk profiles exist in the worker and can be dispatched', async () => {
  const wf = readFileSync(new URL('../.github/workflows/ekodi-background-browser-worker.yml', import.meta.url), 'utf8');
  assert.match(wf, /          - desktop\n          # AUTH-INAPP-BROWSER-001[^\n]*\n          - kakaotalk-android\n          - kakaotalk-ios\n/);
  const worker = readFileSync(new URL('../scripts/ekodi-background-browser-worker.mjs', import.meta.url), 'utf8');
  assert.match(worker, /'kakaotalk-android': \{[^}]*userAgent:'[^']*; wv\)[^']*KAKAOTALK/);
  assert.match(worker, /'kakaotalk-ios': \{[^}]*userAgent:'[^']*iPhone[^']*KAKAOTALK/);
  // KakaoTalk profiles keep their exact UA; only default profiles get the EKODI verifier token.
  assert.match(worker, /\.\.\.\(device\.userAgent\?\{userAgent:device\.userAgent\}:\{userAgent:`[^`]*HeadlessChrome[^`]*\$\{VERIFIER_UA_TOKEN\}`\}\)/);
});

test('the dispatch input validator also accepts the KakaoTalk profiles', () => {
  const wf = readFileSync(new URL('../.github/workflows/ekodi-background-browser-worker.yml', import.meta.url), 'utf8');
  assert.match(wf, /const allowed=new Set\(\['compact-mobile','mobile-portrait','mobile-landscape','tablet','desktop','kakaotalk-android','kakaotalk-ios'\]\);/);
});
