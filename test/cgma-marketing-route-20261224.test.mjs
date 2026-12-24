import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { linkPreviewTags } from '../link-preview-guarantee.js';
import { marketingProjectionForPath, rewriteMarketingCanonicalHtml } from '../marketing-canonical-projection.js';
import { normalizeSeonamMediLiveHtml } from '../scripts/seonammedi-live-html-proof.mjs';

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('/cgma/marketing is answered before the CGMA publication guard and never reads an EKODI subdomain', () => {
  const router = read('platform-router-entry-worker.js');
  const route = router.indexOf("marketingProjectionForPath(incomingUrl.pathname)?.tenant==='cgma'");
  assert.ok(route > 0 && route < router.indexOf('const publicationGuard=await sitePublicationGuard(request,env)'));
  const projection = marketingProjectionForPath('/cgma/marketing');
  assert.equal(projection.sourceOrigin, 'https://cheonggye-market.pages.dev');
  const out = rewriteMarketingCanonicalHtml('<link href="ai-paused.css"><a href="https://ekodi.kr/cgma/">home</a><i>cheonggye-market.pages.dev</i>', projection);
  assert.match(out, /href="\/cgma\/marketing\/ai-paused\.css"/);
  assert.match(out, /href="https:\/\/ekodi\.kr\/cgma\/"/);
  assert.doesNotMatch(out, /pages\.dev/);
  assert.doesNotMatch(new URL(projection.sourceOrigin).hostname, /ekodi\.kr$/);
});

test('SeonamMedi proof removes only the exact platform-wide additions', () => {
  const published = '<!doctype html><html lang="ko"><head><title>T</title>\n</head><body><p>x</p>\n</body></html>';
  const tags = linkPreviewTags({ properties: new Set(), title: 'T', description: '', canonical: '' }, 'https://ekodi.kr/seonammedi/');
  const menu = '<script src="https://ekodi.kr/shell/site-menu-close.js" defer data-ekodi-site-menu-close="v1"></script>';
  const norm = (html) => normalizeSeonamMediLiveHtml(html, { origin: 'https://ekodi.kr/seonammedi', page: 'index.html', published }).html;
  const live = published.replace('</head>', tags + '</head>').replace('</body>', menu + '</body>');
  assert.equal(norm(live), published);
  assert.notEqual(norm(live.replace('content="T"', 'content="changed"')), published);
  assert.notEqual(norm(live.replace('site-menu-close.js', 'other.js')), published);
  assert.throws(() => norm(live.replace(menu, menu + menu)), /multiple_site_menu_close/);
});

test('the Mission LIVE check still fails when the shared shell is missing', () => {
  const verifier = read('scripts/verify-ekodimission-production.mjs');
  assert.match(verifier, /!html\.includes\(projected\)&&!html\.includes\(marker\)/);
  assert.match(verifier, /준비\\s\*중\/\.test\(header\)/);
});
