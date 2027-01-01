import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { LINK_PREVIEW_DEFAULT_IMAGE, linkPreviewTags, replacementPreviewImage, shouldGuaranteeLinkPreview } from '../link-preview-guarantee.js';
import { LINK_PREVIEW_SITES, linkPreviewSiteForPath } from '../link-preview-sites.js';
import { LINK_PREVIEW_PLATFORM_ROOTS, missingLinkPreviewSites } from '../scripts/link-preview-coverage.mjs';
import { injectLinkPreviewIntoHtml } from '../scripts/link-preview-postbuild.mjs';

const found = () => ({ properties: new Set(), title: 'T', description: '', canonical: '' });
const key = path => linkPreviewSiteForPath(path)?.key;
const dir = new URL('../shell/assets/og/sites/', import.meta.url);

test('a shared link resolves to the site it belongs to', () => {
  assert.equal(key('/mission'), 'mission');
  assert.equal(key('/mission/mission-trip'), 'mission');
  assert.equal(key('/mission/christmas/2026'), 'christmas-2026-mission');
  assert.equal(key('/church/christmas/2026/'), 'christmas-2026-church');
  assert.equal(key('/ekodichurch/board/1'), 'church');
  assert.equal(key('/live/church/'), 'church');
  assert.equal(key('/live/'), 'live');
  assert.equal(key('/village/dorim3'), 'village-dorim3');
  assert.equal(key('/'), undefined);
  assert.equal(key('/missionary'), undefined, 'a prefix matches whole path segments only');
});

test('the added tags carry the site image and site name; the platform home keeps the EKODI card', () => {
  const tags = linkPreviewTags(found(), 'https://ekodi.kr/mission?utm=x');
  assert.match(tags, /og:image" content="https:\/\/ekodi\.kr\/shell\/assets\/og\/sites\/mission\.jpg\?v=\d+"/);
  assert.match(tags, /og:site_name" content="에코디선교회"/);
  assert.ok(linkPreviewTags(found(), 'https://ekodi.kr/').includes(LINK_PREVIEW_DEFAULT_IMAGE));
  assert.match(linkPreviewTags(found(), 'https://seonammedi.kr/mission'), /sites\/seonammedi\.jpg/, 'an independent domain belongs to its site, whatever the path');
  assert.match(linkPreviewTags(found(), 'https://cgma.or.kr/notices'), /sites\/cgma\.jpg/);
  assert.ok(linkPreviewTags(found(), 'https://example.com/mission').includes(LINK_PREVIEW_DEFAULT_IMAGE));
});

test('청계패스 and 청계잇다 links show their own card, on every page people share', () => {
  for (const path of ['/cgpass', '/cgpass/opinion', '/cgpass/sponsor']) assert.equal(key(path), 'cgpass', path);
  assert.equal(key('/cgconnect/proposals'), 'cgconnect');
  assert.equal(key('/cgma/programs'), 'cgma');
  assert.match(replacementPreviewImage(LINK_PREVIEW_DEFAULT_IMAGE, 'https://ekodi.kr/cgpass/opinion'), /sites\/cgpass\.jpg/);
});

test('EKODI-LINK-PREVIEW-003: every registered public site has its own preview image', async () => {
  const missing = await missingLinkPreviewSites();
  assert.deepEqual(missing.map(site => site.key), [], 'run: node scripts/render-link-preview-images.mjs --sync');
  for (const root of LINK_PREVIEW_PLATFORM_ROOTS) assert.equal(key('/' + root), undefined, root);
  const live = await missingLinkPreviewSites({ live: true, fetchImpl: async () => Response.json({ resources: [
    { type: 'site', path: '/brand-new-space', name: '새 공간' }, { type: 'site', path: '/cgpass', name: '청계패스' }, { type: 'page', path: '/admin/x', name: 'x' },
  ] }) });
  assert.deepEqual(live, [{ key: 'brand-new-space', name: '새 공간', path: '/brand-new-space' }]);
});

test('only the platform default and SVG images are replaced, never an image the page chose', () => {
  assert.match(replacementPreviewImage(LINK_PREVIEW_DEFAULT_IMAGE, 'https://ekodi.kr/bible/'), /sites\/bible\.jpg/);
  assert.match(replacementPreviewImage('https://ekodi.kr/lab/og-image.svg', 'https://ekodi.kr/lab'), /sites\/lab\.jpg/);
  assert.equal(replacementPreviewImage('https://ekodi.kr/bible/og/devotion.jpg', 'https://ekodi.kr/bible/'), '');
  assert.equal(replacementPreviewImage(LINK_PREVIEW_DEFAULT_IMAGE, 'https://ekodi.kr/'), '');
});

test('noindex pages stay untagged except the listed sites people share, and those get no canonical', () => {
  const noindex = () => new Response('', { headers: { 'content-type': 'text/html', 'x-robots-tag': 'noindex, nofollow' } });
  const allowed = path => shouldGuaranteeLinkPreview(noindex(), new Request('https://ekodi.kr' + path));
  assert.equal(allowed('/guro'), true);
  assert.equal(allowed('/mokdaehumun'), true);
  assert.equal(allowed('/volunteer/activities/x'), true);
  assert.equal(allowed('/guro/roster'), false);
  assert.equal(allowed('/guro/admin'), false);
  assert.equal(allowed('/church/preview'), false);
  assert.doesNotMatch(linkPreviewTags({ ...found(), noindex: true }, 'https://ekodi.kr/guro'), /canonical/);
  const html = '<html><head><title>에코디인쇄</title><meta name="robots" content="noindex,nofollow"></head><body></body></html>';
  assert.match(injectLinkPreviewIntoHtml(html, '/print/').html, /sites\/print\.jpg/);
  assert.equal(injectLinkPreviewIntoHtml(html, '/print/cards/').reason, 'noindex');
});

test('every site has exactly one 1200x630 image light enough for link previews', () => {
  assert.deepEqual(readdirSync(dir).sort(), LINK_PREVIEW_SITES.map(site => site.key + '.jpg').sort());
  for (const { key: name } of LINK_PREVIEW_SITES) {
    const jpg = readFileSync(new URL(name + '.jpg', dir));
    assert.ok(jpg.length < 300_000, name);
    let at = 2;
    while (jpg[at + 1] < 0xc0 || jpg[at + 1] > 0xc2) at += 2 + jpg.readUInt16BE(at + 2);
    assert.deepEqual([jpg.readUInt16BE(at + 7), jpg.readUInt16BE(at + 5)], [1200, 630], name);
  }
});
