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
  assert.match(builder, /disabled aria-disabled="true">결제 준비 중</);
  assert.match(client, /d\.ready === true && d\.profile === 'digital'/);
  for (const word of ['이용 기간', '취소·환불', '판매자', '부가세 포함']) assert.ok(builder.includes(word), word);
});

test('subscriptions stay hidden unless explicitly re-listed (separate review, 2026-12-10)', async () => {
  const site = JSON.parse(readFileSync(path.join(root, 'content/site.json'), 'utf8'));
  assert.equal(site.digitalGoods.subscriptionsListed, false);
  const items = await loadDigitalProducts(root);
  assert.equal(items.filter(i => i.kind === 'subscription').length, 0);
  assert.ok(items.length > 0 && items.every(i => i.kind === 'ebook'));
  const pages = JSON.parse(readFileSync(path.join(root, 'content/pages.json'), 'utf8'));
  assert.ok(!JSON.stringify(pages.policies.find(p => p.slug === 'digital-goods')).includes('홈페이지 구독'));
});
