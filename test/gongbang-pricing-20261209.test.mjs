// GONGBANG-PRICE-001 — 굿즈 기본 사양 정가 · 서버 계산 · 에코디페이 결제링크(에코디비즈 MID) 연결
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import worker from '../experience-worker.js';
import { GONGBANG_PRICE_LIST, GONGBANG_PRICING, quoteGongbang, getGongbangCatalog, GONGBANG_MODULES } from '../gongbang-catalog.js';
import { LINK_SITES } from '../ekodipay-link.js';

if (typeof globalThis.HTMLRewriter === 'undefined') globalThis.HTMLRewriter = class { on() { return this; } transform(r) { return r; } };
const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const env = { ASSETS: { fetch: async () => new Response('<!doctype html><html><head></head><body></body></html>', { headers: { 'content-type': 'text/html' } }) } };
const call = (p) => worker.fetch(new Request('https://ekodi.kr' + p), env);

test('rule constants match EKODI Print: design 30,000 · shipping 3,000 up to 30,000 · VAT 10% excluded', () => {
  assert.deepEqual({ d: GONGBANG_PRICING.designFeeKrw, s: GONGBANG_PRICING.shippingKrw, f: GONGBANG_PRICING.freeShippingOverKrw, v: GONGBANG_PRICING.vatRate, inc: GONGBANG_PRICING.vatIncluded },
    { d: 30000, s: 3000, f: 30000, v: 0.1, inc: false });
  assert.equal(GONGBANG_PRICING.merchant, 'EKODIBIZ');
});

test('price list: goods items only, tiers ascending in qty and descending in price, no cost data published', () => {
  const goods = GONGBANG_MODULES.find((m) => m.id === 'goods');
  assert.ok(GONGBANG_PRICE_LIST.length >= 4);
  for (const p of GONGBANG_PRICE_LIST) {
    assert.equal(p.module, 'goods'); assert.ok(goods.items.includes(p.item), p.item);
    assert.equal(p.tiers[0][0], p.minQty);
    for (let i = 1; i < p.tiers.length; i++) { assert.ok(p.tiers[i][0] > p.tiers[i - 1][0]); assert.ok(p.tiers[i][1] < p.tiers[i - 1][1]); }
    for (const [, u] of p.tiers) assert.equal(u % 100, 0);
  }
  const pub = JSON.stringify(getGongbangCatalog());
  assert.doesNotMatch(pub, /cost|원가|supplier|wowpress|와우프레스/i);
});

test('quote: tier selection, VAT, design fee, free shipping over 30,000', () => {
  const a = quoteGongbang({ item: 'mug', quantity: '50' });
  assert.equal(a.ok, true); assert.equal(a.unit, 3900); assert.equal(a.goods, 195000); assert.equal(a.vat, 19500); assert.equal(a.shipping, 0); assert.equal(a.total, 214500);
  const b = quoteGongbang({ item: '에코백', quantity: '10', design: '1' });
  assert.equal(b.unit, 5900); assert.equal(b.design, 30000); assert.equal(b.supply, 89000); assert.equal(b.total, 97900);
  const c = quoteGongbang({ item: 'keyring', quantity: '300' });
  assert.equal(c.unit, 1500); assert.equal(c.total, 495000);
  assert.equal(quoteGongbang({ item: 'mug', quantity: '9' }).error, 'below_minimum');
  assert.equal(quoteGongbang({ item: 'mug', quantity: '1001' }).error, 'consult');
  for (const bad of [{ item: '__proto__', quantity: '10' }, { item: 'mug', quantity: '1e2' }, { item: 'mug', quantity: '-5' }, { item: '스티커', quantity: '100' }])
    assert.equal(quoteGongbang(bad).ok, false, JSON.stringify(bad));
  assert.equal(a.payment, 'ekodipay-link');
});

test('quote API is GET-only and server-computed', async () => {
  const r = await call('/gongbang/api/quote?item=tshirt&quantity=100');
  assert.equal(r.status, 200); const d = await r.json(); assert.equal(d.unit, 7500); assert.equal(d.total, 825000);
  assert.equal((await call('/gongbang/api/quote?item=nope&quantity=10')).status, 400);
  assert.equal((await worker.fetch(new Request('https://ekodi.kr/gongbang/api/quote?item=mug&quantity=10', { method: 'POST' }), env)).status, 405);
});

test('payment goes through EKODIPAY links: gongbang ledger site + admin prefill, staff desk button', () => {
  assert.equal(LINK_SITES.gongbang, '에코디공방');
  const link = read('ekodipay-link.js');
  assert.match(link, /ekodipay\.link\.prefill\.v1/);
  assert.match(link, /\$\('gate'\)\.hidden = true; \$\('app'\)\.hidden = false; prefill\(\);/);
  const app = read('experience/gongbang/app.js');
  assert.match(app, /\/ekodipay\/link\/admin\?/);
  assert.match(app, /site:'gongbang'/);
  assert.match(app, /api\/quote\?/);
  assert.match(read('experience/gongbang/index.html'), /app\.js\?v=7/);
});
