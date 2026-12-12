// EKODIPAY-CATEGORY-001 — 유형(physical)·무형(digital)·구독(billing) 상점 3분리 회귀 테스트 (이슈 #12046 P0, 2026-12-13).
// 실결제 없음: 키는 모두 합성 값이고 토스 API를 호출하지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { categoryReadiness, categoryOverview, merchantProfiles, profileFromOrderId, tagOrderId, CATEGORY_PRODUCT } from '../ekodipay-core.js';
import { homepageBillingReadiness, homepageOrderPlan, HOMEPAGE_BILLING_PROFILE } from '../homepage-billing.js';
import { sellerProfile, linkReadiness } from '../ekodipay-link.js';

const PHYS = { PAYMENTS_ENABLED: 'true', TOSS_CLIENT_KEY: 'live_ck_phys', TOSS_SECRET_KEY: 'live_sk_phys' };
const merchants = m => ({ EKODIPAY_MERCHANTS: JSON.stringify(m) });
const DIGITAL = { digital: { label: '에코디 무형', mid: 'q_digi0001', owner: 'EKODIBIZ', product: 'general', contract: 'reviewing' } };
const BILLING = { billing: { label: '에코디 구독', mid: 'q_bill0001', owner: 'EKODIBIZ', product: 'billing', contract: 'preparing' } };
const DKEYS = { TOSS_CLIENT_KEY__DIGITAL: 'live_ck_digi', TOSS_SECRET_KEY__DIGITAL: 'live_sk_digi' };
const BKEYS = { TOSS_CLIENT_KEY__BILLING: 'live_ck_bill', TOSS_SECRET_KEY__BILLING: 'live_sk_bill' };

test('approved physical path is unchanged: built-in profile, live, approved', () => {
  const r = categoryReadiness(PHYS, 'physical');
  assert.equal(r.ready, true); assert.equal(r.live, true); assert.equal(r.profile, 'ekodi'); assert.equal(r.mid, 'q_ekodib62hb');
  assert.equal(linkReadiness(PHYS).ready, true);
  assert.equal(sellerProfile(PHYS, 'physical').id, 'ekodi');
  assert.equal(CATEGORY_PRODUCT.billing, 'billing'); assert.equal(CATEGORY_PRODUCT.digital, 'general');
});

test('digital general + pending approval denies live even with valid live keys (keys are not approval)', () => {
  const env = { ...PHYS, ...merchants(DIGITAL), ...DKEYS };
  const r = categoryReadiness(env, 'digital');
  assert.equal(r.ready, false); assert.ok(r.missing.includes('pg-approval-not-verified'));
  assert.equal(linkReadiness(env, { goods: 'digital' }).ready, false);
  // approval as a string or truthy value is not approval
  const fake = { ...env, ...merchants({ digital: { ...DIGITAL.digital, approved: 'true' } }) };
  assert.equal(categoryReadiness(fake, 'digital').live, false);
  const ok = { ...env, ...merchants({ digital: { ...DIGITAL.digital, approved: true } }) };
  assert.equal(categoryReadiness(ok, 'digital').live, true);
  assert.equal(linkReadiness(ok, { goods: 'digital' }).ready, true);
});

test('sandbox (test keys) is available before approval but never reported as live', () => {
  const env = { ...PHYS, ...merchants(DIGITAL), TOSS_CLIENT_KEY__DIGITAL: 'test_ck_d', TOSS_SECRET_KEY__DIGITAL: 'test_sk_d' };
  const r = categoryReadiness(env, 'digital');
  assert.equal(r.ready, true); assert.equal(r.sandbox, true); assert.equal(r.live, false);
  assert.equal(linkReadiness(env, { goods: 'digital' }).ready, false, 'public payment links never open on test keys');
});

test('billing-only merchant rejects one-time sales; digital-only merchant rejects subscriptions', () => {
  // billing contract registered under 'digital' (old instruction) cannot sell one-time digital goods
  const billingAsDigital = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, product: 'billing', approved: true } }), ...DKEYS };
  assert.ok(categoryReadiness(billingAsDigital, 'digital').missing.includes('general-payment-contract-missing'));
  assert.equal(sellerProfile(billingAsDigital, 'digital'), null);
  // ...nor subscriptions (subscriptions use only the 'billing' profile)
  assert.ok(homepageBillingReadiness(billingAsDigital).missing.includes('billing-merchant-not-registered'));
  // a general contract registered as 'billing' cannot run automatic billing
  const generalAsBilling = { ...PHYS, ...merchants({ billing: { ...BILLING.billing, product: 'general', approved: true } }), ...BKEYS };
  assert.ok(homepageBillingReadiness(generalAsBilling).missing.includes('billing-contract-missing'));
  // payment links never use the billing merchant
  const both = { ...PHYS, ...merchants({ ...BILLING, billing: { ...BILLING.billing, approved: true } }), ...BKEYS };
  assert.equal(sellerProfile(both, 'subscription'), null);
  assert.equal(sellerProfile(both, 'billing'), null);
});

test('duplicate MID across categories and secret-key reuse are refused', () => {
  const dupMid = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, approved: true }, billing: { ...BILLING.billing, mid: 'q_digi0001', approved: true } }), ...DKEYS, ...BKEYS };
  assert.ok(categoryReadiness(dupMid, 'digital').missing.includes('duplicate-mid-across-categories'));
  assert.ok(categoryReadiness(dupMid, 'billing').missing.includes('duplicate-mid-across-categories'));
  const physMid = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, mid: 'q_ekodib62hb', approved: true } }), ...DKEYS };
  assert.ok(categoryReadiness(physMid, 'digital').missing.includes('physical-goods-mid-not-allowed'));
  const reuse = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, approved: true } }), TOSS_CLIENT_KEY__DIGITAL: 'live_ck_digi', TOSS_SECRET_KEY__DIGITAL: 'live_sk_phys' };
  assert.ok(categoryReadiness(reuse, 'digital').missing.includes('merchant-key-reused-across-categories'));
  assert.equal(sellerProfile(reuse, 'digital'), null);
});

test('wrong owner, absent profile, wrong category and test/live mismatch fail closed', () => {
  const owner = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, owner: '에코디교회', approved: true } }), ...DKEYS };
  assert.ok(categoryReadiness(owner, 'digital').missing.includes('merchant-owner-not-ekodibiz'));
  assert.ok(categoryReadiness(PHYS, 'digital').missing.includes('digital-merchant-not-registered'));
  assert.ok(categoryReadiness(PHYS, 'billing').missing.includes('billing-merchant-not-registered'));
  const cat = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, category: 'physical', approved: true } }), ...DKEYS };
  assert.ok(categoryReadiness(cat, 'digital').missing.includes('merchant-category-mismatch'));
  const mixed = { ...PHYS, ...merchants({ digital: { ...DIGITAL.digital, approved: true } }), TOSS_CLIENT_KEY__DIGITAL: 'live_ck_d', TOSS_SECRET_KEY__DIGITAL: 'test_sk_d' };
  assert.ok(categoryReadiness(mixed, 'digital').missing.includes('key-mode-mismatch'));
  assert.ok(categoryReadiness(PHYS, 'unknown').missing.includes('unknown-goods-category'));
  // an extra profile with no category is never used for category payments
  assert.equal(merchantProfiles({ ...merchants({ church: { mid: 'q_church01', owner: 'EKODIBIZ' } }) }).church.category, '');
});

test('legacy orders: lookup/refund stay on the recorded profile even when new sales are blocked', () => {
  // old config: digital profile with a billing contract, live keys, never approved
  const legacy = { ...PHYS, ...merchants({ digital: { mid: 'q_digi0001', owner: 'EKODIBIZ', product: 'billing' } }), ...DKEYS };
  assert.equal(categoryReadiness(legacy, 'digital').ready, false);
  const existing = categoryReadiness(legacy, 'digital', { operation: 'existing', profileId: profileFromOrderId('HP-mdigital-hp-abcd1234-20261209') });
  assert.equal(existing.ready, true); assert.equal(existing.profile, 'digital'); assert.equal(existing.mid, 'q_digi0001');
  assert.equal(linkReadiness(legacy, { profileId: 'digital', operation: 'existing' }).ready, true);
  assert.equal(linkReadiness(legacy, { profileId: 'digital' }).ready, false);
  // physical historic orders keep the default profile
  assert.equal(profileFromOrderId('QTIN-202612-abc'), 'ekodi');
});

test('homepage subscription orders are tagged with the billing profile, not digital', () => {
  assert.equal(HOMEPAGE_BILLING_PROFILE, 'billing');
  const order = homepageOrderPlan({ slug: 'hp-abcd1234', plan: 'S1' }, { firstPayment: 9900 }, Date.parse('2026-12-13T00:00:00Z'));
  assert.equal(profileFromOrderId(order.orderId), 'billing');
  assert.equal(tagOrderId('PL-abc12345', 'physical'), 'PL-mphysical-abc12345');
  const pending = { ...PHYS, ...merchants(BILLING), ...BKEYS };
  const r = homepageBillingReadiness(pending);
  assert.equal(r.ready, false); assert.ok(r.missing.includes('pg-approval-not-verified')); assert.equal(r.contract, 'preparing');
});

test('admin overview lists three categories with contract and approval state, never key values', () => {
  const env = { ...PHYS, ...merchants({ ...DIGITAL, ...BILLING }), ...DKEYS, ...BKEYS };
  const o = categoryOverview(env);
  assert.deepEqual(o.map(x => x.category), ['physical', 'digital', 'billing']);
  assert.deepEqual(o.map(x => x.contractLabel), ['사용 중', '심사 중', '신청 준비 중']);
  assert.deepEqual(o.map(x => x.live), [true, false, false]);
  assert.doesNotMatch(JSON.stringify(o), /live_(ck|sk)_/);
});
