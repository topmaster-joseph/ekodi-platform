import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JOIN_URL } from '../cgma-member-admin.js';

// 2026-12-07 owner request (mobile screenshot of /cgma/admin/member).
test('member admin shows the 정회원 가입신청 link with a copy button', () => {
  const ui = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  assert.equal(JOIN_URL, 'https://cgma.or.kr/member/?apply=1');
  assert.match(ui, /<a class="button" id="cgmaMemberJoin" href="\$\{JOIN_URL\}" target="_blank" rel="noopener noreferrer"[^>]*>정회원 가입신청 링크 ↗<\/a>/);
  assert.match(ui, /id="cgmaMemberJoinCopy"[^>]*>링크 복사<\/button>/);
  assert.match(ui, /navigator\.clipboard\.writeText\(JOIN_URL\)/);
});

function languageBoots(pathname, attrs = {}) {
  const src = readFileSync(new URL('../shell/user-language.js', import.meta.url), 'utf8');
  const guard = src.slice(src.indexOf("if(String(document.documentElement.dataset.ekodiShellSurface"), src.indexOf('if(window.__EKODI_USER_LANGUAGE_BOOTED)'));
  const documentElement = { dataset: attrs.dataset || {}, hasAttribute: name => Boolean(attrs[name]) };
  globalThis.location = { pathname };
  try { return new Function('document', `return (()=>{${guard}return true})()`)({ documentElement }) === true; } finally { delete globalThis.location; }
}

test('the 한/영 selector stays off site admin consoles and on public pages', () => {
  assert.equal(languageBoots('/cgma/admin/member'), false);
  assert.equal(languageBoots('/admin'), false);
  assert.equal(languageBoots('/member/', { 'data-ekodi-workspace-admin-runtime': true }), false);
  assert.equal(languageBoots('/cgma/'), true);
  assert.equal(languageBoots('/member/'), true);
  assert.equal(languageBoots('/church/administration-guide'), true);
});
