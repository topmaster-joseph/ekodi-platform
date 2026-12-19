import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyPlatformSecurityHeaders, isFirstPartyChurchStudioFrame } from '../platform-security-policy.js';

const html = () => new Response('<!doctype html><title>studio</title>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
const req = (url, h = {}) => new Request(url, { headers: h });
const FRAME = { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin' };
const STUDIO = 'https://ekodi.kr/live/church/?mode=studio&activity=sunday&embed=church-mypage';

test('church mypage 방송설정 can frame the 방송 준비실 only from the same site', () => {
  const out = applyPlatformSecurityHeaders(html(), req(STUDIO, FRAME));
  assert.equal(out.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.match(out.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(out.headers.get('permissions-policy'), /camera=\(self\)/);
});

test('studio stays DENY without the embed marker, from another site, or as a top-level page', () => {
  for (const [url, h] of [
    ['https://ekodi.kr/live/church/?mode=studio&activity=sunday', FRAME],
    [STUDIO, { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'cross-site' }],
    [STUDIO, { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'same-origin' }],
    ['https://ekodi.kr/live/church/?mode=viewer&embed=church-mypage', FRAME],
    ['https://ekodi.kr/live/mission/?mode=studio&embed=church-mypage', FRAME]
  ]) {
    const out = applyPlatformSecurityHeaders(html(), req(url, h));
    assert.equal(out.headers.get('x-frame-options'), 'DENY', url + ' ' + JSON.stringify(h));
    assert.equal(isFirstPartyChurchStudioFrame(new URL(url), req(url, h), html().headers), false);
  }
});

test('embedded studio hides the duplicate church shell and sends sign-in to the top window', () => {
  const live = readFileSync(new URL('../tenant-live.js', import.meta.url), 'utf8');
  const shell = readFileSync(new URL('../tenant-live-church-shell.js', import.meta.url), 'utf8');
  assert.match(live, /params\.get\('embed'\)==='church-mypage'&&window\.top!==window/);
  assert.match(live, /window\.top\.location\.href=target/);
  assert.match(live, /loginButton\.target='_top'/);
  assert.match(shell, /data-church-studio-embed=\\"true\\"\] \.church-live-site-header/);
});
