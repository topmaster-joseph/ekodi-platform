import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { learningPage } from '../learning-page.js';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const PHOTOS = ['learn-study', 'edu-workshop', 'share-circle', 'curriculum-desk'];

test('ecosystem photos are self-hosted, light, and come in desktop and mobile sizes', () => {
  for (const name of PHOTOS) for (const suffix of ['', '-m']) {
    const file = new URL(`../education/photos/ecosystem/${name}${suffix}.webp`, import.meta.url);
    const bytes = fs.readFileSync(file);
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    assert.ok(bytes.length < 160 * 1024, `${name}${suffix} must stay under 160KB`);
  }
});

test('education home uses the photo hero, photo journey cards and the live learning link', () => {
  const html = read('education/index.html');
  assert.match(html, /class="hero hero--photo"/);
  assert.match(html, /journey-grid--photo/);
  for (const name of PHOTOS) assert.match(html, new RegExp(`photos/ecosystem/${name}-m\\.webp 720w`));
  assert.match(html, /id="eduLearningLinkStatus"/);
  assert.match(html, /https:\/\/ekodi\.kr\/learn\/#educatorTitle/);
  assert.doesNotMatch(html, /새로운 교육자 등록·심사는 아직 연계 준비 중/, 'educator review is live; stale notice removed');
  for (const href of ['/edu/teach/', '/edu/courses/', '/edu/seminars/', '/edu/study/academy/', 'https://ekodi.kr/edu/pizza-experience/', '/edu/study/cold-safety-2026/', 'https://ekodi.kr/my/journey/', '/edu/pro/request/'])
    assert.ok(html.includes(`href="${href}"`), `existing link kept: ${href}`);
  const imgs = html.match(/<img [^>]+>/g) || [];
  assert.ok(imgs.filter((t) => t.includes('journey-photo')).every((t) => /alt="[^"]{6,}"/.test(t)), 'content photos describe themselves');
  const link = read('education/edu-learning-link.js');
  assert.match(link, /credentials: 'omit'/);
  assert.match(link, /fetch\('https:\/\/ekodi\.kr\/api\/learning\/content'/, 'root paths are rewritten to /edu/ by the education layer');
  assert.doesNotMatch(link, /innerHTML/);
});

test('learn page hero is a section (shell login no longer lands inside it) with photo cards', async () => {
  const html = await learningPage().text();
  assert.doesNotMatch(html, /<header class="hero"/);
  assert.match(html, /<section class="hero learn-hero" aria-labelledby="learnHeroTitle">/);
  assert.match(html, /photo-cards/);
  assert.match(html, /href="#educatorTitle"/);
  assert.match(html, /photos\/ecosystem\/share-circle\.webp/);
});
