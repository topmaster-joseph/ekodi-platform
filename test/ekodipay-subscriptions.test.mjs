// EKODIPAY-SUBSCRIPTIONS-001 — 구독 서비스 흐름 테스트. sqlite D1, 토스·로그인 모의, 합성 test_ 키. 실결제 없음.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleSubscriptions, runBillingCycle, SUB_PAGE, TERMS_VERSION, toSub } from '../ekodipay-subscriptions.js';
import { openBillingKey } from '../ekodipay-billing.js';

const SQL = ['202612091800_ekodipay_links.sql', '202612120900_ekodipay_link_settings.sql', '202612131500_ekodipay_subscriptions.sql', '202612131900_ekodipay_billing_receipts.sql', '202612132000_ekodipay_billing_reconcile.sql']
  .map(f => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).join('\n');
const ORIGIN = 'https://ekodi.kr';
const DAY = 86_400_000;
const T0 = Date.parse('2026-12-13T03:00:00Z');
function d1(sqlite) {
  const prepare = sql => { const st = { a: [], bind(...a) { st.a = a; return st; }, async first() { return sqlite.prepare(sql).get(...st.a) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...st.a) }; }, async run() { const r = sqlite.prepare(sql).run(...st.a); return { meta: { changes: Number(r.changes) } }; } }; return st; };
  return { prepare, async batch(l) { for (const s of l) await s.run(); } };
}
const BILLING = JSON.stringify({ billing: { mid: 'q_bill0001', owner: 'EKODIBIZ', product: 'billing', contract: 'preparing' } });
function setup(extra = {}) {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec(SQL);
  return { sqlite, env: { DB: d1(sqlite), PAYMENTS_ENABLED: 'true', EKODIPAY_MERCHANTS: BILLING, TOSS_CLIENT_KEY__BILLING: 'test_ck_bill', TOSS_SECRET_KEY__BILLING: 'test_sk_bill',
    EKODIPAY_BILLING_KEY_SECRET: 'z'.repeat(40), EKODIPAY_LINK_OPERATORS: 'joseph@ekodi.kr', ...extra } };
}
const member = (id, email) => async () => new Response(JSON.stringify({ id, email, email_confirmed_at: '2026-01-01' }));
const req = (path, { method = 'GET', body, origin = ORIGIN } = {}) => new Request(ORIGIN + path, { method,
  headers: { 'content-type': 'application/json', authorization: `Bearer ${'t'.repeat(40)}`, ...(origin ? { origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
const call = (env, path, opt = {}, fetcher = member('u1', 'member@example.com'), extra = {}) => handleSubscriptions(req(path, opt), env, { fetcher, now: T0, ...extra });
const op = member('op', 'joseph@ekodi.kr');
async function addPlan(env, plan) { return call(env, '/ekodipay/link/api/sub/admin/plans', { method: 'POST', body: plan }, op); }
function tossMock(log, { charge = 'DONE' } = {}) {
  return async (env, profile, path, opt = {}) => {
    if (path.startsWith('/v1/payments/orders/')) throw new Error('reconcile lookup not mocked'); // 대조 조회는 결제 호출로 세지 않는다
    log.push({ profile, path, body: opt.body });
    if (path === '/v1/billing/authorizations/issue') return { billingKey: 'bk_REAL_SECRET', customerKey: opt.body.customerKey, cardCompany: '신한', cardNumber: '43301234****123*' };
    if (path.startsWith('/v1/billing/')) {
      if (charge !== 'DONE') { const { TossError } = await import('../ekodipay-core.js'); throw new TossError('거절', { code: 'REJECT_CARD_PAYMENT', status: 400 }); }
      return { status: 'DONE', orderId: opt.body.orderId, totalAmount: opt.body.amount, paymentKey: 'pk_' + opt.body.orderId };
    }
    throw new Error('unexpected ' + path);
  };
}

test('plans: operator only, validated, no invented prices', async () => {
  const { env } = setup();
  assert.equal((await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 })).status, 200);
  assert.equal((await call(env, '/ekodipay/link/api/sub/admin/plans', { method: 'POST', body: { id: 'x-plan', site: 'homepage', name: 'x', amount: 9900 } })).status, 403);
  assert.equal((await addPlan(env, { id: 'bad', site: 'homepage', name: 'x', amount: 50 })).status, 400);
  assert.equal((await addPlan(env, { id: 'trial-3', site: 'ai', name: 'x', amount: 9900, trialDays: 3 })).status, 400, 'trial shorter than notice window refused');
  const d = await (await call(env, '/ekodipay/link/api/sub/plans')).json();
  assert.equal(d.ready, true); assert.equal(d.sandbox, true);
  // 기본 가격표(PRICEBOOK) + 관리자 저장값: 같은 코드는 관리자 값 우선, 준비 중(inactive)은 판매 목록에서 빠진다.
  const hb = d.plans.filter(p => p.id === 'homepage-basic');
  assert.equal(hb.length, 1); assert.equal(hb[0].source, 'admin');
  assert.ok(d.plans.some(p => p.id === 'ai-plus' && p.amount === 9900 && p.source === 'pricebook'));
  assert.ok(!d.plans.some(p => p.id === 'office-personal'), 'office is 준비 중');
});

test('start requires login, consent and an open billing merchant', async () => {
  const { env } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const anon = await handleSubscriptions(new Request(ORIGIN + '/ekodipay/link/api/sub/start', { method: 'POST', headers: { origin: ORIGIN, 'content-type': 'application/json' }, body: '{}' }), env, { now: T0 });
  assert.equal(anon.status, 401);
  assert.equal((await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic' } })).status, 400);
  const closed = setup({ TOSS_CLIENT_KEY__BILLING: 'live_ck_bill', TOSS_SECRET_KEY__BILLING: 'live_sk_bill' });
  await addPlan(closed.env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  assert.equal((await call(closed.env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).status, 503, 'live before approval stays closed');
});

test('card registration → first payment → entitlement only after DONE; billing key sealed', async () => {
  const { env, sqlite } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  assert.match(s.clientKey, /^test_ck_/); assert.equal(s.sandbox, true); assert.match(s.successUrl, /card-success\?sid=sub_/);
  // a forged customerKey cannot complete someone else's registration
  const forged = await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=ekc_forged000000000000000000&authKey=a`, {}, null, { toss: tossMock([]) });
  assert.match(forged.headers.get('location'), /result=invalid/);
  const log = [];
  const ok = await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=auth_1`, {}, null, { toss: tossMock(log) });
  assert.match(ok.headers.get('location'), /result=paid/);
  assert.deepEqual(log.map(x => x.profile), ['billing', 'billing']);
  const row = toSub(sqlite.prepare('SELECT * FROM ekodipay_subscriptions WHERE id=?').get(s.id));
  assert.equal(row.status, 'active'); assert.doesNotMatch(row.billingKeySealed, /bk_REAL_SECRET/); assert.equal(await openBillingKey(env, row.billingKeySealed), 'bk_REAL_SECRET');
  assert.equal(row.entitlementUntil, '2027-01-13T03:00:00.000Z');
  assert.equal(sqlite.prepare("SELECT count(*) n FROM ekodipay_billing_attempts WHERE outcome='paid'").get().n, 1);
  // replaying the success URL never charges again
  const again = await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=auth_1`, {}, null, { toss: tossMock(log) });
  assert.match(again.headers.get('location'), /result=invalid/); assert.equal(log.length, 2);
  // member sees own subscription without keys; another member sees nothing
  const mine = await (await call(env, '/ekodipay/link/api/sub/mine')).text();
  assert.match(mine, /homepage-basic/); assert.doesNotMatch(mine, /ekc_|bk_|v1\./);
  const other = await (await call(env, '/ekodipay/link/api/sub/mine', {}, member('u2', 'other@example.com'))).json();
  assert.equal(other.subscriptions.length, 0);
  // duplicate active plan refused
  assert.equal((await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).status, 409);
});

test('renewal: notice 7 days before, charge only after notice is 3+ days old; cancel stops further charges', async () => {
  const { env, sqlite } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  const renewAt = Date.parse('2027-01-13T03:00:00Z');
  const log = [];
  let r = await runBillingCycle(env, renewAt - 7 * DAY, { toss: tossMock(log) });
  assert.equal(r.notices, 1); assert.equal(r.paid, 0);
  r = await runBillingCycle(env, renewAt - 7 * DAY, { toss: tossMock(log) });
  assert.equal(r.notices, 0, 'notice is recorded once per period');
  r = await runBillingCycle(env, renewAt, { toss: tossMock(log) });
  assert.equal(r.paid, 1); assert.equal(log.length, 1);
  r = await runBillingCycle(env, renewAt + 1000, { toss: tossMock(log) });
  assert.equal(r.paid, 0, 'same period is not charged twice');
  // cancel at period end → the next period is never charged
  const c = await (await call(env, `/ekodipay/link/api/sub/${s.id}/cancel`, { method: 'POST', body: {} }, undefined, { now: renewAt + DAY })).json();
  assert.equal(c.cancelAt, '2027-02-13T03:00:00.000Z');
  const end = Date.parse('2027-02-13T03:00:00Z');
  r = await runBillingCycle(env, end, { toss: tossMock(log) });
  assert.equal(r.closed, 1); assert.equal(r.paid, 0); assert.equal(log.length, 1);
  assert.equal(sqlite.prepare('SELECT status FROM ekodipay_subscriptions WHERE id=?').get(s.id).status, 'canceled');
});

test('renewal without a 3-day-old notice is deferred, not charged', async () => {
  const { env, sqlite } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  const log = [];
  const r = await runBillingCycle(env, Date.parse('2027-01-13T03:00:00Z'), { toss: tossMock(log) });
  assert.equal(r.notices, 0); assert.equal(r.deferred, 1); assert.equal(log.length, 0);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM ekodipay_billing_notices').get().n, 0);
});

test('trial: no charge without conversion consent; ends without payment; trial cancel is immediate', async () => {
  const { env, sqlite } = setup(); await addPlan(env, { id: 'ai-pro', site: 'ai', name: '프로', amount: 19900, trialDays: 14 });
  assert.equal((await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'ai-pro', consent: true, consentVersion: TERMS_VERSION } })).status, 400);
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'ai-pro', consent: true, consentVersion: TERMS_VERSION, trialConsent: true } })).json();
  const log = [];
  const ok = await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock(log) });
  assert.match(ok.headers.get('location'), /result=trial/); assert.equal(log.length, 1, 'only card registration, no charge');
  const c = await (await call(env, `/ekodipay/link/api/sub/${s.id}/cancel`, { method: 'POST', body: {} })).json();
  assert.equal(c.cancelAt, new Date(T0).toISOString());
  const row = sqlite.prepare('SELECT status, entitlement_until FROM ekodipay_subscriptions WHERE id=?').get(s.id);
  assert.equal(row.status, 'canceled'); assert.equal(row.entitlement_until, new Date(T0).toISOString());
  // legacy row without conversion consent: ends at trial end, never charged
  sqlite.prepare("UPDATE ekodipay_subscriptions SET status='trialing', cancel_at=NULL, trial_conversion_consent_at=NULL, next_billing_at=? WHERE id=?").run(new Date(T0 + 14 * DAY).toISOString(), s.id);
  const r = await runBillingCycle(env, T0 + 14 * DAY, { toss: tossMock(log) });
  assert.equal(r.closed, 1); assert.equal(log.length, 1);
  assert.equal(sqlite.prepare('SELECT status FROM ekodipay_subscriptions WHERE id=?').get(s.id).status, 'expired');
});

test('closed merchant: cycle only tidies states, never charges; admin metrics use real rows only', async () => {
  const { env } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  const closedEnv = { ...env, PAYMENTS_ENABLED: 'false' };
  const log = [];
  const r = await runBillingCycle(closedEnv, Date.parse('2027-01-13T03:00:00Z'), { toss: tossMock(log) });
  assert.equal(r.ready, false); assert.equal(log.length, 0);
  const a = await (await call(env, '/ekodipay/link/api/sub/admin', {}, op)).json();
  assert.equal(a.metrics.active, 1); assert.equal(a.metrics.mrr, 9900); assert.equal(a.metrics.arr, 118800);
  assert.equal((await call(env, '/ekodipay/link/api/sub/admin')).status, 403);
  const page = await (await call(env, SUB_PAGE)).text();
  assert.match(page, /나의 구독/); assert.match(page, /자동결제되는 것에 동의/); assert.match(page, /js\.tosspayments\.com\/v2\/standard/);
});

test('customer notices go by email when the channel works; live renewals wait for an emailed notice', async () => {
  const mails = [];
  const notifier = ok => ({ customerNotice: async n => { mails.push(n); return ok ? { ok: true } : { ok: false, code: 'SENDER_NOT_CONNECTED' }; } });
  const { env, sqlite } = setup({ OPERATOR_NOTIFY: notifier(true) });
  await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  assert.equal(mails.at(-1).kind, 'paid'); assert.equal(mails.at(-1).to, 'member@example.com'); assert.equal(mails.at(-1).source, 'ekodipay');
  const renewAt = Date.parse('2027-01-13T03:00:00Z');
  const r = await runBillingCycle(env, renewAt - 7 * DAY, { toss: tossMock([]) });
  assert.equal(r.emailed, 1); assert.equal(mails.at(-1).kind, 'renewal');
  assert.equal(sqlite.prepare('SELECT channel FROM ekodipay_billing_notices').get().channel, 'email');
  // live mode (approved billing merchant): an in-app-only notice does not allow the charge
  const live = { ...env, EKODIPAY_MERCHANTS: JSON.stringify({ billing: { mid: 'q_bill0001', owner: 'EKODIBIZ', product: 'billing', approved: true } }), TOSS_CLIENT_KEY__BILLING: 'live_ck_bill', TOSS_SECRET_KEY__BILLING: 'live_sk_bill', OPERATOR_NOTIFY: notifier(false) };
  sqlite.prepare("UPDATE ekodipay_billing_notices SET channel='in-app'").run();
  const log = [];
  const d = await runBillingCycle(live, renewAt, { toss: tossMock(log) });
  assert.equal(d.deferred, 1); assert.equal(log.length, 0);
  // once the email goes out (3+ days earlier), the live renewal proceeds
  sqlite.prepare("UPDATE ekodipay_billing_notices SET channel='email'").run();
  const p = await runBillingCycle({ ...live, OPERATOR_NOTIFY: notifier(true) }, renewAt, { toss: tossMock(log) });
  assert.equal(p.paid, 1); assert.equal(log.length, 1);
});

test('entitlement API: own subscriptions only, valid only while paid/trial period lasts', async () => {
  const { env } = setup(); await addPlan(env, { id: 'ai-pro', site: 'ai', name: '프로', amount: 19900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'ai-pro', consent: true, consentVersion: TERMS_VERSION } })).json();
  let e = await (await call(env, '/ekodipay/link/api/sub/entitlement?site=ai')).json();
  assert.equal(e.entitled, false, 'no entitlement before payment');
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  e = await (await call(env, '/ekodipay/link/api/sub/entitlement?site=ai')).json();
  assert.equal(e.entitled, true); assert.equal(e.plans[0].plan, 'ai-pro');
  assert.equal((await (await call(env, '/ekodipay/link/api/sub/entitlement?site=office')).json()).entitled, false);
  assert.equal((await (await call(env, '/ekodipay/link/api/sub/entitlement?site=ai', {}, member('u2', 'other@example.com'))).json()).entitled, false);
  assert.equal((await call(env, '/ekodipay/link/api/sub/entitlement?site=ai', {}, undefined, { now: Date.parse('2027-01-14T00:00:00Z') }).then(r => r.json())).entitled, false);
  assert.equal((await call(env, '/ekodipay/link/api/sub/entitlement?site=bogus')).status, 400);
});

test('e-receipt: only Toss-hosted receipt URLs are kept and shown in payment history', async () => {
  const { env, sqlite } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  const base = tossMock([]);
  const withReceipt = async (e, profile, path, opt) => { const r = await base(e, profile, path, opt); return path.startsWith('/v1/billing/authorizations') ? r : { ...r, method: '카드', approvedAt: '2026-12-13T12:00:00+09:00', receipt: { url: 'https://dashboard.tosspayments.com/receipt/redirection?transactionId=t1' } }; };
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: withReceipt });
  const mine = await (await call(env, '/ekodipay/link/api/sub/mine')).json();
  assert.match(mine.payments[0].receipt_url, /^https:\/\/dashboard\.tosspayments\.com\/receipt/);
  // a non-Toss receipt URL is never stored
  const s2 = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } }, member('u3', 'c@example.com'))).json();
  const evil = async (e, profile, path, opt) => { const r = await base(e, profile, path, opt); return path.startsWith('/v1/billing/authorizations') ? r : { ...r, receipt: { url: 'https://evil.example/receipt' } }; };
  await call(env, `${SUB_PAGE}/card-success?sid=${s2.id}&customerKey=${s2.customerKey}&authKey=a`, {}, null, { toss: evil });
  assert.equal(sqlite.prepare('SELECT count(*) n FROM ekodipay_billing_receipts').get().n, 1);
});

test('anomaly: too many unfinished card registrations in a day are blocked; failures alert the operator without PII', async () => {
  const alerts = [];
  const { env } = setup({ OPERATOR_NOTIFY: { notify: async n => { alerts.push(n); return { ok: true }; }, customerNotice: async () => ({ ok: true }) } });
  await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  for (let i = 0; i < 5; i++) {
    const r = await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } });
    assert.equal(r.status, 200);
  }
  assert.equal((await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).status, 429);
  // a failed renewal raises one operator alert with counts only
  const { env: env2 } = setup({ OPERATOR_NOTIFY: { notify: async n => { alerts.push(n); return { ok: true }; }, customerNotice: async () => ({ ok: true }) } });
  await addPlan(env2, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env2, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env2, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  const renewAt = Date.parse('2027-01-13T03:00:00Z');
  await runBillingCycle(env2, renewAt - 7 * DAY, { toss: tossMock([]) });
  await runBillingCycle(env2, renewAt, { toss: tossMock([], { charge: 'REJECT' }) });
  const a = alerts.at(-1);
  assert.equal(a.source, 'ekodipay'); assert.match(a.lines.join(' '), /결제 실패 1건/); assert.doesNotMatch(JSON.stringify(a), /@|member/);
});

test('accounting ledger CSV: operator only, paid rows of the KST month, finance-import columns, formula-safe', async () => {
  const { env, sqlite } = setup(); await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '=기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  assert.equal((await call(env, '/ekodipay/link/api/sub/admin/ledger.csv?month=2026-12')).status, 403);
  const r = await call(env, '/ekodipay/link/api/sub/admin/ledger.csv?month=2026-12', {}, op);
  assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /text\/csv/);
  const lines = (await r.text()).replace(/^﻿/, '').split('\n');
  assert.equal(lines[0], '거래일시,구분,금액,적요,거래처,분류,거래번호,결제수단');
  assert.equal(lines.length, 2); assert.match(lines[1], /^2026-12-13 12:00,입금,9900,/); assert.match(lines[1], /구독:에코디 홈페이지 제작/);
  assert.equal((await (await call(env, '/ekodipay/link/api/sub/admin/ledger.csv?month=2027-01', {}, op)).text()).replace(/^﻿/, '').split('\n').length, 1);
  assert.equal((await call(env, '/ekodipay/link/api/sub/admin/ledger.csv?month=12-2026', {}, op)).status, 400);
  assert.equal(sqlite.prepare("SELECT count(*) n FROM ekodipay_link_audit WHERE action='ledger.exported'").get().n, 2);
});

test('Toss reconciliation: matched once, mismatch recorded and alerted, lookup errors retried next cycle', async () => {
  const alerts = [];
  const { env, sqlite } = setup({ OPERATOR_NOTIFY: { notify: async n => { alerts.push(n); return { ok: true }; } } });
  await addPlan(env, { id: 'homepage-basic', site: 'homepage', name: '기본', amount: 9900 });
  const s = await (await call(env, '/ekodipay/link/api/sub/start', { method: 'POST', body: { planId: 'homepage-basic', consent: true, consentVersion: TERMS_VERSION } })).json();
  await call(env, `${SUB_PAGE}/card-success?sid=${s.id}&customerKey=${s.customerKey}&authKey=a`, {}, null, { toss: tossMock([]) });
  const order = sqlite.prepare('SELECT order_id FROM ekodipay_billing_attempts').get().order_id;
  const fail = async () => { throw new Error('network'); };
  let r = await runBillingCycle(env, T0 + 3600e3, { toss: fail });
  assert.equal(r.reconcile.errors, 1); assert.equal(sqlite.prepare('SELECT count(*) n FROM ekodipay_billing_reconcile').get().n, 0);
  const wrong = async (e, p, path) => { assert.equal(path, `/v1/payments/orders/${order}`); return { status: 'CANCELED', orderId: order, totalAmount: 9900 }; };
  r = await runBillingCycle(env, T0 + 7200e3, { toss: wrong });
  assert.equal(r.reconcile.mismatch, 1); assert.match(alerts.at(-1).lines.join(' '), /토스 거래내역과 다른 결제 1건/);
  r = await runBillingCycle(env, T0 + 9000e3, { toss: wrong });
  assert.equal(r.reconcile.checked, 0, 'each order is reconciled once');
  const a = await (await call(env, '/ekodipay/link/api/sub/admin', {}, op)).json();
  assert.equal(a.reconcile.mismatch, 1);
});
