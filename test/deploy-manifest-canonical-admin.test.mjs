import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

// 2026-10-24: Books and Publishing releases were rolled back because their
// manifests still expected /admin to redirect to the retired admin host, while
// the Workers correctly redirect to the canonical ekodi.kr/admin/<site> route.
const cases = [
  // 2026-10-31 PUBLISHING-ADMIN-001 (§12): Publishing owns its admin at ekodi.kr/publishing/admin/.
  // The previous version redirected to ekodi.kr/admin/publishing#publishing; both contain 'publishing'.
  { manifest: 'deploy/manifests/publishing.worker.json', worker: 'publishing-worker.js', location: 'https://ekodi.kr/publishing/admin/', rollback: 'publishing', status: 308, suffixRollback: false },
];

// 2026-11-01: the public service subdomains are retired, so the admin check runs on the
// apex path ekodi.kr/<site>/admin, which the apex router forwards to the Worker as /admin.
const adminCheck = manifestPath => JSON.parse(fs.readFileSync(manifestPath, 'utf8')).worker.requests
  .find(request => /^\/[a-z0-9-]+\/admin$/.test(new URL(request.url).pathname));
const workerAdminRequest = url => { const target = new URL(url); target.pathname = '/admin'; return new Request(target); };

for (const item of cases) {
  test(`${item.manifest} expects the canonical admin redirect and a version-neutral rollback`, () => {
    const admin = adminCheck(item.manifest);
    assert.ok(admin, 'admin check present');
    assert.equal(new URL(admin.url).hostname, 'ekodi.kr');
    assert.deepEqual(admin.headerExpect, [`location: ${item.location}`]);
    assert.deepEqual(admin.rollbackHeaderExpect, [item.rollback]);
    // The previous version redirects to the same /<site>#<site> fragment on the retired
    // host, so the rollback marker is the shared suffix of both locations.
    if (item.suffixRollback) assert.ok(item.location.endsWith(`/${item.rollback}`));
    else assert.ok(item.location.includes(item.rollback) && 'https://ekodi.kr/admin/publishing#publishing'.includes(item.rollback));
  });

  test(`${item.worker} actually redirects /admin where its manifest expects`, async () => {
    const worker = (await import(pathToFileURL(path.resolve(item.worker)).href)).default;
    const response = await worker.fetch(workerAdminRequest(adminCheck(item.manifest).url), {}, { waitUntil() {} });
    assert.equal(response.status, item.status);
    assert.equal(response.headers.get('location'), item.location);
  });
}

// SITE-ADMIN-SERVICE-PAGES-001 (2026-12-25): /books/admin is now the bookstore's own admin page.
// The previous version still redirects to /admin/books#books, so rollback keeps that marker.
test('books manifest expects the site admin page and a redirect-tolerant rollback', async () => {
  const admin = adminCheck('deploy/manifests/books.worker.json');
  assert.equal(new URL(admin.url).hostname, 'ekodi.kr');
  assert.deepEqual(admin.statuses, [200]);
  assert.ok(admin.expect.includes('data-ssa-site="books"'));
  assert.deepEqual(admin.rollbackStatuses, [301, 302, 307, 308]);
  assert.deepEqual(admin.rollbackExpect, []);
  assert.deepEqual(admin.rollbackHeaderExpect, ['books#books']);
  globalThis.HTMLRewriter ??= class { on() { return this; } onDocument() { return this; } transform(response) { return response; } };
  const worker = (await import(pathToFileURL(path.resolve('books-worker.js')).href)).default;
  const response = await worker.fetch(workerAdminRequest(admin.url), {}, { waitUntil() {} });
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const marker of admin.expect) assert.ok(html.includes(marker), marker);
});

test('deploy workflows verify the same admin result as their manifests', () => {
  assert.match(fs.readFileSync('.github/workflows/deploy-books.yml', 'utf8'), /data-ssa-site="books"/);
  assert.match(fs.readFileSync('.github/workflows/deploy-publishing.yml', 'utf8'), /location: https:\/\/ekodi\.kr\/publishing\/admin\//);
  assert.match(fs.readFileSync('.github/workflows/deploy-service-admin-entry.yml', 'utf8'), /startsWith\('https:\/\/ekodi\.kr\/admin\/'\)/);
});
