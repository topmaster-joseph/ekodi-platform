// AUTH-HEADER-CONSISTENCY-001 (2026-12-08, owner phone screenshot): the homepage showed its own '로그인'
// button next to the shared header's '전체관리 · 로그아웃'. The homepage button only checked the session once
// at load; a session that arrived or refreshed later (same tab, no 'storage' event) left it stale.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('homepage login button re-checks the session on shared-header and visibility events', () => {
  const s = read('homepage-auth-state.js');
  for (const ev of ["'storage'", "'ekodi:auth-state'", "'focus'", "'pageshow'", "'visibilitychange'"]) assert.ok(s.includes(ev), ev);
  assert.match(s, /window\.EKODIHomepageAuthState = Object\.freeze\(\{ refresh: render \}\)/);
});

test('shared header refreshes the homepage button and hides page-owned login entries while signed in', () => {
  const s = read('shell/unified-user-auth.js');
  const signedIn = s.slice(s.indexOf('AUTH-HEADER-CONSISTENCY-001'), s.indexOf('const cached=displayCache.get(id);'));
  assert.match(signedIn, /window\.EKODIHomepageAuthState\?\.refresh\?\.\(\)/);
  assert.match(signedIn, /\[data-ekodi-page-login\]/);
  assert.match(s, /\[data-ekodi-hidden-by-session="1"\]'\)\)\{own\.hidden=false;/); // restored after logout
});

test('a session written after load turns the homepage 로그인 into My EKODI', () => {
  const store = new Map();
  const listeners = {};
  const login = {
    href: 'https://ekodi.kr/auth/', dataset: {}, lastChild: null, children: [],
    setAttribute() {}, querySelector: () => null,
    replaceChildren(...n) { this.children = n; }, append() {},
  };
  const sandbox = {
    location: { hash: '', pathname: '/', search: '' }, history: { replaceState() {} },
    localStorage: { get length() { return store.size; }, key: i => [...store.keys()][i], getItem: k => store.get(k) ?? null },
    document: { querySelector: () => login, addEventListener() {}, createTextNode: t => ({ t }), createElement: () => ({}) },
    window: { addEventListener: (e, f) => { listeners[e] = f; } },
    URLSearchParams, JSON, Date, Number, Object,
  };
  vm.runInNewContext(read('homepage-auth-state.js'), sandbox);
  assert.equal(login.href, 'https://ekodi.kr/auth/'); // signed out at load
  store.set('sb-renzehysxirjilvdxacv-auth-token', JSON.stringify({ access_token: 'a', user: { id: 'u' }, expires_at: Math.floor(Date.now() / 1000) + 3600 }));
  sandbox.window.EKODIHomepageAuthState.refresh(); // what the shared header now calls on repaint
  assert.equal(login.href, 'https://ekodi.kr/my/');
  assert.equal(login.dataset.ekodiHomeLogin, 'signed-in');
  assert.ok(listeners['ekodi:auth-state'] && listeners.focus && listeners.pageshow);
});

test('homepage locale pass never turns a signed-in My EKODI button back into 로그인', () => {
  const s = read('homepage-ambient.js');
  const at = s.indexOf("const login = nav?.querySelector('.login');");
  const block = s.slice(at, s.indexOf("const actions = document.querySelector('.hero-actions');", at));
  assert.match(block, /if \(login\.dataset\.ekodiHomeLogin !== 'signed-in'\) \{\n\s+login\.textContent = copy\(locale, 'login'\);/);
  assert.match(block, /window\.EKODIHomepageAuthState\?\.refresh\?\.\(\)/);
  // the only unconditional label write in this block is gone
  assert.equal((block.match(/login\.textContent = /g) || []).length, 1);
});
