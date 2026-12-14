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
  assert.ok(tags.includes(`<meta property="og:image" content="${LINK_PREVIEW_DEFAULT_IMAGE}">`));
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
