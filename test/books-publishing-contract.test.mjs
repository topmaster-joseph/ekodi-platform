import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const [api, admin, build, featureLoader, siteWorker, booksWorker, publishingHtml, publishingApp, migration, sharedDeploy] = await Promise.all([
  readFile(new URL('../books-control.js', import.meta.url), 'utf8'),
  readFile(new URL('../books-admin.js', import.meta.url), 'utf8'),
  readFile(new URL('../scripts/build.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../admin-demand-loader.js', import.meta.url), 'utf8'),
  readFile(new URL('../site-worker.js', import.meta.url), 'utf8'),
  readFile(new URL('../books-worker.js', import.meta.url), 'utf8'),
  readFile(new URL('../books/publishing/index.html', import.meta.url), 'utf8'),
  readFile(new URL('../books/publishing/app.js', import.meta.url), 'utf8'),
  readFile(new URL('../migrations/0009_books_operations.sql', import.meta.url), 'utf8'),
  readFile(new URL('../.github/workflows/deploy-site-core.yml', import.meta.url), 'utf8'),
]);

test('Books control plane exposes publications, services, features and inquiries', () => {
  assert.match(api, /const PUBLIC_PREFIX = '\/api\/books\/public'/);
  assert.match(api, /const ADMIN_PREFIX = '\/api\/books\/admin'/);
  assert.match(api, /\$\{PUBLIC_PREFIX\}\/config/);
  assert.match(api, /\$\{PUBLIC_PREFIX\}\/publications/);
  assert.match(api, /'\/api\/books\/inquiries'/);
  assert.match(api, /\$\{ADMIN_PREFIX\}\/overview/);
  for (const table of ['books_service_catalog', 'books_feature_flags', 'books_inquiries', 'books_publications']) {
    assert.match(migration, new RegExp(table));
  }
});

test('Books admin ships with the current Admin Shell and loads heavy modules only when opened', () => {
  for (const asset of ['books-admin.css', 'books-admin.js', 'books-finance-admin.css', 'books-finance-admin.js']) {
    assert.ok(build.includes(`'${asset}'`), `${asset} must remain in production assets`);
  }
  assert.match(build, /'admin-demand-loader\.js'/);
  assert.match(featureLoader, /books:\s*\{[^}]*styles:\['books-admin\.css'\][^}]*scripts:\['books-admin\.js'\]/);
  assert.match(featureLoader, /secondaryStyles:\['books-finance-admin\.css'\]/);
  assert.match(featureLoader, /secondaryScripts:\['books-finance-admin\.js'\]/);
  assert.match(featureLoader, /for \(const src of feature\.scripts \|\| \[\]\) await loadScript\(src\)/);
  assert.match(featureLoader, /scheduleSecondary\(key, feature\)/);

  assert.match(admin, /Pricing & Services/);
  assert.match(admin, /Consultations/);
  assert.match(siteWorker, /'\/books'/);
  assert.match(siteWorker, /'\/books-admin\.js'/);
  assert.match(siteWorker, /'\/books-finance-admin\.js'/);
});

test('Shared Site release follows every Books admin source that feeds the deployed lazy bundle', () => {
  for (const asset of [
    'books-admin.js', 'books-admin.css', 'books-finance-admin.js', 'books-finance-admin.css',
    'books-distribution-admin.js', 'books-distribution-admin.css', 'books-pipeline-admin.js',
    'books-pipeline-admin.css', 'books-pipeline-bridge.js', 'books-royalty-admin.js',
    'books-royalty-admin.css', 'author-billing-admin.js', 'author-billing-admin.css',
  ]) assert.ok(sharedDeploy.includes(`- '${asset}'`), `${asset} must trigger Shared Site production release`);
  assert.match(sharedDeploy, /client-access\.js [^\r\n]*books-admin\.js books-finance-admin\.js books-distribution-admin\.js books-pipeline-admin\.js books-pipeline-bridge\.js books-royalty-admin\.js author-billing-admin\.js ai-ops-admin\.js/);
});

test('Public publishing page has transparent pricing and consultation submission', () => {
  assert.match(publishingHtml, /출판상담 · 출판대행/);
  assert.match(publishingHtml, /id="consultationForm"/);
  assert.match(publishingHtml, /id="pricing"/);
  assert.match(publishingApp, /digital-start/);
  assert.match(publishingApp, /publish-pro/);
  assert.match(publishingApp, /\/api\/books\/inquiries/);
  // SITE-ADMIN-SERVICE-PAGES-001 (2026-12-25): /books/admin is the bookstore's own admin page; its work card opens /admin/books.
  assert.match(booksWorker, /serviceSiteAdminResponse\('books', request\)/);
});
