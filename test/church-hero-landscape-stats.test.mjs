import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { churchLandscapePrompt, churchRegion, homepagePhotoPlan, isChurchSite, CHURCH_HERO_KEY } from '../homepage-photo.js';
import { churchPreviewHtml, routeChurchPreview } from '../church-preview-route.js';
import { CHURCH_PREVIEW_HERO_ROUTE, serveChurchPreviewHero } from '../church-preview-hero.js';
import { renderHomepageSubscriptionSite } from '../homepage-subscription-site.js';

test('church landscape prompt follows the region and differs per church', () => {
  assert.equal(churchRegion('전남 신안군 증도면').id, 'sinan');
  assert.equal(churchRegion('', '신안동부시찰').id, 'sinan');
  assert.equal(churchRegion('전남 목포시 용해동').id, 'mokpo');
  assert.equal(churchRegion('전남 무안군 청계면').id, 'muan');
  assert.equal(churchRegion('전남 함평군 해보면').id, 'hampyeong');
  const p = churchLandscapePrompt({ key: 'ch-abcdefghij', address: '전남 신안군 지도읍' });
  assert.match(p, /church/); assert.match(p, /no text/);
  assert.doesNotMatch(p, /신안|지도읍/);
  const keys = Array.from({ length: 30 }, (_, i) => `ch-${String(i).padStart(2, '0')}abcdefgh`);
  const prompts = new Set(keys.map((key) => churchLandscapePrompt({ key, address: '전남 무안군' })));
  assert.ok(prompts.size >= 20, `prompts vary per church (${prompts.size})`);
});

test('church subscription sites use the landscape hero; other sites keep their scenes', () => {
  assert.equal(isChurchSite({ display_name: '평산교회' }), true);
  assert.equal(isChurchSite({ audience: 'church', display_name: '우리 공동체' }), true);
  assert.equal(isChurchSite({ display_name: 'BBQ 무안청계점' }), false);
  assert.match(homepagePhotoPlan({ display_name: '평산교회', address: '전남 함평군' }, 'hp-aaaaaaaa', 'nonprofit').hero.prompt, /church/);
  assert.doesNotMatch(homepagePhotoPlan({ display_name: 'BBQ' }, 'hp-aaaaaaaa', 'food').hero.prompt, /church standing in/);
  assert.equal(CHURCH_HERO_KEY, 'landscape1');
});

test('preview page shows the hero photo with an AI note; route builds the token-bound hero URL', async () => {
  const h = churchPreviewHtml({ name: '성산교회', presbytery: '목포노회', district: '목포동시찰', heroUrl: '/churches/preview/ch-abcdefghij/hero?t=' + 'a'.repeat(64) });
  assert.match(h, /class="ch-hero has-photo"/);
  assert.match(h, /<img class="ch-hero-img" src="\/churches\/preview\/ch-abcdefghij\/hero\?t=a{64}"/);
  assert.match(h, /AI가 만든 연출 이미지/);
  assert.doesNotMatch(h, /style="/);
  assert.doesNotMatch(churchPreviewHtml({ name: '성산교회' }), /has-photo/);
  const t = 'b'.repeat(64);
  const r = await routeChurchPreview(new Request(`https://ekodi.kr/churches/preview/ch-abcdefghij?t=${t}`), { fetchImpl: async () => new Response(JSON.stringify({ name: '성산교회', district: '목포동시찰' })) });
  assert.match(await r.text(), new RegExp(`/churches/preview/ch-abcdefghij/hero\\?t=${t}`));
});

test('hero image needs a valid preview token and never leaks via cache headers', async () => {
  assert.ok(CHURCH_PREVIEW_HERO_ROUTE.test('/churches/preview/ch-abcdefghij/hero'));
  const env = { HOMEPAGE_AI_PHOTOS: 'on', AI: { run: async () => ({ image: btoa('x'.repeat(2000)) }) } };
  const noTok = await serveChurchPreviewHero(new Request('https://ekodi.kr/churches/preview/ch-abcdefghij/hero'), env, 'ch-abcdefghij', { cache: null });
  assert.equal(noTok.status, 404);
  const bad = await serveChurchPreviewHero(new Request('https://ekodi.kr/churches/preview/ch-abcdefghij/hero?t=' + 'c'.repeat(64)), env, 'ch-abcdefghij', { cache: null, fetchImpl: async () => new Response('null') });
  assert.equal(bad.status, 404);
  const router = await readFile(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.match(router, /CHURCH_PREVIEW_HERO_PATH\.test\(url\.pathname\)/);
  const space = await readFile(new URL('../space-worker.js', import.meta.url), 'utf8');
  assert.match(space, /serveChurchPreviewHero\(request,env,chHero\[1\]/);
});

test('subscription church site hero URL carries the landscape key', async () => {
  const src = await readFile(new URL('../homepage-subscription-site.js', import.meta.url), 'utf8');
  assert.match(src, /isChurchSite\(site\) \? `\?k=\$\{CHURCH_HERO_KEY\}`/);
  assert.equal(typeof renderHomepageSubscriptionSite, 'function');
});

test('footer: 에코디통계 anchor sits on the visit-stats line even while loading or unavailable', async () => {
  const js = await readFile(new URL('../shell/user-ui-footer.js', import.meta.url), 'utf8');
  const loading = js.indexOf("'방문 통계 확인 중'");
  const unavailable = js.indexOf("'방문 통계 준비 중'");
  assert.ok(loading > 0 && unavailable > 0);
  assert.match(js.slice(loading, loading + 400), /data-ekodi-stats-anchor','v4'/);
  assert.match(js.slice(unavailable, unavailable + 300), /data-ekodi-stats-anchor','v4'/);
});
