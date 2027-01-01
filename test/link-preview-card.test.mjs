import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { cardName, handleLinkPreviewCard, linkPreviewCardResponse, publicPageName, renderLinkPreviewCard } from '../link-preview-card.js';
import { LINK_PREVIEW_DEFAULT_IMAGE, linkPreviewTags, replacementPreviewImage, shouldGuaranteeLinkPreview } from '../link-preview-guarantee.js';

const readAsset = async path => {
  const file = new URL('../shell' + path, import.meta.url);
  if (!existsSync(file)) return null;
  const bytes = readFileSync(file);
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length);
};
const html = (title, { robots = '', header = '', status = 200 } = {}) => new Response(
  `<html><head><title>${title}</title>${robots ? `<meta name="robots" content="${robots}">` : ''}</head><body></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8', ...(header ? { 'x-robots-tag': header } : {}) } });
const card = (key, page) => linkPreviewCardResponse(new Request(`https://ekodi.kr/shell/assets/og/auto/${key}.png?v=1`), { fetchPage: async () => page, readAsset });

test('the card name is the site part of the page title', () => {
  assert.equal(cardName('함무시찰회 · 목포노회'), '함무시찰회');
  assert.equal(cardName('에코디 | 구독·알림'), '구독·알림');
  assert.equal(cardName('A &amp; B 상점 | EKODI'), 'A & B 상점');
});

test('a public space gets its own card the moment it is public; until then the platform card', async () => {
  const drawn = await card('new-space', html('새로 연 마을 가게 | EKODI', { header: 'index, follow' }));
  assert.equal(drawn.headers.get('x-ekodi-link-preview-card'), 'drawn');
  const png = Buffer.from(await drawn.arrayBuffer());
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  assert.ok(png.length < 100_000);
  const at = png.indexOf('IDAT'), pixels = inflateSync(png.subarray(at + 4, at + 4 + png.readUInt32BE(at - 4)));
  assert.equal(pixels.length, 601 * 630);
  assert.ok(pixels.filter(v => v !== 0).length > 5000, 'letters are drawn');
  for (const page of [html('비공개', { header: 'noindex, nofollow' }), html('비공개', { robots: 'noindex' }), html('없음', { status: 404 })]) {
    const held = await card('new-space', page);
    assert.match(held.headers.get('x-ekodi-link-preview-card'), /^platform; page-not-public-/);
    assert.equal(held.headers.get('cache-control'), 'public, max-age=60', 'publication must show at once');
  }
});

test('the image URL cannot put text on the card, and shared platform pages get none', async () => {
  let asked = '';
  const response = await linkPreviewCardResponse(new Request('https://ekodi.kr/shell/assets/og/auto/abc.png?name=hello'), { fetchPage: async r => { asked = r.url; return html('이름'); }, readAsset });
  assert.equal(asked, 'https://ekodi.kr/abc');
  assert.equal(response.headers.get('x-ekodi-link-preview-card'), 'drawn');
  for (const key of ['privacy', 'ekodi', '..%2fadmin']) assert.equal((await card(key, html('x'))).headers.get('x-ekodi-link-preview-card'), 'platform; no-site', key);
});

test('long and unsupported names', async () => {
  const render = name => renderLinkPreviewCard({ name, address: 'ekodi.kr/x', key: 'x', readAsset });
  assert.ok(await render('아주 긴 이름을 가진 지역 주민 협의체와 상인들이 함께 만드는 사이트 이름입니다 그래서 길다'));
  assert.equal(await render('漢字'), null);
  assert.equal(await publicPageName(html('')), '');
});

test('pages of an unregistered space point at the automatic card', () => {
  const found = { properties: new Set(), title: 'T', description: '', canonical: '' };
  assert.match(linkPreviewTags(found, 'https://ekodi.kr/new-space/notice/3'), /og\/auto\/new-space\.png\?v=1/);
  assert.match(replacementPreviewImage(LINK_PREVIEW_DEFAULT_IMAGE, 'https://ekodi.kr/new-space'), /auto\/new-space\.png/);
  for (const path of ['/', '/privacy', '/terms']) assert.ok(linkPreviewTags(found, 'https://ekodi.kr' + path).includes(LINK_PREVIEW_DEFAULT_IMAGE), path);
  const ok = (path, robots) => shouldGuaranteeLinkPreview(new Response('', { headers: { 'content-type': 'text/html', 'x-robots-tag': robots } }), new Request('https://ekodi.kr' + path));
  assert.equal(ok('/work/', 'index, follow'), true, 'a registered home is tagged once it is public');
  assert.equal(ok('/work/', 'noindex'), false);
  assert.equal(ok('/work/team', 'index, follow'), false);
});

test('an asset-first page is read from Static Assets when no Worker route answers it', async () => {
  const env = {
    SHELL: { fetch: async r => { const body = await readAsset(new URL(r.url).pathname); return new Response(body, { status: body ? 200 : 404 }); } },
    ASSETS: { fetch: async r => new URL(r.url).pathname.endsWith('/') ? html('에코디 | 구독·알림') : new Response(null, { status: 307, headers: { location: '/notices/' } }) },
  };
  const ask = path => handleLinkPreviewCard(new Request('https://ekodi.kr' + path), env, {}, async () => new Response('', { status: 404 }));
  assert.equal((await ask('/shell/assets/og/auto/notices.png')).headers.get('x-ekodi-link-preview-card'), 'drawn');
  assert.equal(await ask('/notices'), null);
});
