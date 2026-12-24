import test from 'node:test';
import assert from 'node:assert/strict';
import { homepagePhotoPlan, serveHomepagePhoto, HOMEPAGE_PHOTO_SCENES, HOMEPAGE_PHOTO_NOTE } from '../homepage-photo.js';
import { renderHomepageSiteHtml } from '../homepage-subscription-site.js';
import { homepageBillingReadiness, homepageOrderPlan, verifyHomepagePayment, homepageAutomationStatus } from '../homepage-billing.js';

const site = { published: true, display_name: '청계 식당', audience: 'business', plan: 'S2', design: { field: 'food' } };

test('photo plan is deterministic per site and differs between sites', () => {
  const a = homepagePhotoPlan(site, 'hp-abcd1234', 'food');
  assert.deepEqual(a, homepagePhotoPlan(site, 'hp-abcd1234', 'food'));
  assert.notDeepEqual(a, homepagePhotoPlan(site, 'hp-zzzz9999', 'food'));
  assert.equal(new Set(['hero', 'g1', 'g2'].map((r) => a[r].prompt)).size, 3);
  for (const role of ['hero', 'g1', 'g2']) assert.match(a[role].prompt, /photorealistic.*no text.*no logos/);
  assert.ok(!JSON.stringify(a).includes('청계 식당'), 'customer text never reaches the prompt');
  for (const scenes of Object.values(HOMEPAGE_PHOTO_SCENES)) assert.equal(scenes.length, 6);
});

function fakeCache() { const m = new Map(); return { match: async (r) => m.get(r.url)?.clone() || null, put: async (r, res) => { m.set(r.url, res); }, size: () => m.size }; }
const jpeg = btoa(String.fromCharCode(...new Uint8Array(2000).map((_, i) => i % 251)));

test('photo route generates once, caches, and only for published sites', async () => {
  let calls = 0;
  const env = { HOMEPAGE_AI_PHOTOS: 'on', AI: { run: async (model, input) => { calls += 1; assert.equal(model, '@cf/black-forest-labs/flux-1-schnell'); assert.equal(input.steps, 8); assert.deepEqual(Object.keys(input).sort(), ['prompt', 'steps'], 'model rejects extra fields such as seed'); return { image: jpeg }; } } };
  const cache = fakeCache();
  const req = () => new Request('https://ekodi.kr/hp-abcd1234/photo/hero');
  const r1 = await serveHomepagePhoto(req(), env, 'hp-abcd1234', 'hero', { fetchSite: async () => site, cache });
  assert.equal(r1.status, 200); assert.equal(r1.headers.get('content-type'), 'image/jpeg');
  assert.match(r1.headers.get('cache-control'), /immutable/);
  const r2 = await serveHomepagePhoto(req(), env, 'hp-abcd1234', 'hero', { fetchSite: async () => site, cache });
  assert.equal(r2.status, 200); assert.equal(calls, 1, 'second request served from cache');
  const hidden = await serveHomepagePhoto(new Request('https://ekodi.kr/hp-aaaa1111/photo/hero'), env, 'hp-aaaa1111', 'hero', { fetchSite: async () => ({ published: false }), cache });
  assert.equal(hidden.status, 404);
  assert.equal((await serveHomepagePhoto(req(), env, 'hp-abcd1234', 'g9', { cache })).status, 404);
});

test('generation failure returns a calm placeholder instead of a broken image', async () => {
  const env = { HOMEPAGE_AI_PHOTOS: 'on', AI: { run: async () => { throw new Error('quota'); } } };
  const r = await serveHomepagePhoto(new Request('https://ekodi.kr/hp-abcd1234/photo/g1'), env, 'hp-abcd1234', 'g1', { fetchSite: async () => site, cache: fakeCache() });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/svg+xml'); assert.equal(r.headers.get('cache-control'), 'no-store');
});

test('site uses AI photos only when the customer has none, and discloses them', () => {
  const withAi = renderHomepageSiteHtml(site, 'hp-abcd1234', '', { aiPhotos: true }).html;
  assert.ok(withAi.includes('/hp-abcd1234/photo/hero'));
  assert.ok(withAi.includes('/hp-abcd1234/photo/g1'));
  assert.ok(withAi.includes(HOMEPAGE_PHOTO_NOTE));
  const own = renderHomepageSiteHtml({ ...site, hero: 'hp-abcd1234/hero.jpg', gallery: [{ path: 'hp-abcd1234/a.jpg' }] }, 'hp-abcd1234', 'https://media/', { aiPhotos: true }).html;
  assert.ok(!own.includes('/photo/hero')); assert.ok(!own.includes(HOMEPAGE_PHOTO_NOTE));
  const off = renderHomepageSiteHtml(site, 'hp-abcd1234', '').html;
  assert.ok(!off.includes('/photo/hero'));
});

test('billing stays off until a dedicated billing MID is registered, never on the physical or digital MID', () => {
  assert.equal(homepageBillingReadiness({}).ready, false);
  assert.ok(homepageBillingReadiness({}).missing.includes('billing-merchant-not-registered'));
  const physical = { PAYMENTS_ENABLED: 'true', EKODIPAY_MERCHANTS: JSON.stringify({ billing: { mid: 'q_ekodib62hb', owner: 'EKODIBIZ', product: 'billing' } }), TOSS_CLIENT_KEY__BILLING: 'test_ck_x', TOSS_SECRET_KEY__BILLING: 'test_sk_x' };
  assert.ok(homepageBillingReadiness(physical).missing.includes('physical-goods-mid-not-allowed'));
  // 옛 안내대로 'digital' 프로필에 빌링을 등록한 설정은 구독 결제에 쓰지 않는다(무형 일반결제와 분리).
  const legacy = { PAYMENTS_ENABLED: 'true', EKODIPAY_MERCHANTS: JSON.stringify({ digital: { mid: 'q_ekodisub01', owner: 'EKODIBIZ', product: 'billing' } }), TOSS_CLIENT_KEY__DIGITAL: 'test_ck_x', TOSS_SECRET_KEY__DIGITAL: 'test_sk_x' };
  assert.equal(homepageBillingReadiness(legacy).ready, false);
  const ok = { ...physical, EKODIPAY_MERCHANTS: JSON.stringify({ billing: { mid: 'q_ekodisub01', owner: 'EKODIBIZ', product: 'billing' } }) };
  assert.equal(homepageBillingReadiness(ok).ready, true); assert.equal(homepageBillingReadiness(ok).sandbox, true); assert.equal(homepageBillingReadiness(ok).live, false);
  const steps = homepageAutomationStatus({});
  assert.equal(steps.find((s) => s.step === '결제 확인 후 자동 공개').auto, false);
});

test('order amount comes from the estimate and payment must match exactly', () => {
  const order = homepageOrderPlan({ slug: 'hp-abcd1234', plan: 'S2', contract: 'monthly' }, { firstPayment: 19900, plan: 'S2' }, Date.parse('2026-12-09T12:00:00Z'));
  assert.equal(order.amount, 19900); assert.match(order.orderId, /^HP-mbilling-hp-abcd1234-/);
  assert.equal(verifyHomepagePayment(order, { orderId: order.orderId, totalAmount: 19900, status: 'DONE' }).ok, true);
  assert.deepEqual([...verifyHomepagePayment(order, { orderId: order.orderId, totalAmount: 100, status: 'DONE' }).reasons], ['amount-mismatch']);
  assert.throws(() => homepageOrderPlan({ slug: 'bad' }, { firstPayment: 1 }));
});

test('subscription sites keep their own colors over the shared workspace shell', () => {
  const html = renderHomepageSiteHtml(site, 'hp-abcd1234', '', { aiPhotos: true }).html;
  assert.match(html, /html\[data-ekodi-shell-surface\] body\.design-site\.design-site[^{]*\{background:var\(--bg\)!important;color:var\(--text\)!important\}/);
  assert.match(html, /\.design-site :where\(h1,h2,h3,h4\)\{color:var\(--text\)\}/);
});

test('photo fallback reports a short reason code', async () => {
  const r = await serveHomepagePhoto(new Request('https://ekodi.kr/hp-abcd1234/photo/g1'), { HOMEPAGE_AI_PHOTOS: 'on', AI: { run: async () => { throw new Error('5016: seed out of range!'); } } }, 'hp-abcd1234', 'g1', { fetchSite: async () => site, cache: null });
  assert.equal(r.headers.get('x-ekodi-photo-reason'), 'ai:5016:-seed-out-of-range-');
  const off = await serveHomepagePhoto(new Request('https://ekodi.kr/hp-abcd1234/photo/g1'), {}, 'hp-abcd1234', 'g1', { cache: null });
  assert.equal(off.headers.get('x-ekodi-photo-reason'), 'no-ai-binding');
});
