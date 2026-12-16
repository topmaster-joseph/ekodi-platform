// EKODIPAY-REVIEW-CENTER-001 — 구독 이용약관(구현 동작과 일치) + 심사 준비센터(운영자 전용, 결제 판정 무영향).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleSubscriptions } from '../ekodipay-subscriptions.js';
import { TERMS_PATH, REVIEW_ITEMS, SELLER } from '../ekodipay-review.js';
import { RETRY_DELAYS_DAYS, RENEWAL_NOTICE_DAYS, billingReadiness } from '../ekodipay-billing.js';

const SQL = ['202612091800_ekodipay_links.sql', '202612120900_ekodipay_link_settings.sql', '202612131500_ekodipay_subscriptions.sql', '202612131900_ekodipay_billing_receipts.sql', '202612132000_ekodipay_billing_reconcile.sql']
  .map(f => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).join('\n');
const ORIGIN = 'https://ekodi.kr';
function setup() {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec(SQL);
  const prepare = sql => { const st = { a: [], bind(...a) { st.a = a; return st; }, async first() { return sqlite.prepare(sql).get(...st.a) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...st.a) }; }, async run() { const r = sqlite.prepare(sql).run(...st.a); return { meta: { changes: Number(r.changes) } }; } }; return st; };
  return { sqlite, env: { DB: { prepare }, EKODIPAY_LINK_OPERATORS: 'joseph@ekodi.kr' } };
}
const who = email => async () => new Response(JSON.stringify({ id: 'u', email, email_confirmed_at: '2026-01-01' }));
const req = (path, { method = 'GET', body } = {}) => new Request(ORIGIN + path, { method, headers: { origin: ORIGIN, 'content-type': 'application/json', authorization: `Bearer ${'t'.repeat(40)}` }, body: body ? JSON.stringify(body) : undefined });

test('public subscription terms match implemented behaviour and seller info', async () => {
  const { env } = setup();
  const r = await handleSubscriptions(new Request(ORIGIN + TERMS_PATH), env);
  assert.equal(r.status, 200); const t = await r.text();
  assert.match(t, new RegExp(`${RENEWAL_NOTICE_DAYS}일 전`)); assert.match(t, /3일이 지나지 않으면 갱신 결제를 하지 않고/);
  assert.match(t, new RegExp(RETRY_DELAYS_DAYS.map(d => `${d}일`).join(', ')));
  assert.match(t, /이미 결제한 기간이 끝날 때까지 이용/); assert.match(t, /무료 체험 중이거나 결제 실패 상태에서 해지하면 바로 끝나며 청구되지 않습니다/);
  assert.match(t, /카드번호·유효기간·비밀번호를 받거나 저장하지 않습니다/);
  for (const v of [SELLER.bizNo, SELLER.mailOrder, SELLER.email]) assert.ok(t.includes(v));
});

test('review center: operator only, records state without affecting payment readiness', async () => {
  const { env } = setup();
  assert.equal((await handleSubscriptions(req('/ekodipay/link/api/sub/review'), env, { fetcher: who('member@example.com') })).status, 403);
  const before = billingReadiness(env).ready;
  const s = await handleSubscriptions(req('/ekodipay/link/api/sub/review', { method: 'POST', body: { id: 'apply', state: 'submitted', note: '12/13 신청서 제출' } }), env, { fetcher: who('joseph@ekodi.kr') });
  assert.equal(s.status, 200); assert.equal((await s.json()).affectsPayment, false);
  assert.equal(billingReadiness(env).ready, before);
  const d = await (await handleSubscriptions(req('/ekodipay/link/api/sub/review'), env, { fetcher: who('joseph@ekodi.kr') })).json();
  const apply = d.items.find(i => i.id === 'apply');
  assert.equal(apply.state, 'submitted'); assert.equal(apply.gate, true); assert.equal(apply.note, '12/13 신청서 제출');
  assert.equal(d.items.length, REVIEW_ITEMS.length); assert.equal(d.history.length, 1);
  assert.match(d.links.onboarding, /^https:\/\/onboarding\.tosspayments\.com\//);
  assert.equal((await handleSubscriptions(req('/ekodipay/link/api/sub/review', { method: 'POST', body: { id: 'nope', state: 'done' } }), env, { fetcher: who('joseph@ekodi.kr') })).status, 400);
});
