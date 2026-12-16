// EKODIPAY-BILLING-ENGINE-001 — 구독 자동결제 엔진 회귀 테스트. 토스는 모의(toss 주입), 키는 합성 test_ 값. 실결제 없음.
import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
const BILLING_SQL = readFileSync(new URL('../migrations/202612131500_ekodipay_subscriptions.sql', import.meta.url), 'utf8');
import { TossError } from '../ekodipay-core.js';
import {
  newCustomerKey, billingReadiness, sealBillingKey, openBillingKey, issueBillingKey, planCharge, billingOrderId, chargeSubscription,
  resolveUncertain, cancelSubscription, renewalNoticeDue, proratedRefund, hasEntitlement, acquireLease, releaseLease, BILLING_TIMEOUT_MS,
} from '../ekodipay-billing.js';
import { handleEkodiPayLink, LINK_BASE } from '../ekodipay-link.js';

const SECRET = 'x'.repeat(40);
const merchants = (b = {}) => JSON.stringify({ billing: { mid: 'q_bill0001', owner: 'EKODIBIZ', product: 'billing', contract: 'preparing', ...b } });
const SANDBOX = { PAYMENTS_ENABLED: 'true', EKODIPAY_MERCHANTS: merchants(), TOSS_CLIENT_KEY__BILLING: 'test_ck_bill', TOSS_SECRET_KEY__BILLING: 'test_sk_bill', EKODIPAY_BILLING_KEY_SECRET: SECRET };
const LIVE_PENDING = { ...SANDBOX, TOSS_CLIENT_KEY__BILLING: 'live_ck_bill', TOSS_SECRET_KEY__BILLING: 'live_sk_bill' };
const T0 = Date.parse('2026-12-13T00:00:00Z');
const DAY = 86_400_000;

async function sub(extra = {}) {
  return { id: 'sub_abc123', amount: 9900, orderName: '에코디 홈페이지 S1', interval: 'month', customerKey: newCustomerKey(),
    billingKeySealed: await sealBillingKey(SANDBOX, 'bk_SECRET_BILLING_KEY'), consentAt: '2026-12-01T00:00:00Z', consentVersion: 'v2026-12',
    status: 'active', currentPeriodStart: '2026-11-13T00:00:00Z', currentPeriodEnd: '2026-12-13T00:00:00Z', nextBillingAt: '2026-12-13T00:00:00Z', failedAttempts: 0, ...extra };
}
const tossDone = calls => async (env, profile, path, opt) => { calls.push({ profile, path, opt }); return { status: 'DONE', orderId: opt.body.orderId, totalAmount: opt.body.amount, paymentKey: 'pk_1' }; };

test('readiness: billing merchant only; live before approval is closed, sandbox works', () => {
  assert.equal(billingReadiness({}).ready, false);
  assert.ok(billingReadiness({}).missing.includes('billing-merchant-not-registered'));
  assert.equal(billingReadiness(SANDBOX).sandbox, true);
  const live = billingReadiness(LIVE_PENDING);
  assert.equal(live.ready, false); assert.ok(live.missing.includes('pg-approval-not-verified'));
  assert.equal(billingReadiness({ ...LIVE_PENDING, EKODIPAY_MERCHANTS: merchants({ approved: true }) }).live, true);
});

test('customerKey is random, 22-255 chars, never an email or member id', () => {
  const a = newCustomerKey(), b = newCustomerKey();
  assert.notEqual(a, b); assert.match(a, /^[A-Za-z0-9\-_=.@]{22,255}$/); assert.doesNotMatch(a, /@/);
});

test('billing key is sealed (AES-GCM) and never stored in plain text', async () => {
  const sealed = await sealBillingKey(SANDBOX, 'bk_PLAIN');
  assert.doesNotMatch(sealed, /bk_PLAIN/); assert.equal(await openBillingKey(SANDBOX, sealed), 'bk_PLAIN');
  await assert.rejects(sealBillingKey({}, 'bk'), e => e.code === 'BILLING_KEY_SECRET_MISSING');
  await assert.rejects(openBillingKey({ EKODIPAY_BILLING_KEY_SECRET: 'y'.repeat(40) }, sealed));
});

test('issueBillingKey uses the billing profile, official path and returns only the sealed key', async () => {
  const calls = []; const ck = newCustomerKey();
  const toss = async (env, profile, path, opt) => { calls.push({ profile, path, opt }); return { billingKey: 'bk_NEW', customerKey: ck, cardCompany: '신한', cardNumber: '43301234****123*' }; };
  const out = await issueBillingKey(SANDBOX, { authKey: 'auth_1', customerKey: ck }, { toss });
  assert.equal(calls[0].profile, 'billing'); assert.equal(calls[0].path, '/v1/billing/authorizations/issue'); assert.ok(calls[0].opt.timeoutMs >= 60000);
  assert.doesNotMatch(JSON.stringify(out), /bk_NEW/); assert.equal(await openBillingKey(SANDBOX, out.billingKeySealed), 'bk_NEW');
  await assert.rejects(issueBillingKey(LIVE_PENDING, { authKey: 'a', customerKey: ck }, { toss }), e => e.code === 'BILLING_NOT_READY');
  const wrong = async () => ({ billingKey: 'bk', customerKey: 'other-customer-key-0000000' });
  await assert.rejects(issueBillingKey(SANDBOX, { authKey: 'a', customerKey: ck }, { toss: wrong }), e => e.code === 'BILLING_KEY_MISMATCH');
});

test('no charge without explicit consent, payment method, or trial-conversion consent', async () => {
  assert.equal(planCharge(await sub({ consentAt: null }), T0).reason, 'auto-pay-consent-missing');
  assert.equal(planCharge(await sub({ billingKeySealed: null }), T0).reason, 'payment-method-missing');
  assert.equal(planCharge(await sub({ status: 'trialing' }), T0).reason, 'trial-conversion-consent-missing');
  assert.equal(planCharge(await sub({ status: 'trialing', trialConversionConsentAt: '2026-12-01T00:00:00Z' }), T0).due, true);
  assert.equal(planCharge(await sub({ nextBillingAt: '2026-12-14T00:00:00Z' }), T0).reason, 'not-yet');
});

test('renewal charge: billing profile, idempotent order id, entitlement only after DONE + amount match', async () => {
  const calls = []; const s = await sub();
  const r = await chargeSubscription(SANDBOX, s, { toss: tossDone(calls), now: T0 });
  assert.equal(r.outcome, 'paid'); assert.equal(calls[0].profile, 'billing');
  assert.match(calls[0].path, /^\/v1\/billing\/bk_SECRET_BILLING_KEY$/);
  assert.equal(calls[0].opt.idempotencyKey, r.orderId); assert.equal(r.orderId, billingOrderId(s, 1)); assert.match(r.orderId, /^SUB-mbilling-/);
  assert.equal(calls[0].opt.body.customerKey, s.customerKey); assert.ok(calls[0].opt.timeoutMs >= 60000 && BILLING_TIMEOUT_MS >= 60000);
  assert.equal(r.patch.entitlementUntil, '2027-01-13T00:00:00.000Z'); assert.equal(r.patch.nextBillingAt, '2027-01-13T00:00:00.000Z');
  // amount mismatch or non-DONE never grants entitlement
  const bad = async (e, p, path, opt) => ({ status: 'DONE', orderId: opt.body.orderId, totalAmount: 100 });
  const m = await chargeSubscription(SANDBOX, s, { toss: bad, now: T0 });
  assert.equal(m.outcome, 'failed'); assert.equal(m.patch.entitlementUntil, undefined);
});

test('failure retries 1·3·5 days then expires; no further attempts after expiry', async () => {
  const decline = async () => { throw new TossError('카드 한도 초과', { code: 'EXCEED_MAX_AMOUNT', status: 400 }); };
  let s = await sub();
  const f1 = await chargeSubscription(SANDBOX, s, { toss: decline, now: T0 });
  assert.equal(f1.outcome, 'failed'); assert.equal(f1.patch.status, 'past_due'); assert.equal(f1.patch.nextRetryAt, new Date(T0 + DAY).toISOString());
  s = { ...s, ...f1.patch };
  assert.equal(planCharge(s, T0).reason, 'not-yet');
  const f2 = await chargeSubscription(SANDBOX, s, { toss: decline, now: T0 + DAY }); s = { ...s, ...f2.patch };
  assert.equal(f2.orderId, billingOrderId(s, 2));
  const f3 = await chargeSubscription(SANDBOX, s, { toss: decline, now: T0 + 4 * DAY }); s = { ...s, ...f3.patch };
  const f4 = await chargeSubscription(SANDBOX, s, { toss: decline, now: T0 + 9 * DAY }); s = { ...s, ...f4.patch };
  assert.equal(f4.outcome, 'expired'); assert.equal(planCharge(s, T0 + 30 * DAY).reason, 'expired');
});

test('uncertain result blocks the next attempt until the same order id is re-queried', async () => {
  const timeout = async () => { throw new TossError('지연', { code: 'TOSS_TIMEOUT', status: 504 }); };
  let s = await sub();
  const u = await chargeSubscription(SANDBOX, s, { toss: timeout, now: T0 });
  assert.equal(u.outcome, 'uncertain'); assert.equal(u.patch.entitlementUntil, undefined);
  s = { ...s, ...u.patch };
  assert.equal(planCharge(s, T0).reason, 'previous-result-uncertain');
  const calls = [];
  const lookup = async (e, profile, path) => { calls.push({ profile, path }); return { status: 'DONE', orderId: u.orderId, totalAmount: 9900 }; };
  const r = await resolveUncertain(SANDBOX, s, { toss: lookup, now: T0 });
  assert.equal(calls[0].path, `/v1/payments/orders/${u.orderId}`); assert.equal(calls[0].profile, 'billing');
  assert.equal(r.outcome, 'paid'); assert.equal(r.patch.pendingOrderId, null);
  const notFound = async () => { throw new TossError('없음', { code: 'NOT_FOUND_PAYMENT', status: 404 }); };
  assert.equal((await resolveUncertain(SANDBOX, s, { toss: notFound, now: T0 })).outcome, 'failed');
});

test('cancel: no charge on/after the effective date; immediate cancel revokes entitlement', async () => {
  const s = await sub({ currentPeriodEnd: '2027-01-13T00:00:00Z', nextBillingAt: '2027-01-13T00:00:00Z', entitlementUntil: '2027-01-13T00:00:00Z' });
  const c = cancelSubscription(s, { now: T0 });
  assert.equal(c.cancelAt, '2027-01-13T00:00:00.000Z'); assert.equal(c.status, 'active');
  const after = { ...s, ...c };
  assert.equal(planCharge(after, Date.parse('2027-01-13T00:00:00Z')).reason, 'canceled');
  assert.equal(hasEntitlement(after, Date.parse('2027-01-12T00:00:00Z')), true);
  const now = cancelSubscription(s, { now: T0, immediate: true });
  assert.equal(now.status, 'canceled'); assert.equal(hasEntitlement({ ...s, ...now }, T0 + 1), false);
  assert.equal(renewalNoticeDue(after, Date.parse('2027-01-08T00:00:00Z')), false);
});

test('renewal notice 7 days before, once per period; prorated refund floors', async () => {
  const s = await sub({ nextBillingAt: '2026-12-20T00:00:00Z' });
  assert.equal(renewalNoticeDue(s, T0), true);
  assert.equal(renewalNoticeDue({ ...s, lastNoticeFor: s.nextBillingAt }, T0), false);
  assert.equal(renewalNoticeDue(s, T0 - 2 * DAY), false);
  assert.equal(proratedRefund({ amount: 30000, periodStart: '2026-12-01T00:00:00Z', periodEnd: '2026-12-31T00:00:00Z', at: '2026-12-11T00:00:00Z' }), 20000);
  assert.equal(proratedRefund({ amount: 30000, periodStart: '2026-12-01T00:00:00Z', periodEnd: '2026-12-31T00:00:00Z', at: '2027-01-02T00:00:00Z' }), 0);
});

test('concurrent renewal/cancel: only one holder of the lease', async () => {
  const db = new DatabaseSync(':memory:'); db.exec(BILLING_SQL);
  db.prepare("INSERT INTO ekodipay_subscriptions(id,site,plan,amount,order_name,owner_ref,customer_key,created_at,updated_at) VALUES('s1','homepage','S1',9900,'x','o',?, 'n','n')").run(newCustomerKey());
  const d1 = { prepare: sql => { const st = { a: [], bind(...a) { st.a = a; return st; }, async run() { const r = db.prepare(sql).run(...st.a); return { meta: { changes: Number(r.changes) } }; } }; return st; } };
  assert.equal(await acquireLease(d1, 's1', T0), true);
  assert.equal(await acquireLease(d1, 's1', T0 + 1000), false);
  assert.equal(await acquireLease(d1, 's1', T0 + 200_000), true, 'expired lease can be taken over');
  await releaseLease(d1, 's1'); assert.equal(await acquireLease(d1, 's1', T0), true);
});

test('public billing health reports state without keys or MID', async () => {
  const r = await handleEkodiPayLink(new Request(`https://ekodi.kr${LINK_BASE}/api/billing/health`), LIVE_PENDING);
  const t = await r.text(); const d = JSON.parse(t);
  assert.equal(d.service, 'ekodipay-billing'); assert.equal(d.ready, false); assert.ok(d.missing.includes('pg-approval-not-verified'));
  assert.doesNotMatch(t, /live_(ck|sk)_bill|q_bill0001/);
});
