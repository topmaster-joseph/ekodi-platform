// SITE-ADMIN-SERVICE-PAGES-001 (owner 2026-12-25): 서점·교육·투자·페이의 사이트 안 관리 화면.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

globalThis.HTMLRewriter ??= class { on() { return this; } onDocument() { return this; } transform(response) { return response; } };
const { SERVICE_SITE_ADMINS, serviceSiteAdminResponse, serviceSiteAdminHtml } = await import('../service-site-admin.js');
const { SERVICE_SITE_ADMIN_PATHS } = await import('../site-chrome-runtime.js');

test('four service sites each have a site-scoped admin page registered for the shared header', () => {
  for (const key of ['books', 'edu', 'invest', 'ekodipay']) {
    const site = SERVICE_SITE_ADMINS[key];
    assert.ok(site, key);
    assert.equal(site.admin, `/${key}/admin`);
    assert.equal(SERVICE_SITE_ADMIN_PATHS[key], site.admin, `${key}: header 사이트관리 path`);
    assert.ok(site.cards.some(card => card.scope === 'site'), `${key}: at least one in-site work screen`);
    for (const card of site.cards) {
      assert.ok(['site', 'platform'].includes(card.scope));
      assert.match(card.href, /^https:\/\/ekodi\.kr\//, `${key}: absolute canonical link (base-path rewriters must not prefix it)`);
      if (card.scope === 'platform') assert.match(card.href, /^https:\/\/ekodi\.kr\/admin/, 'platform cards point only at the central admin');
      assert.equal(card.body, undefined, 'no explanatory copy (owner 2026-12-26)');
    }
  }
});

test('page is private, noindex, script-checked and carries no business data', async () => {
  for (const key of Object.keys(SERVICE_SITE_ADMINS)) {
    const response = serviceSiteAdminResponse(key, new Request(`https://ekodi.kr/${key}/admin`));
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.match(response.headers.get('x-robots-tag'), /noindex/);
    assert.doesNotMatch(response.headers.get('content-security-policy'), /unsafe-inline|unsafe-eval/);
    const html = await response.text();
    assert.match(html, new RegExp(`data-ekodi-site-subject="${key}"`));
    assert.match(html, /<section class="ssa-body" id="ssaBody" hidden>/, 'menu stays hidden until the server says canManage');
    assert.match(html, /data-ssa-scope="site"/);
    assert.doesNotMatch(html, /<header\b/, 'the shared shell adopts any <header> as the site header root');
    assert.doesNotMatch(html, /<script>(?!<\/script>)/, 'no inline script');
    assert.match(html, /role="tablist"/);
    assert.equal((html.match(/class="ssa-tab"/g) || []).length, SERVICE_SITE_ADMINS[key].cards.length + 1, 'status tab + one tab per function');
    for (const [i, card] of SERVICE_SITE_ADMINS[key].cards.entries()) {
      assert.ok(html.includes(`href="${card.href.replace(/&/g, '&amp;')}"`), card.href);
      assert.ok(html.includes(`data-ssa-link="${card.href.replace(/&/g, '&amp;')}"`), 'link status chip');
      if (card.scope === 'platform') assert.match(html, new RegExp(`data-ssa-tab="c${i}"[^>]*data-ssa-scope="platform" hidden`), 'platform tab hidden by default');
    }
  }
  assert.equal(serviceSiteAdminResponse('nope', new Request('https://ekodi.kr/nope/admin')), null);
  assert.equal(serviceSiteAdminResponse('books', new Request('https://ekodi.kr/books/admin', { method: 'POST' })).status, 405);
  assert.equal(serviceSiteAdminHtml('__proto__'), '');
});

test('client script asks the shared access API and reveals menus only for canManage', () => {
  const source = fs.readFileSync('shell/service-site-admin.js', 'utf8');
  assert.match(source, /workspace-api\/v1\/site-chrome\/access/);
  assert.match(source, /access\.canManage!==true/);
  assert.match(source, /node\.hidden=!platform/, 'platform tabs only for super admins');
  assert.match(source, /ssa-panel\[data-ssa-scope="platform"\]'\)\.forEach\(node=>node\.remove\(\)\)/, 'platform panels removed for site admins');
  assert.match(source, /redirect:'manual'/, 'link status check does not follow redirects blindly');
  assert.match(source, /'확인필요'/, 'unverified status is labelled, not guessed');
  assert.ok(fs.existsSync('shell/service-site-admin.css'));
});

test('workers serve the site admin page instead of redirecting to the platform admin', async () => {
  const books = (await import('../books-worker.js')).default;
  const b = await books.fetch(new Request('https://ekodi.kr/admin'), {}, { waitUntil() {} });
  assert.equal(b.status, 200);
  assert.match(await b.text(), /data-ssa-site="books"/);
  const edu = (await import('../education-worker.js')).default;
  const e = await edu.fetch(new Request('https://ekodi.kr/admin/'), {}, { waitUntil() {} });
  assert.equal(e.status, 200);
  assert.match(await e.text(), /data-ssa-site="edu"/);
  const { routeInvestSite } = await import('../invest-site-system.js');
  assert.equal(routeInvestSite(new Request('https://ekodi.kr/invest/admin')).status, 200);
});
