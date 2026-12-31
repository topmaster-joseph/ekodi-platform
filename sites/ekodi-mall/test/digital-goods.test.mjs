// MALL-DIGITAL-GOODS-001
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadDigitalProducts } from '../scripts/digital-products.mjs';
import { HOMEPAGE_PRICING } from '../../../ekodibiz-homepage-service-page.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('digital catalog uses only source-of-truth prices and required review facts', async () => {
  const items = await loadDigitalProducts(root, { subscriptionsListed: true });
  const books = JSON.parse(readFileSync(path.join(root, '../../books/books.json'), 'utf8')).books;
  for (const item of items) {
    assert.ok(Number.isInteger(item.price) && item.price > 0, item.id);
    for (const k of ['provides', 'delivery', 'period', 'refund']) assert.ok(item[k] && item[k].length > 10, `${item.id} ${k}`);
    if (item.kind === 'ebook') assert.equal(item.price, books.find(b => b.id === item.sourceId).listPrice.amount);
    if (item.kind === 'subscription') assert.equal(item.price, HOMEPAGE_PRICING.plans[item.sourceId].monthly);
  }
  assert.deepEqual(items.filter(i => i.kind === 'subscription').map(i => i.price), [9900, 19900, 29900, 49900]);
  assert.ok(items.some(i => i.kind === 'ebook'));
});

test('digital page is built with closed purchase buttons and a fail-closed client', () => {
  const builder = readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  const client = readFileSync(path.join(root, 'assets/digital-goods.js'), 'utf8');
  assert.match(builder, /digital\/index\.html/);
  assert.match(builder, /data-ebook-cart-link/);
  assert.match(client, /d\.ready === true && d\.profile === 'digital'/);
  const buy = readFileSync(path.join(root, 'assets/digital-buy.js'), 'utf8');
  assert.match(buy, /\^test_ck_/); assert.doesNotMatch(buy, /live_ck_/); assert.match(buy, /TossPayments\.ANONYMOUS/);
  for (const page of ['digital/cart/index.html', 'digital/order/index.html', 'digital/pay/success/index.html']) assert.ok(builder.includes(page), page);
  for (const word of ['이용 기간', '취소·환불', '판매자', '부가세 포함']) assert.ok(builder.includes(word), word);
});

test('subscriptions are hidden unless listed; when listed they carry images, annual price and daily-prorated refund', async () => {
  assert.equal((await loadDigitalProducts(root)).filter(i => i.kind === 'subscription').length, 0);
  const subs = (await loadDigitalProducts(root, { subscriptionsListed: true })).filter(i => i.kind === 'subscription');
  for (const s of subs) {
    assert.match(s.image, /^\/assets\/digital\/homepage-s[1-4]\.svg$/);
    assert.equal(s.annual, s.price * 10);
    assert.match(s.refund, /남은 기간을 날짜로 계산/);
    assert.match(s.checkoutPath, /^\/subscribe\/cart\/\?plan=S[1-4]$/);
  }
  const pages = JSON.parse(readFileSync(path.join(root, 'content/pages.json'), 'utf8'));
  assert.match(JSON.stringify(pages.policies.find(p => p.slug === 'digital-goods')), /남은 기간을 날짜로 계산/);
});

test('subscription billing flow only opens a Toss TEST billing window (never a live key)', () => {
  const client = readFileSync(path.join(root, 'assets/subscribe.js'), 'utf8');
  const builder = readFileSync(path.join(root, 'scripts/build.mjs'), 'utf8');
  assert.match(client, /\^test_ck_/);
  assert.match(client, /requestBillingAuth/);
  assert.doesNotMatch(client, /live_ck_/);
  assert.match(client, /src = asset\(p\.image\)/);
  for (const page of ['subscribe/cart/index.html', 'subscribe/order/index.html', 'subscribe/billing/success/index.html']) assert.ok(builder.includes(page), page);
  assert.ok(builder.includes('비회원 구매'));
});
