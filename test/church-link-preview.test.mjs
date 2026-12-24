import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { churchLinkPreview } from '../scripts/church-link-preview.mjs';
import { LINK_PREVIEW_DEFAULT_IMAGE } from '../link-preview-guarantee.js';

const html = extra => `<!doctype html><html><head><title>주보</title>${extra}</head><body>x</body></html>`;

test('the church home swaps the platform card and name for its own', () => {
  const out = churchLinkPreview(html(`<meta property="og:site_name" content="EKODI"><meta property="og:image" content="${LINK_PREVIEW_DEFAULT_IMAGE}">`), 'index.html');
  assert.match(out, /og:image" content="[^"]*\/og\/sites\/church\.jpg/);
  assert.match(out, /og:site_name" content="에코디교회"/);
  assert.equal(out.match(/property="og:image"/g).length, 1);
});

test('weekly worship pages get tags for their own address, page-owned images stay', () => {
  const out = churchLinkPreview(html(''), 'worship/2027-01-03/index.html');
  assert.match(out, /sites\/church\.jpg/);
  assert.match(out, /og:url" content="https:\/\/ekodi\.kr\/ekodichurch\/worship\/2027-01-03\/"/);
  assert.match(churchLinkPreview(html('<meta property="og:image" content="https://ekodi.kr/bible/og/devotion.jpg">'), 'devotion/index.html'), /bible\/og\/devotion\.jpg/);
});

test('member, check-in and error pages are untouched', () => {
  for (const file of ['my/index.html', 'my/giving/index.html', 'mypage/index.html', 'presence/index.html', 'community/index.html', 'assembly/2026/index.html', '404.html'])
    assert.equal(churchLinkPreview(html(''), file), html(''), file);
});

test('the church release applies it to the copied payload before the Pages upload', () => {
  const flow = readFileSync(new URL('../.github/workflows/deploy-ekodi-church-homepage.yml', import.meta.url), 'utf8');
  const at = text => { const i = flow.indexOf(text); assert.ok(i > 0, text); return i; };
  assert.ok(at("church/ /tmp/ekodi-church-pages/") < at('scripts/church-link-preview.mjs /tmp/ekodi-church-pages'));
  assert.ok(at('scripts/church-link-preview.mjs /tmp/ekodi-church-pages') < at('pages deploy . --project-name ekodi-church'));
});
