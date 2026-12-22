import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newsletterTenantForPath, allowEmbedInCsp, ensureNewsletterLink } from '../newsletter-link-guarantee.js';

test('only registered newsletter sites get the embed', () => {
  assert.equal(newsletterTenantForPath('/ekodimission/'), 'ekodimission');
  assert.equal(newsletterTenantForPath('/cgma/admin'), 'cgma');
  assert.equal(newsletterTenantForPath('/ekodichurch/mypage/'), 'ekodichurch');
  assert.equal(newsletterTenantForPath('/mnubiz/'), '');
  assert.equal(newsletterTenantForPath('/sosik/cgma'), '');
});

test('CSP keeps its strictness and only adds the embed file when self is absent', () => {
  assert.equal(allowEmbedInCsp("default-src 'self'; script-src 'self' 'nonce-x'"), "default-src 'self'; script-src 'self' 'nonce-x'");
  assert.match(allowEmbedInCsp("script-src 'nonce-x' https://cdn.example.org"), /script-src 'nonce-x' https:\/\/cdn\.example\.org https:\/\/ekodi\.kr\/sosik\/embed\.js/);
});

test('non-HTML, non-GET and other sites pass through untouched; router wraps the entry', () => {
  const html = new Response('<p>x</p>', { headers: { 'content-type': 'text/html' } });
  assert.equal(ensureNewsletterLink(html, new Request('https://ekodi.kr/mnubiz/')), html);
  const json = new Response('{}', { headers: { 'content-type': 'application/json' } });
  assert.equal(ensureNewsletterLink(json, new Request('https://ekodi.kr/cgma/admin')), json);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /export default (?:withSiteMemberMenu\()?(?:withLinkPreview\()?(?:withSiteMenuClose\()?withNewsletterLink\(withFooterTraffic\((?:withAdminEmbed\()?ekodiSharedSiteEntry\)?\)\)\)?\)?\)?;/);
});
