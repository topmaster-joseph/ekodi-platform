import test from 'node:test';
import assert from 'node:assert/strict';
import { canReadMallProviderInventory, calculateOrderAmounts, makeAttributedUrl, makePublicUrl, normalizeProductInput, resolveFeeRate } from './worker.js';

test('individual fee policy stays 7/8/9 and business verified store is 10', () => {
  assert.equal(resolveFeeRate({ sellerType: 'individual', attributionType: 'direct' }), 7);
  assert.equal(resolveFeeRate({ sellerType: 'individual', attributionType: 'marketplace' }), 8);
  assert.equal(resolveFeeRate({ sellerType: 'individual', attributionType: 'ai' }), 9);
  assert.equal(resolveFeeRate({ sellerType: 'business', attributionType: 'direct', businessStoreVerified: true }), 10);
  assert.equal(resolveFeeRate({ sellerType: 'individual', attributionType: 'unknown' }), null);
});

test('order fee calculation uses whole-KRW floor and never exceeds gross', () => {
  assert.deepEqual(calculateOrderAmounts(100000, 7), {
    grossAmount: 100000,
    feeRatePercent: 7,
    platformFeeAmount: 7000,
    sellerSettlementAmount: 93000
  });
  assert.deepEqual(calculateOrderAmounts(9999, 9), {
    grossAmount: 9999,
    feeRatePercent: 9,
    platformFeeAmount: 899,
    sellerSettlementAmount: 9100
  });
});

test('canonical product URL stays marketplace while attributed URLs carry opaque ref codes', () => {
  assert.equal(makePublicUrl('https://ekodi.kr/ekodimall/', 'ABC123'), 'https://ekodi.kr/ekodimall/p/ABC123');
  assert.equal(makeAttributedUrl('https://ekodi.kr/ekodimall/', 'ABC123', 'sl_OPAQUE'), 'https://ekodi.kr/ekodimall/p/ABC123?ref=sl_OPAQUE');
});

test('product input keeps Store optional and validates affiliate link', () => {
  const personal = normalizeProductInput({ seller: { type: 'individual', displayName: '홍길동' }, store: null, product: { name: '테스트 상품', saleType: 'direct', category: 'general', contact: 'seller@example.com', stockQuantity: 5 } });
  assert.deepEqual(personal.errors, []);
  // EKODI-MALL-STOCK-REQUIRED-001: 직접판매는 재고 수량 필수, 제휴·문의형은 불필요
  const noStock = normalizeProductInput({ seller: { type: 'individual', displayName: '홍길동' }, product: { name: '테스트 상품', saleType: 'direct', contact: 'seller@example.com' } });
  assert.ok(noStock.errors.some((value) => value.includes('재고 수량')));
  const inquiry = normalizeProductInput({ seller: { type: 'individual', displayName: '홍길동' }, product: { name: '상담 상품', saleType: 'inquiry', contact: 'seller@example.com' } });
  assert.deepEqual(inquiry.errors, []);
  assert.equal(personal.value.store, null);
  const affiliate = normalizeProductInput({ seller: { type: 'individual', displayName: '홍길동' }, product: { name: '제휴 상품', saleType: 'affiliate', contact: 'seller@example.com', action: { url: 'http://unsafe.example.com' } } });
  assert.ok(affiliate.errors.some((value) => value.includes('HTTPS')));
});


test('local geography is separate from category and seller verification cannot be self-asserted', () => {
  const normalized = normalizeProductInput({
    seller: { type: 'individual', displayName: '홍길동' },
    product: {
      name: '청계 상품', saleType: 'direct', category: 'local', contact: 'seller@example.com', stockQuantity: 3,
      region: { primaryRegionId: 'kr-46-muan-cheonggye', regionIds: ['kr-46','kr-46-muan','kr-46-muan-cheonggye'], label: '전남광주통합특별시 무안군 청계면', relationship: 'seller-declared', verified: true }
    }
  });
  assert.deepEqual(normalized.errors, []);
  assert.equal(normalized.value.product.category, 'general');
  assert.equal(normalized.value.product.region.primaryRegionId, 'kr-46-muan-cheonggye');
  assert.equal(normalized.value.product.region.verified, false);
});

test('provider-wide inventory is only available to an email-verified EKODI operator', () => {
  const env = { MALL_EKODIAN_EMAILS:'topmaster.joseph@gmail.com,joseph@ekodi.kr',
    MALL_OPERATIONS_EMAILS:'topmaster.joseph@gmail.com,joseph@ekodi.kr' };
  const verified = { email:'topmaster.joseph@gmail.com',email_confirmed_at:'2026-11-02T00:00:00Z' };
  assert.equal(canReadMallProviderInventory(verified,env),true);
  assert.equal(canReadMallProviderInventory({...verified,email_confirmed_at:''},env),false);
  assert.equal(canReadMallProviderInventory({...verified,email:'outsider@example.com'},env),false);
  assert.equal(canReadMallProviderInventory(verified,{...env,MALL_OPERATIONS_EMAILS:'joseph@ekodi.kr'}),false);
});
