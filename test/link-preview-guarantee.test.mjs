import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { LINK_PREVIEW_DEFAULT_IMAGE, linkPreviewTags, shouldGuaranteeLinkPreview } from '../link-preview-guarantee.js';

const page = (overrides = {}) => ({ properties: new Set(), title: '', description: '', canonical: '', ...overrides });
const html = (status = 200, headers = {}) => new Response('<html></html>', { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } });

test('a page without preview tags gets them from its own title, description and canonical', () => {
  const tags = linkPreviewTags(page({ title: ' 에코디 &amp; 말씀대화 ', description: '매일 말씀과 대화', canonical: '/bible/' }), 'https://ekodi.kr/bible/?utm=x');
  assert.match(tags, /<meta property="og:title" content="에코디 &amp; 말씀대화">/);
  assert.match(tags, /<meta property="og:description" content="매일 말씀과 대화">/);
  assert.match(tags, /<meta property="og:url" content="https:\/\/ekodi\.kr\/bible\/">/);
  assert.match(tags, /og:image" content="https:\/\/ekodi\.kr\/shell\/assets\/og\/sites\/bible\.jpg\?v=\d+">/);
  assert.ok(linkPreviewTags(page({ title: 'EKODI' }), 'https://ekodi.kr/').includes(`<meta property="og:image" content="${LINK_PREVIEW_DEFAULT_IMAGE}">`));
  assert.match(tags, /og:image:width" content="1200"/);
  assert.match(tags, /<meta name="twitter:card" content="summary_large_image">/);
});

test('tags a page already declares are never overridden', () => {
  const tags = linkPreviewTags(page({ properties: new Set(['og:title', 'og:image', 'og:url', 'twitter:card']), title: 'x' }), 'https://ekodi.kr/gongbang/');
  assert.doesNotMatch(tags, /og:title|og:image|og:url|twitter:card/);
  assert.match(tags, /og:site_name/);
});

test('values are attribute-escaped and query strings never leak into og:url', () => {
  const tags = linkPreviewTags(page({ title: '"><script>alert(1)</script>' }), 'https://ekodi.kr/books/?token=secret#x');
  assert.doesNotMatch(tags, /<script>/);
  assert.match(tags, /content="&quot;&gt;&lt;script&gt;/);
  assert.match(tags, /og:url" content="https:\/\/ekodi\.kr\/books\/"/);
  assert.doesNotMatch(tags, /secret/);
});

test('only public HTML GET 200 pages outside admin/control and noindex are touched', () => {
  const req = path => new Request('https://ekodi.kr' + path);
  assert.equal(shouldGuaranteeLinkPreview(html(), req('/bible/')), true);
  assert.equal(shouldGuaranteeLinkPreview(html(404), req('/bible/')), false);
  assert.equal(shouldGuaranteeLinkPreview(html(200, { 'content-type': 'application/json' }), req('/bible/')), false);
  assert.equal(shouldGuaranteeLinkPreview(html(200, { 'x-ekodi-canonical-surface': 'admin' }), req('/admin/')), false);
  assert.equal(shouldGuaranteeLinkPreview(html(200, { 'x-robots-tag': 'noindex' }), req('/bible/')), false);
  assert.equal(shouldGuaranteeLinkPreview(html(), new Request('https://ekodi.kr/bible/', { method: 'POST' })), false);
});

test('the default image ships with the Shell assets and the Shared Site applies the guarantee', () => {
  const png = readFileSync(new URL('../shell/assets/og/ekodi-default.png', import.meta.url));
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
  assert.ok(statSync(new URL('../shell/assets/og/ekodi-default.png', import.meta.url)).size < 300_000);
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /try\{response=ensureLinkPreview\(response,request\)\}catch/);
});

test('routes that answer before finalize are covered by the outer wrapper, once', async () => {
  const { withLinkPreview } = await import('../link-preview-guarantee.js');
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /export default withSiteMemberMenu\(withLinkPreview\(/);
  let calls = 0;
  const inner = { fetch: async () => { calls++; return new Response('<html><head><title>x</title></head></html>', { headers: { 'content-type': 'text/html', 'x-ekodi-link-preview': 'EKODI-LINK-PREVIEW-001' } }); } };
  const wrapped = withLinkPreview(withLinkPreview(inner));
  const res = await wrapped.fetch(new Request('https://ekodi.kr/delivery/'), {}, {});
  assert.equal(calls, 1);
  assert.equal(res.headers.get('x-ekodi-link-preview'), 'EKODI-LINK-PREVIEW-001');
});

test('satellite workers behind the edge traffic shield get missing preview tags too', async () => {
  const { withEdgeTrafficShield } = await import('../edge-traffic-shield.js');
  const worker = withEdgeTrafficShield({ fetch: async () => new Response('<html><head><title>사역소식</title></head><body></body></html>', { headers: { 'content-type': 'text/html; charset=utf-8' } }) }, { service: 'ministry-news' });
  const res = await worker.fetch(new Request('https://ekodi.kr/sosik', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/131' } }), {}, {});
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('x-ekodi-link-preview'), 'EKODI-LINK-PREVIEW-001');
  const api = await withEdgeTrafficShield({ fetch: async () => Response.json({ ok: true }) }, { service: 'ministry-news' }).fetch(new Request('https://ekodi.kr/sosik/api/items'), {}, {});
  assert.equal(api.headers.get('x-ekodi-link-preview'), null);
});

test('asset-first static pages get the missing tags at build time; noindex and complete pages are left alone', async () => {
  const { injectLinkPreviewIntoHtml, LINK_PREVIEW_STATIC_MARK } = await import('../scripts/link-preview-postbuild.mjs');
  const page = '<!doctype html><html lang="ko"><head><title>EKODI Hub</title><meta name="description" content="허브"></head><body></body></html>';
  const out = injectLinkPreviewIntoHtml(page, '/hub');
  assert.equal(out.changed, true);
  assert.match(out.html, /<meta data-ekodi-link-preview="static-v1" property="og:type"/);
  assert.match(out.html, /og:title" content="EKODI Hub">/);
  assert.match(out.html, /og:url" content="https:\/\/ekodi\.kr\/hub">.*<\/head>/s);
  assert.equal(injectLinkPreviewIntoHtml(out.html, '/hub').changed, false, 'idempotent');
  assert.equal(injectLinkPreviewIntoHtml(page.replace('</head>', '<meta name="robots" content="noindex,nofollow"></head>'), '/x').reason, 'noindex');
  const complete = page.replace('</head>', '<meta property="og:type" content="website"><meta property="og:site_name" content="E"><meta property="og:title" content="t"><meta property="og:description" content="d"><meta property="og:url" content="u"><meta property="og:image" content="i"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary"><link rel="canonical" href="https://ekodi.kr/x"></head>');
  assert.equal(injectLinkPreviewIntoHtml(complete, '/x').reason, 'complete');
  assert.ok(LINK_PREVIEW_STATIC_MARK);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.build, /node scripts\/link-preview-postbuild\.mjs && node scripts\/footer-traffic-postbuild\.mjs$/);
});

test('a missing canonical link is added for the clean URL; a declared one is kept', () => {
  const added = linkPreviewTags(page({ title: 'Hub' }), 'https://ekodi.kr/hub?utm_source=kakao#top');
  assert.match(added, /<link rel="canonical" href="https:\/\/ekodi\.kr\/hub">/);
  const kept = linkPreviewTags(page({ title: 'Hub', canonical: 'https://ekodi.kr/hub/' }), 'https://ekodi.kr/hub');
  assert.doesNotMatch(kept, /rel="canonical"/);
});

test('static pages name their clean served URL, never the .html file', async () => {
  const { runLinkPreviewPostbuild } = await import('../scripts/link-preview-postbuild.mjs');
  const { mkdtemp, mkdir, writeFile, readFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const root = await mkdtemp(join(tmpdir(), 'lp-'));
  await mkdir(join(root, 'dist', 'notifications'), { recursive: true });
  await writeFile(join(root, 'wrangler.site.toml'), 'run_worker_first = ["/api/*"]\n');
  await writeFile(join(root, 'dist', 'hub.html'), '<html><head><title>Hub</title></head></html>');
  await writeFile(join(root, 'dist', 'notifications', 'index.html'), '<html><head><title>N</title></head></html>');
  const report = await runLinkPreviewPostbuild({ root });
  assert.deepEqual(report.injected.sort(), ['/hub', '/notifications/']);
  const hub = await readFile(join(root, 'dist', 'hub.html'), 'utf8');
  assert.match(hub, /rel="canonical" href="https:\/\/ekodi\.kr\/hub"/);
  assert.match(hub, /og:url" content="https:\/\/ekodi\.kr\/hub"/);
  assert.doesNotMatch(hub, /hub\.html/);
});
