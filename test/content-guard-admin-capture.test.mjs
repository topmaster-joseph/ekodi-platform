import test from 'node:test';
import assert from 'node:assert/strict';
import { CONTENT_GUARD_SCRIPT, CONTENT_PROTECTION_VERSION } from '../content-protection-policy.js';

// 브라우저 없이 가드를 실행하는 최소 DOM: 창 포커스 이탈·화면 숨김·PrintScreen 후 흐림(ekodi-cg-shielded) 여부만 본다.
function run(pathname, attrs = {}) {
  const classes = new Set(); const handlers = {}; const winHandlers = {}; let clip = null;
  const el = () => ({ className:'', style:{}, isConnected:true, setAttribute(){}, getAttribute(){ return null; }, appendChild(){}, append(){}, remove(){} });
  const root = { classList:{ add:c => classes.add(c), remove:c => classes.delete(c), contains:c => classes.has(c) }, getAttribute:k => attrs[k] ?? null, setAttribute:(k, v) => { attrs[k] = v; } };
  const doc = { documentElement:root, body:{ ...el(), classList:{ contains:() => false } }, activeElement:null, visibilityState:'visible', readyState:'complete',
    querySelector:() => null, createElement:el, addEventListener:(t, fn) => { handlers[t] = fn; } };
  const win = { addEventListener:(t, fn) => { winHandlers[t] = fn; }, setTimeout:fn => fn(), MutationObserver:class { observe(){} } };
  const fn = new Function('window','document','location','navigator','setTimeout','clearTimeout','setInterval','MutationObserver', CONTENT_GUARD_SCRIPT);
  fn(win, doc, { pathname }, { clipboard:{ writeText:v => { clip = v; return Promise.resolve(); } } }, (f, ms) => { if (!ms) f(); return 0; }, () => {}, () => 0, class { observe(){} });
  return { shielded:() => classes.has('ekodi-cg-shielded'), blur:() => winHandlers.blur?.(), focus:() => winHandlers.focus?.(),
    hide:() => { doc.visibilityState = 'hidden'; handlers.visibilitychange?.(); }, printScreen:() => handlers.keyup?.({ key:'PrintScreen' }), clip:() => clip };
}

test('관리자 화면은 캡처 때 흐리게 하지 않는다(워터마크만 유지)', () => {
  assert.equal(CONTENT_PROTECTION_VERSION, 'v4');
  for (const path of ['/cgma/admin/accounting', '/admin', '/cgma/admin']) {
    const g = run(path);
    g.blur(); assert.equal(g.shielded(), false, path + ' blur');
    g.hide(); assert.equal(g.shielded(), false, path + ' hidden');
    g.printScreen(); assert.equal(g.shielded(), false, path + ' PrintScreen'); assert.equal(g.clip(), null);
  }
});

test('회원·열람 보호 화면은 기존처럼 캡처 시 흐림을 유지한다', () => {
  const g = run('/books/read/1');
  g.blur(); assert.equal(g.shielded(), true);
  g.focus(); assert.equal(g.shielded(), false);
  g.printScreen(); assert.equal(g.shielded(), true); assert.match(g.clip(), /EKODI 보호 화면/);
});

test('최고관리자로 로그인하면 어느 보호 화면에서든 캡처·PrintScreen 이 막히지 않는다(2026-12-12)', () => {
  for (const path of ['/my/contacts/', '/edu/', '/books/read/1', '/mail']) {
    const g = run(path, { 'data-ekodi-operator': 'platform' });
    g.blur(); assert.equal(g.shielded(), false, path + ' blur');
    g.hide(); assert.equal(g.shielded(), false, path + ' hidden');
    g.printScreen(); assert.equal(g.shielded(), false, path + ' PrintScreen'); assert.equal(g.clip(), null, path + ' clipboard untouched');
  }
  const member = run('/my/contacts/', { 'data-ekodi-operator': 'site' });
  member.printScreen(); assert.equal(member.shielded(), true, 'only the platform operator mark lifts the shield');
});

test('관리자 화면·최고관리자는 인쇄(PDF 저장)도 허용한다', async () => {
  const { CONTENT_GUARD_STYLE } = await import('../content-protection-policy.js');
  assert.match(CONTENT_GUARD_STYLE, /html\[data-ekodi-content-guard\]:not\(\[data-ekodi-operator="platform"\]\):not\(\[data-ekodi-admin-surface\]\) body:not\(\.ekodi-allow-print\)>\*\{display:none!important\}/);
  const { readFileSync } = await import('node:fs');
  assert.match(readFileSync(new URL('../shell/unified-user-auth.js', import.meta.url), 'utf8'), /setAttribute\('data-ekodi-operator','platform'\)/);
});
