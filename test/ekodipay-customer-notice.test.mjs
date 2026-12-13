// EKODIPAY-CUSTOMER-NOTICE-001 — 구독 고객 안내 메일: 정해진 종류·항목만, 서버가 문장 생성, 단일 수신자, 연결 Gmail로만.
import './support-cloudflare-workers-stub.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { normalizeCustomerNotice, renderCustomerNotice, sendCustomerNotice, CUSTOMER_NOTICE_KINDS, OperatorNotifier } = await import('../operator-notify.js');

const base = { source: 'ekodipay', kind: 'renewal', to: 'Member@Example.com', planName: '에코디AI 프로', amount: 19900, date: '2027-01-13T03:00:00Z', link: 'https://ekodi.kr/ekodipay/link/subscribe' };
const db = row => ({ prepare: () => ({ bind: () => ({ first: async () => row }) }) });

test('only allow-listed kinds and fields; no free text, no foreign links, single valid recipient', () => {
  const n = normalizeCustomerNotice(base);
  assert.equal(n.to, 'member@example.com'); assert.equal(n.date, '2027-01-13');
  assert.equal(normalizeCustomerNotice({ ...base, source: 'mall' }).error, 'SOURCE_NOT_ALLOWED');
  assert.equal(normalizeCustomerNotice({ ...base, kind: 'promo' }).error, 'KIND_NOT_ALLOWED');
  assert.equal(normalizeCustomerNotice({ ...base, to: 'a@b.co,c@d.co' }).error, 'RECIPIENT_INVALID');
  assert.equal(normalizeCustomerNotice({ ...base, planName: '연락 010-1234-5678' }).error, 'PLAN_NAME_INVALID');
  assert.equal(normalizeCustomerNotice({ ...base, amount: 1.5 }).error, 'AMOUNT_INVALID');
  assert.equal(normalizeCustomerNotice({ ...base, link: 'https://evil.example/x' }).link, 'https://ekodi.kr/ekodipay/link/subscribe');
  assert.deepEqual(Object.keys(CUSTOMER_NOTICE_KINDS).sort(), ['canceled', 'paid', 'payment-failed', 'renewal', 'trial-end']);
});

test('renewal and trial-end notices state amount, date and how to cancel', () => {
  const r = renderCustomerNotice(normalizeCustomerNotice(base));
  assert.match(r.body, /2027-01-13에 「에코디AI 프로」 구독료 19,900원이 등록하신 카드로 자동결제될 예정/);
  assert.match(r.body, /해지하면 다음 결제부터 청구되지 않습니다/); assert.match(r.body, /213-13-01959/);
  assert.match(r.subject, /^=\?UTF-8\?B\?/);
  assert.match(renderCustomerNotice(normalizeCustomerNotice({ ...base, kind: 'trial-end' })).body, /무료 체험이 2027-01-13에 끝나고/);
});

test('sends only through the connected sender with send scope, to the one recipient', async () => {
  const sent = [];
  const deps = { googleAccess: async () => ({ accessToken: 'at', scopes: 'gmail.send' }), hasSendScope: () => true, send: async (t, m) => { sent.push(m); return { id: 'm1' }; } };
  assert.equal((await sendCustomerNotice({}, base, deps)).code, 'DB_UNAVAILABLE');
  assert.equal((await sendCustomerNotice({ DB: db(null) }, base, deps)).code, 'SENDER_NOT_CONNECTED');
  assert.equal((await sendCustomerNotice({ DB: db({ id: 1 }) }, base, { ...deps, hasSendScope: () => false })).code, 'SENDER_SEND_SCOPE_REQUIRED');
  assert.equal((await sendCustomerNotice({ DB: db({ id: 1 }), CUSTOMER_NOTICE_ENABLED: 'false' }, base, deps)).code, 'CUSTOMER_NOTICE_DISABLED');
  const ok = await sendCustomerNotice({ DB: db({ id: 1 }) }, base, deps);
  assert.equal(ok.ok, true); assert.equal(sent.length, 1); assert.equal(sent[0].to, 'member@example.com'); assert.equal(sent[0].bcc, '');
  assert.equal(typeof OperatorNotifier.prototype.customerNotice, 'function');
});
