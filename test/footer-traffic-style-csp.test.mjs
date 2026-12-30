import test from 'node:test';
import assert from 'node:assert/strict';
import { cspAllowsFooterTraffic, footerTrafficPageCsp } from '../scripts/footer-traffic-postbuild.mjs';

test('a footer page may load the shared footer stylesheet (2026-12-31: /hub showed the footer unstyled)', () => {
  const strict = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'self'; connect-src 'self'";
  assert.equal(cspAllowsFooterTraffic(strict), false, 'same-origin stylesheets blocked -> must be patched');
  const patched = footerTrafficPageCsp(strict);
  assert.match(patched, /style-src 'self' 'unsafe-inline'/);
  assert.equal(cspAllowsFooterTraffic(patched), true);
  assert.match(patched, /default-src 'none'/);
  assert.match(patched, /img-src data:/);
});
