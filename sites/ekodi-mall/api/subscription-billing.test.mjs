// MALL-SUBSCRIPTION-BILLING-SERVER-001
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { refundQuote, nextPeriodEnd, billingMode, subscriptionReadiness, priceFor, confirmSubscription, runSubscriptionBilling,
  viewSubscription, cancelSubscription, seal, unseal, handleSubscriptionRequest } from './subscription-billing.js';

class Stmt { constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...a) { this.args = a.map(v => v === undefined ? null : v); return this; }
  async first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  async run() { const r = this.db.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes) } }; } }
function d1() { const db = new DatabaseSync(':memory:'); db.exec(readFileSync(new URL('./migrations/0035_subscription_billing.sql', import.meta.url), 'utf8')); return { raw: db, prepare: s => new Stmt(db, s) }; }
const env = db => ({ DB: db, TOSS_BILLING_SECRET_KEY: 'test_sk_abc123', SUBSCRIPTION_VAULT_KEY: 'vault-material-for-tests' });
function tossMock({ failCharges = 0 } = {}) {
  const calls = []; let charges = 0;
  const impl = async (url, init) => {
    const body = JSON.parse(init.body); calls.push({ url, body, auth: init.headers.authorization });
    if (url.endsWith('/v1/billing/authorizations/issue')) return new Response(JSON.stringify({ billingKey: 'bk_secret_value', customerKey: body.customerKey, cardCompany: '신한', card: { number: '4330****1234' } }), { status: 200 });
    charges++;
    if (charges <= failCharges) return new Response(JSON.stringify({ code: 'REJECT_CARD_COMPANY', message: '카드사 거절' }), { status: 400 });
    return new Response(JSON.stringify({ status: 'DONE', totalAmount: body.amount, paymentKey: `pk_${charges}`, approvedAt: '2027-01-01T00:00:00+09:00' }), { status: 200 });
  };
  return { impl, calls };
}
const buyer = { name: '홍길동', email: 'buyer@example.com', phone: '010-0000-0000' };
const confirmBody = (extra = {}) => ({ authKey: 'auth_x', customerKey: 'ekodi-sub-1234abcd-5678', plan: 'S2', contract: 'monthly', buyer, agreeBilling: true, agreeRefund: true, ...extra });

test('refund is prorated by remaining days (Toss rule): 19,900 x 20/30 = 13,266', () => {
  const q = refundQuote({ amount: 19900, periodStart: '2027-01-01T00:00:00.000Z', periodEnd: '2027-01-31T00:00:00.000Z', cancelAt: '2027-01-11T00:00:00.000Z' });
  assert.deepEqual([q.totalDays, q.usedDays, q.remainingDays, q.refund], [30, 10, 20, 13266]);
  assert.equal(refundQuote({ amount: 199000, periodStart: '2027-01-01T00:00:00Z', periodEnd: '2028-01-01T00:00:00Z', cancelAt: '2027-01-01T00:00:00Z', started: false }).refund, 199000);
  assert.equal(refundQuote({ amount: 9900, periodStart: '2027-01-01T00:00:00Z', periodEnd: '2027-01-31T00:00:00Z', cancelAt: '2027-01-11T00:00:00Z', extraCost: 99999 }).refund, 0);
});

test('next charge date keeps the anchor day and clamps to month end (KST)', () => {
  assert.equal(nextPeriodEnd('2027-01-30T15:00:00.000Z', 'monthly', 31), '2027-02-27T15:00:00.000Z'); // 2/28 KST
  assert.equal(nextPeriodEnd('2027-02-27T15:00:00.000Z', 'monthly', 31), '2027-03-30T15:00:00.000Z'); // 3/31 KST
  assert.equal(nextPeriodEnd('2026-12-30T15:00:00.000Z', 'annual', 31), '2027-12-30T15:00:00.000Z');
});

test('only test secret keys work until live is explicitly approved; prices come from the source of truth', () => {
  assert.equal(billingMode({ TOSS_BILLING_SECRET_KEY: 'test_sk_x1' }).mode, 'test');
  assert.equal(billingMode({ TOSS_BILLING_SECRET_KEY: 'live_sk_x1' }).mode, 'off');
  assert.deepEqual(subscriptionReadiness({ TOSS_BILLING_SECRET_KEY: 'live_sk_x1', SUBSCRIPTION_VAULT_KEY: 'v' }).missing, ['SUBSCRIPTION_LIVE_NOT_APPROVED']);
  assert.equal(billingMode({ TOSS_BILLING_SECRET_KEY: 'live_sk_x1', SUBSCRIPTION_LIVE_ENABLED: 'true' }).mode, 'live');
  assert.deepEqual([priceFor('S1', 'monthly').amount, priceFor('s4', 'annual').amount], [9900, 499000]);
  assert.throws(() => priceFor('S9', 'monthly'), e => e.code === 'UNKNOWN_PLAN');
  assert.doesNotMatch(priceFor('S1', 'monthly').plan.name, /S1 S1/);
});

test('vault round-trip and no plaintext billing key in the DB', async () => {
  const e = env(d1());
  assert.equal(await unseal(e, await seal(e, 'bk_secret_value')), 'bk_secret_value');
});

test('confirm issues billing key, charges the server price once, stores secrets sealed, idempotent', async () => {
  const db = d1(); const e = env(db); const t = tossMock();
  const r = await confirmSubscription(e, confirmBody({ amount: 1 }), { fetchImpl: t.impl, now: '2027-01-10T03:00:00.000Z' });
  assert.equal(r.status, 'active'); assert.equal(r.amount, 19900); assert.equal(r.mode, 'test');
  assert.equal(r.nextChargeAt, '2027-02-09T15:00:00.000Z');
  assert.equal(t.calls[1].body.amount, 19900);
  assert.match(t.calls[0].auth, /^Basic /);
  const row = db.raw.prepare('SELECT * FROM subscriptions').get();
  assert.ok(!JSON.stringify(row).includes('bk_secret_value')); assert.ok(!JSON.stringify(row).includes('01000000000'));
  assert.ok(!JSON.stringify(row).includes(r.manageToken));
  const again = await confirmSubscription(e, confirmBody(), { fetchImpl: t.impl });
  assert.equal(again.duplicate, true); assert.equal(t.calls.length, 2);
});

test('consent and buyer info are required; first payment failure charges nothing and cancels', async () => {
  const e = env(d1());
  await assert.rejects(confirmSubscription(e, confirmBody({ agreeRefund: false }), { fetchImpl: tossMock().impl }), x => x.code === 'CONSENT_REQUIRED');
  await assert.rejects(confirmSubscription(e, confirmBody({ customerKey: 'ekodi-sub-zzzz9999-0000' }), { fetchImpl: tossMock({ failCharges: 1 }).impl }), x => x.status === 402);
  assert.equal(e.DB.raw.prepare("SELECT status FROM subscriptions WHERE customer_key='ekodi-sub-zzzz9999-0000'").get().status, 'canceled');
});

test('renewal charges on the due date; failures retry every 3 days up to 3 times, then suspend', async () => {
  const db = d1(); const e = env(db);
  await confirmSubscription(e, confirmBody(), { fetchImpl: tossMock().impl, now: '2027-01-10T03:00:00.000Z' });
  const ok = await runSubscriptionBilling(e, { now: '2027-02-09T16:00:00.000Z', fetchImpl: tossMock().impl });
  assert.equal(ok.charged, 1);
  assert.equal(db.raw.prepare('SELECT next_charge_at FROM subscriptions').get().next_charge_at, '2027-03-09T15:00:00.000Z');
  const bad = tossMock({ failCharges: 99 });
  let now = Date.parse('2027-03-09T16:00:00.000Z');
  const r1 = await runSubscriptionBilling(e, { now: new Date(now).toISOString(), fetchImpl: bad.impl });
  assert.equal(r1.failed, 1);
  let s = db.raw.prepare('SELECT status,retry_count,next_retry_at FROM subscriptions').get();
  assert.equal(s.status, 'past_due'); assert.equal(s.next_retry_at, new Date(now + 3 * 86400000).toISOString());
  for (let i = 0; i < 3; i++) { now += 3 * 86400000; await runSubscriptionBilling(e, { now: new Date(now).toISOString(), fetchImpl: bad.impl }); }
  s = db.raw.prepare('SELECT status,retry_count FROM subscriptions').get();
  assert.deepEqual([s.status, s.retry_count], ['suspended', 3]);
  assert.equal(db.raw.prepare("SELECT COUNT(*) n FROM subscription_charges WHERE status='failed'").get().n, 4); // 1 + 3 retries
});

test('annual renewal notice is recorded once, 10 days before', async () => {
  const db = d1(); const e = env(db);
  await confirmSubscription(e, confirmBody({ contract: 'annual', customerKey: 'ekodi-sub-annual01-0001' }), { fetchImpl: tossMock().impl, now: '2027-01-10T03:00:00.000Z' });
  const early = await runSubscriptionBilling(e, { now: '2027-12-29T00:00:00.000Z', fetchImpl: tossMock().impl });
  assert.equal(early.notices, 0);
  const due = await runSubscriptionBilling(e, { now: '2027-12-31T00:00:00.000Z', fetchImpl: tossMock().impl });
  assert.equal(due.notices, 1);
  assert.equal((await runSubscriptionBilling(e, { now: '2028-01-01T00:00:00.000Z', fetchImpl: tossMock().impl })).notices, 0);
});

test('manage link shows the prorated refund; cancel stops future charges without executing a refund', async () => {
  const db = d1(); const e = env(db);
  const r = await confirmSubscription(e, confirmBody(), { fetchImpl: tossMock().impl, now: '2027-01-10T03:00:00.000Z' });
  const v = await viewSubscription(e, r.manageToken, { now: '2027-01-20T03:00:00.000Z' });
  assert.equal(v.refundQuote.rule, 'remaining-days');
  const c = await cancelSubscription(e, { token: r.manageToken }, { now: '2027-01-20T03:00:00.000Z' });
  assert.equal(c.status, 'canceled'); assert.equal(c.refundExecution, 'manual_review'); assert.equal(c.nextChargeAt, null);
  assert.equal((await runSubscriptionBilling(e, { now: '2027-03-01T00:00:00.000Z', fetchImpl: tossMock().impl })).charged, 0);
  const after = await viewSubscription(e, r.manageToken, { now: '2027-01-25T03:00:00.000Z' });
  assert.equal(after.refundLocked, true); assert.equal(after.refundQuote.refund, c.refundQuote.refund);
  const bad = await handleSubscriptionRequest(new Request('https://x/api/subscriptions/manage?token=short'), e);
  assert.equal(bad.status, 404);
});
