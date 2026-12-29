// EKODIPAY-LINK-001 — 결제링크: 관리자 생성 · 비로그인 결제 · 서버 금액 · 1회용 이중결제 방지 · 토스 승인 검증
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  parseWon, createLink, listLinks, closeLink, cancelLinkPayment, saveSettlement, reconcileLinkPayments, monthlySummary, monthKst, startCheckout, confirmLinkPayment, handleEkodiPayLink, linkState, sellerProfile, linkReadiness, LINK_BASE,
  savePayer, cleanPayer, maskPayerName, renderPayPage, renderResult,
} from '../ekodipay-link.js';
// operator-notify.js imports cloudflare:workers; its source allow-list and PII guard are checked from the file text.
const notifySrc = readFileSync(new URL('../operator-notify.js', import.meta.url), 'utf8');
const PII = /(01[016789][-\s.]?\d{3,4}[-\s.]?\d{4})|([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/;

const migration = readFileSync(new URL('../migrations/202612091800_ekodipay_links.sql', import.meta.url), 'utf8')
  + readFileSync(new URL('../migrations/202612120900_ekodipay_link_settings.sql', import.meta.url), 'utf8')
  + readFileSync(new URL('../migrations/202612121100_ekodipay_link_goods.sql', import.meta.url), 'utf8')
  + readFileSync(new URL('../migrations/202612291200_ekodipay_link_payers.sql', import.meta.url), 'utf8');
const ORIGIN = 'https://ekodi.kr';

function createD1(sqlite) {
  const prepare = sql => {
    const stmt = { args: [], bind(...a) { stmt.args = a; return stmt; },
      async first() { return sqlite.prepare(sql).get(...stmt.args) ?? null; },
      async all() { return { results: sqlite.prepare(sql).all(...stmt.args) }; },
      async run() { const r = sqlite.prepare(sql).run(...stmt.args); return { meta: { changes: Number(r.changes) } }; } };
    return stmt;
  };
  return { prepare, async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
function setup(extra = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(migration);
  const notices = [];
  const env = {
    DB: createD1(sqlite), PAYMENTS_ENABLED: 'true', TOSS_CLIENT_KEY: 'live_gck_publicclientkey', TOSS_SECRET_KEY: 'live_gsk_SECRETVALUE123',
    OPERATOR_EMAILS: 'topmaster.joseph@gmail.com', EKODIPAY_LINK_OPERATORS: 'joseph@ekodi.kr', TOSS_WIDGET_VARIANT: 'qtin',
    OPERATOR_NOTIFY: { async notify(n) { notices.push(n); return { ok: true }; } }, ...extra,
  };
  return { sqlite, env, notices };
}
const user = (email, confirmed = true) => async () => new Response(JSON.stringify({ id: 'u-1', email, email_confirmed_at: confirmed ? '2026-01-01' : null }), { status: 200 });
const req = (path, { method = 'GET', body, token = 'a'.repeat(40), origin = ORIGIN } = {}) => new Request(ORIGIN + path, {
  method, headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, ...(origin ? { origin } : {}) }, body: body ? JSON.stringify(body) : undefined,
});
async function makeLink(env, body = {}) {
  const r = await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: '성탄 현수막 인쇄', amount: 330000, site: 'print', maxUses: 1, days: 30, ...body } }), { fetcher: user('joseph@ekodi.kr') });
  assert.equal(r.status, 201, await r.clone().text());
  return (await r.json()).link;
}
async function checkout(env, link) {
  const r = await startCheckout(env, req(`${LINK_BASE}/api/checkout`, { method: 'POST', body: { link }, token: '' }));
  return { status: r.status, data: await r.json() };
}
const tossOk = (calls = []) => async (env, profile, path, opt) => {
  calls.push({ profile, path, opt });
  return { orderId: opt.body.orderId, totalAmount: opt.body.amount, status: 'DONE', method: '간편결제', approvedAt: '2026-12-09T10:00:00+09:00', receipt: { url: 'https://dashboard.tosspayments.com/receipt/x' } };
};

test('seller is EKODIBIZ only: the shared MID q_ekodib62hb, live keys required', () => {
  const { env } = setup();
  assert.equal(sellerProfile(env).mid, 'q_ekodib62hb');
  assert.equal(linkReadiness(env).ready, true);
  assert.equal(linkReadiness({ ...env, TOSS_CLIENT_KEY: 'test_gck_x', TOSS_SECRET_KEY: 'test_gsk_y' }).ready, false, 'test keys never open public payment');
  assert.equal(linkReadiness({ ...env, EKODIPAY_PROFILE: 'church', EKODIPAY_MERCHANTS: '{"church":{"mid":"q_church1","owner":"에코디교회"}}' }).ready, false, 'another organisation is not sold through EKODIBIZ');
  assert.equal(linkReadiness({ ...env, DATA_MODE: 'isolated-staging' }).ready, false);
});

test('only operators create links; amount, site and limits are validated; origin is enforced', async () => {
  const { env } = setup();
  const body = { title: 'x', amount: 10000, site: 'ekodibiz' };
  assert.equal((await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body }), { fetcher: user('someone@gmail.com') })).status, 403);
  assert.equal((await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body }), { fetcher: user('joseph@ekodi.kr', false) })).status, 401);
  assert.equal((await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body, origin: 'https://evil.example' }), { fetcher: user('joseph@ekodi.kr') })).status, 403);
  for (const bad of [{ amount: 50 }, { amount: 20_000_000 }, { amount: 1000.5 }, { site: 'church' }, { title: '' }, { maxUses: 5 }, { days: 0 }]) {
    const r = await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { ...body, ...bad } }), { fetcher: user('topmaster.joseph@gmail.com') });
    assert.equal(r.status, 400, JSON.stringify(bad));
  }
  const link = await makeLink(env);
  assert.match(link.url, /^https:\/\/ekodi\.kr\/ekodipay\/link\/[A-Za-z0-9]{22}$/);
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('topmaster.joseph@gmail.com') })).json();
  assert.equal(list.links.length, 1); assert.equal(list.links[0].status, 'active'); assert.equal(list.payReady, true);
  assert.equal((await listLinks(env, req(`${LINK_BASE}/api/links`, { token: '' }))).status, 401);
});

test('guest checkout: no login, amount comes from the server, only the public client key leaves', async () => {
  const { env } = setup();
  const link = await makeLink(env);
  const { status, data } = await checkout(env, link.id);
  assert.equal(status, 201);
  assert.equal(data.amount, 330000); assert.match(data.orderId, /^PL-\d{8}-/);
  assert.equal(data.customerKey, 'ANONYMOUS'); assert.equal(data.clientKey, 'live_gck_publicclientkey');
  assert.doesNotMatch(JSON.stringify(data), /SECRET|gsk_/);
  assert.equal(data.successUrl, 'https://ekodi.kr/ekodipay/link/success');
  const cross = await startCheckout(env, req(`${LINK_BASE}/api/checkout`, { method: 'POST', body: { link: link.id }, origin: 'https://evil.example' }));
  assert.equal(cross.status, 403);
  assert.equal((await checkout(env, 'nonexistentlinkid0000')).status, 404);
  assert.equal((await checkout({ ...env, TOSS_CLIENT_KEY: 'test_gck_x', TOSS_SECRET_KEY: 'test_gsk_y' }, link.id)).status, 503);
});

test('paid once: Toss confirm verified, single-use link closes, operator notified without personal data', async () => {
  const { env, notices } = setup();
  const link = await makeLink(env);
  const { data } = await checkout(env, link.id);
  const calls = [];
  const r = await confirmLinkPayment(env, { paymentKey: 'pk_live_123456', orderId: data.orderId, amount: 330000 }, { toss: tossOk(calls) });
  assert.equal(r.ok, true); assert.equal(r.payment.status, 'paid'); assert.equal(r.payment.payment_method, '간편결제');
  assert.equal(calls.length, 1); assert.equal(calls[0].opt.body.amount, 330000); assert.equal(calls[0].profile, 'ekodi');
  assert.equal(linkState(r.link), 'used');
  assert.equal(notices.length, 1); assert.equal(notices[0].source, 'ekodipay');
  assert.ok(![notices[0].subject, ...notices[0].lines].some(v => PII.test(v)), 'notice passes the operator-notify PII guard');
  assert.match(notices[0].link, /^https:\/\/ekodi\.kr\//);
  // 같은 승인 주소 새로고침 → 다시 승인하지 않고 같은 결과
  const again = await confirmLinkPayment(env, { paymentKey: 'pk_live_123456', orderId: data.orderId, amount: 330000 }, { toss: tossOk(calls) });
  assert.equal(again.ok, true); assert.equal(calls.length, 1);
  // 1회용 링크는 더 이상 결제 시작 불가
  assert.equal((await checkout(env, link.id)).status, 410);
});

test('single-use link: a second concurrent payment is refused BEFORE Toss is charged', async () => {
  const { env } = setup();
  const link = await makeLink(env);
  const a = (await checkout(env, link.id)).data, b = (await checkout(env, link.id)).data;
  const calls = [];
  assert.equal((await confirmLinkPayment(env, { paymentKey: 'pk_live_aaaaaa', orderId: a.orderId, amount: 330000 }, { toss: tossOk(calls) })).ok, true);
  const second = await confirmLinkPayment(env, { paymentKey: 'pk_live_bbbbbb', orderId: b.orderId, amount: 330000 }, { toss: tossOk(calls) });
  assert.equal(second.ok, false); assert.match(second.message, /승인되지 않았습니다/);
  assert.equal(calls.length, 1, 'Toss confirm never called for the second payer');
});

test('tampered amount is rejected without calling Toss; Toss failure releases the slot', async () => {
  const { env, sqlite } = setup();
  const link = await makeLink(env);
  const { data } = await checkout(env, link.id);
  const calls = [];
  const bad = await confirmLinkPayment(env, { paymentKey: 'pk_live_123456', orderId: data.orderId, amount: 100 }, { toss: tossOk(calls) });
  assert.equal(bad.ok, false); assert.equal(calls.length, 0);
  const fail = await confirmLinkPayment(env, { paymentKey: 'pk_live_123456', orderId: data.orderId, amount: 330000 }, { toss: async () => { const e = new Error('카드 한도 초과'); e.code = 'REJECT_CARD_PAYMENT'; throw e; } });
  assert.equal(fail.ok, false); assert.equal(fail.message, '카드 한도 초과');
  assert.equal(sqlite.prepare('SELECT paid_count FROM ekodipay_links WHERE id=?').get(link.id).paid_count, 0, 'slot released');
  const retry = (await checkout(env, link.id)).data;
  assert.equal((await confirmLinkPayment(env, { paymentKey: 'pk_live_999999', orderId: retry.orderId, amount: 330000 }, { toss: tossOk() })).ok, true, 'customer can retry after a declined card');
});

test('Toss answer that does not match the ledger is held for the seller, not marked paid', async () => {
  const { env, sqlite } = setup();
  const link = await makeLink(env);
  const { data } = await checkout(env, link.id);
  const r = await confirmLinkPayment(env, { paymentKey: 'pk_live_123456', orderId: data.orderId, amount: 330000 }, { toss: async () => ({ orderId: data.orderId, totalAmount: 330000, status: 'WAITING_FOR_DEPOSIT' }) });
  assert.equal(r.ok, false);
  assert.notEqual(sqlite.prepare('SELECT status FROM ekodipay_link_payments WHERE id=?').get(data.orderId).status, 'paid');
});

test('multi-use link accepts several customers; closed or expired links refuse new payments', async () => {
  const { env } = setup();
  const multi = await makeLink(env, { maxUses: 0 });
  for (const key of ['pk_live_one111', 'pk_live_two222']) {
    const { data } = await checkout(env, multi.id);
    assert.equal((await confirmLinkPayment(env, { paymentKey: key, orderId: data.orderId, amount: 330000 }, { toss: tossOk() })).ok, true);
  }
  assert.equal((await checkout(env, multi.id)).status, 201);
  const c = await closeLink(env, req(`${LINK_BASE}/api/links/close`, { method: 'POST', body: { id: multi.id } }), { fetcher: user('joseph@ekodi.kr') });
  assert.equal(c.status, 200);
  assert.equal((await checkout(env, multi.id)).status, 410);
  assert.equal(linkState({ status: 'active', max_uses: 1, paid_count: 0, expires_at: '2020-01-01T00:00:00Z' }), 'expired');
});

test('pages: pay page shows seller info and no secret; admin page; unknown link 404; routes', async () => {
  const { env } = setup();
  const link = await makeLink(env);
  const pay = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/${link.id}`), env);
  const html = await pay.text();
  assert.equal(pay.status, 200);
  assert.match(html, /성탄 현수막 인쇄/); assert.match(html, /330,000원/); assert.match(html, /213-13-01959/); assert.match(html, /회원가입 없이/);
  assert.match(html, /js\.tosspayments\.com\/v2\/standard/);
  assert.doesNotMatch(html, /SECRET|gsk_|live_gck_/);
  assert.match(pay.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal((await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/AAAAAAAAAAAAAAAAAAAAAA`), env)).status, 404);
  const admin = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env);
  assert.equal(admin.status, 200); assert.match(await admin.text(), /결제링크 만들기/);
  const health = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/api/health`), env)).json();
  assert.deepEqual(health, { service: 'ekodipay-link', ready: true, mode: 'live', seller: 'EKODIBIZ' });
  const fail = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/fail?orderId=PL-20261209-abcdefgh&message=x`), env);
  assert.equal(fail.status, 409);
});

test('wiring: route, worker dispatch, deploy lane, notify source', () => {
  const toml = readFileSync(new URL('../wrangler.qtin-order.toml', import.meta.url), 'utf8');
  assert.match(toml, /pattern = "ekodi\.kr\/ekodipay\/link\*"/);
  assert.match(toml, /EKODIPAY_LINK_OPERATORS = "joseph@ekodi\.kr,topmaster\.joseph@gmail\.com"/);
  assert.match(readFileSync(new URL('../qtin-order-worker.js', import.meta.url), 'utf8'), /handleEkodiPayLink\(request, env\)/);
  const wf = readFileSync(new URL('../.github/workflows/deploy-qtin-order.yml', import.meta.url), 'utf8');
  assert.match(wf, /migrations\/202612091800_ekodipay_links\.sql/);
  assert.match(wf, /test\/ekodipay-link\.test\.mjs/);
  assert.match(notifySrc, /OPERATOR_NOTIFY_SOURCES = Object\.freeze\(\[[^\]]*'ekodipay'/);
  assert.ok(notifySrc.includes(PII.source), 'test PII pattern mirrors operator-notify');
});

test('admin login returns to the payment-link admin (owner report 2026-12-09: login landed on My EKODI)', async () => {
  const { env } = setup();
  const admin = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env);
  const html = await admin.text();
  const href = /id="loginLink" href="([^"]+)"/.exec(html)[1].replace(/&amp;/g, '&');
  const login = new URL(href, ORIGIN);
  assert.equal(login.pathname, '/auth/');
  assert.equal(login.searchParams.get('site'), 'pay');
  const back = new URL(login.searchParams.get('return_to'));
  assert.equal(back.href, 'https://ekodi.kr/ekodipay/link/admin', 'absolute return target (a relative one falls back to /my)');
  // The login center accepts a site=pay return only inside that site's canonical prefix.
  const clientAuth = readFileSync(new URL('../auth-site/client-auth.js', import.meta.url), 'utf8');
  assert.match(clientAuth, /pay:\{name:'EKODI Pay',returnTo:'https:\/\/ekodi\.kr\/ekodipay\/'/);
  assert.ok(back.pathname.startsWith('/ekodipay/'));
  // The one-use #ekodi_token handoff is verified against Supabase, which CSP must allow.
  assert.match(html, /ekodi_token/); assert.match(html, /\/auth\/v1\/verify/);
  assert.match(admin.headers.get('content-security-policy'), /connect-src 'self' https:\/\/renzehysxirjilvdxacv\.supabase\.co/);
  assert.doesNotMatch(html, /site=my/);
});

async function paidOrder(env, body = {}) {
  const link = await makeLink(env, body);
  const { data } = await checkout(env, link.id);
  const r = await confirmLinkPayment(env, { paymentKey: 'pk_live_paid01', orderId: data.orderId, amount: data.amount }, { toss: tossOk() });
  assert.equal(r.ok, true);
  return { link, orderId: data.orderId };
}
const cancelReq = (body, opt = {}) => req(`${LINK_BASE}/api/payments/cancel`, { method: 'POST', body, ...opt });

test('cancel & refund: operator only, reason required, Toss CANCELED verified, idempotent key, ledger + notice', async () => {
  const { env, sqlite, notices } = setup();
  const { orderId } = await paidOrder(env);
  const calls = [];
  const toss = async (e, profile, path, opt) => { calls.push({ profile, path, opt }); return { orderId, status: 'CANCELED' }; };
  assert.equal((await cancelLinkPayment(env, cancelReq({ orderId, reason: '고객 요청' }), { fetcher: user('someone@gmail.com'), toss })).status, 403);
  assert.equal((await cancelLinkPayment(env, cancelReq({ orderId, reason: '고객 요청' }, { origin: 'https://evil.example' }), { fetcher: user('joseph@ekodi.kr'), toss })).status, 403);
  assert.equal((await cancelLinkPayment(env, cancelReq({ orderId, reason: '' }), { fetcher: user('joseph@ekodi.kr'), toss })).status, 400);
  assert.equal(calls.length, 0);
  const ok = await cancelLinkPayment(env, cancelReq({ orderId, reason: '시험 결제 취소' }), { fetcher: user('joseph@ekodi.kr'), toss });
  assert.equal(ok.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, '/v1/payments/pk_live_paid01/cancel');
  assert.deepEqual(calls[0].opt.body, { cancelReason: '시험 결제 취소' });
  assert.equal(calls[0].opt.idempotencyKey, `paylink-cancel-${orderId}`);
  assert.equal(sqlite.prepare('SELECT status FROM ekodipay_link_payments WHERE id=?').get(orderId).status, 'canceled');
  assert.match(notices.at(-1).subject, /결제 취소/);
  const audit = sqlite.prepare("SELECT actor, detail FROM ekodipay_link_audit WHERE action='payment.canceled'").get();
  assert.equal(audit.actor, 'operator:joseph@ekodi.kr'); assert.equal(audit.detail, '시험 결제 취소');
  // 두 번째 취소는 토스를 다시 부르지 않는다
  assert.equal((await cancelLinkPayment(env, cancelReq({ orderId, reason: '다시' }), { fetcher: user('joseph@ekodi.kr'), toss })).status, 409);
  assert.equal(calls.length, 1);
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json();
  const p = list.links[0].payments[0];
  assert.equal(p.status, 'canceled'); assert.equal(p.refundable, false); assert.ok(p.canceledAt);
});

test('cancel failure or unconfirmed Toss state keeps the ledger as paid', async () => {
  const { env, sqlite } = setup();
  const { orderId } = await paidOrder(env);
  const failing = async () => { const e = new Error('취소 가능 금액 초과'); e.code = 'NOT_CANCELABLE_AMOUNT'; throw e; };
  const r1 = await cancelLinkPayment(env, cancelReq({ orderId, reason: '고객 요청' }), { fetcher: user('joseph@ekodi.kr'), toss: failing });
  assert.equal(r1.status, 502); assert.match((await r1.json()).error, /취소 가능 금액 초과/);
  const r2 = await cancelLinkPayment(env, cancelReq({ orderId, reason: '고객 요청' }), { fetcher: user('joseph@ekodi.kr'), toss: async () => ({ orderId, status: 'PARTIAL_CANCELED' }) });
  assert.equal(r2.status, 502);
  assert.equal(sqlite.prepare('SELECT status FROM ekodipay_link_payments WHERE id=?').get(orderId).status, 'paid');
  // 이미 토스에서 취소된 건은 조회로 확인 후 장부를 맞춘다
  const already = async (e, profile, path) => { if (path.endsWith('/cancel')) { const x = new Error('이미 취소'); x.code = 'ALREADY_CANCELED_PAYMENT'; throw x; } return { orderId, status: 'CANCELED' }; };
  assert.equal((await cancelLinkPayment(env, cancelReq({ orderId, reason: '고객 요청' }), { fetcher: user('joseph@ekodi.kr'), toss: already })).status, 200);
  assert.equal(sqlite.prepare('SELECT status FROM ekodipay_link_payments WHERE id=?').get(orderId).status, 'canceled');
});

test('virtual-account payments are not refundable here (refund account needed)', async () => {
  const { env, sqlite } = setup();
  const { orderId } = await paidOrder(env);
  sqlite.prepare("UPDATE ekodipay_link_payments SET payment_method='가상계좌' WHERE id=?").run(orderId);
  const r = await cancelLinkPayment(env, cancelReq({ orderId, reason: '고객 요청' }), { fetcher: user('joseph@ekodi.kr'), toss: async () => { throw new Error('must not call'); } });
  assert.equal(r.status, 409);
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /취소·환불/);
});

test('monthly summary (KST month, per site, net = paid − canceled) and admin CSV export', async () => {
  assert.equal(monthKst('2026-11-30T16:30:00Z'), '2026-12', 'UTC late evening is next month in KST');
  assert.equal(monthKst('2026-12-09T22:27:00+09:00'), '2026-12');
  const sum = monthlySummary([
    { amount: 1000, status: 'canceled', approved_at: '2026-12-09T22:27:00+09:00', link_site: 'ekodibiz' },
    { amount: 330000, status: 'paid', approved_at: '2026-12-10T10:00:00+09:00', link_site: 'mall' },
    { amount: 5000, status: 'paid', approved_at: '2026-11-03T10:00:00+09:00', link_site: 'print' },
  ]);
  assert.deepEqual(sum.map(m => m.month), ['2026-12', '2026-11']);
  assert.equal(sum[0].gross, 331000); assert.equal(sum[0].canceled, 1000); assert.equal(sum[0].net, 330000);
  assert.equal(sum[0].sites[0].siteName, '에코디몰'); assert.equal(sum[0].sites[1].net, 0);
  const { env } = setup();
  const { orderId } = await paidOrder(env);
  await cancelLinkPayment(env, cancelReq({ orderId, reason: '시험' }), { fetcher: user('joseph@ekodi.kr'), toss: async () => ({ orderId, status: 'CANCELED' }) });
  await paidOrder(env, { site: 'mall', amount: 5000 });
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json();
  assert.equal(list.months.length, 1);
  assert.equal(list.months[0].net, 5000); assert.equal(list.months[0].canceled, 330000);
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /월별 정리/); assert.match(admin, /매출 CSV 내려받기/); assert.match(admin, /거래일시/);
  assert.match(admin, /이중 집계/);
});

test('goods guard: intangible sites never use the physical-only MID q_ekodib62hb (2026-11-09 / 12-08 decisions)', async () => {
  const { env, sqlite } = setup();
  for (const site of ['homepage', 'edu']) {
    const r = await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: '홈페이지 계약금', amount: 99000, site } }), { fetcher: user('joseph@ekodi.kr') });
    assert.equal(r.status, 409, site); assert.match((await r.json()).error, /무형 전용/);
  }
  // A physical-only MID registered as "digital" is still refused.
  const wrong = { ...env, EKODIPAY_MERCHANTS: '{"digital":{"mid":"q_ekodib62hb","owner":"EKODIBIZ","product":"billing"}}' };
  assert.equal((await createLink(wrong, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: 'x', amount: 9900, site: 'homepage' } }), { fetcher: user('joseph@ekodi.kr') })).status, 409);
  // A real digital merchant opens intangible sites on its own profile and keys.
  const digital = { ...env, EKODIPAY_MERCHANTS: '{"digital":{"label":"에코디 디지털","mid":"q_digital01","owner":"EKODIBIZ","product":"general","approved":true}}',
    TOSS_CLIENT_KEY__DIGITAL: 'live_gck_digitalclient', TOSS_SECRET_KEY__DIGITAL: 'live_gsk_digitalsecret' };
  const r = await createLink(digital, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: '홈페이지 S1 첫 달', amount: 9900, site: 'homepage' } }), { fetcher: user('joseph@ekodi.kr') });
  assert.equal(r.status, 201);
  const id = (await r.json()).link.id;
  assert.equal(sqlite.prepare('SELECT profile FROM ekodipay_links WHERE id=?').get(id).profile, 'digital');
  const c = await startCheckout(digital, req(`${LINK_BASE}/api/checkout`, { method: 'POST', body: { link: id }, token: '' }));
  assert.equal(c.status, 201); assert.equal((await c.json()).clientKey, 'live_gck_digitalclient');
  // An old intangible link stored on the physical profile cannot be paid.
  sqlite.prepare("UPDATE ekodipay_links SET profile='ekodi' WHERE id=?").run(id);
  assert.equal((await startCheckout(digital, req(`${LINK_BASE}/api/checkout`, { method: 'POST', body: { link: id }, token: '' }))).status, 503);
  const page = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/${id}`), digital)).text();
  assert.doesNotMatch(page, /id="pay"/);
  // Admin reports the guard state; the physical shop is labelled.
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json();
  assert.equal(list.digitalReady, false); assert.equal(list.goods.homepage, 'digital'); assert.equal(list.goods.print, 'physical');
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /실물·무형·구독/); assert.doesNotMatch(admin, /홈페이지 제작 1차 계약금/);
});

test('settlement account: operator saves it in D1, shown only in the admin list, never on the customer page', async () => {
  const { env, sqlite } = setup();
  const save = (value, who = 'joseph@ekodi.kr', origin = ORIGIN) => saveSettlement(env, req(`${LINK_BASE}/api/settings/settlement`, { method: 'POST', body: { value }, origin }), { fetcher: user(who) });
  assert.equal((await save('농협 301-0000-0000-11 에코디비즈', 'someone@gmail.com')).status, 403);
  assert.equal((await save('농협 301-0000-0000-11 에코디비즈', 'joseph@ekodi.kr', 'https://evil.example')).status, 403);
  assert.equal((await save('계좌번호 없음')).status, 400);
  assert.equal((await save('농협 301-0000-0000-11 에코디비즈')).status, 200);
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('topmaster.joseph@gmail.com') })).json();
  assert.equal(list.settlement, '농협 301-0000-0000-11 에코디비즈');
  assert.equal(sqlite.prepare("SELECT count(*) n FROM ekodipay_link_audit WHERE action='settlement.updated'").get().n, 1);
  const link = await makeLink(env);
  const page = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/${link.id}`), env)).text();
  assert.doesNotMatch(page, /301-0000-0000-11/);
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.doesNotMatch(admin, /301-0000-0000-11/, 'admin HTML is static; the account arrives only through the authenticated API');
  assert.match(admin, /정산계좌/);
  // compact one-line rows: every form field sits in a label|input grid row
  assert.equal((admin.match(/<div class="f"><label for=/g) || []).length, 7);
  assert.match(admin, /grid-template-columns:6\.2em 1fr/);
  assert.match(admin, /main\{max-width:560px;margin:0 auto;padding:12px 8px 32px\}/);
  // the settings table missing (before migration) must not break the list
  const { env: bare } = setup();
  bare.DB = { ...bare.DB, prepare: sql => /ekodipay_link_settings/.test(sql) ? { bind: () => ({ first: async () => { throw new Error('no such table'); } }) } : env.DB.prepare(sql) };
  assert.equal((await listLinks(bare, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).status, 200);
});

test('reconcile with Toss: read-only GET, external cancels synced, mismatches flagged, ledger otherwise untouched', async () => {
  const { env, sqlite } = setup();
  const a = (await paidOrder(env)).orderId;
  const b = (await paidOrder(env)).orderId;
  const c = (await paidOrder(env)).orderId;
  const keyOf = id => sqlite.prepare('SELECT payment_key FROM ekodipay_link_payments WHERE id=?').get(id).payment_key;
  sqlite.prepare("UPDATE ekodipay_link_payments SET payment_key=? WHERE id=?").run('pk_b_123456', b);
  sqlite.prepare("UPDATE ekodipay_link_payments SET payment_key=? WHERE id=?").run('pk_c_123456', c);
  const calls = [];
  const toss = async (e, profile, path, opt) => {
    calls.push({ path, method: opt?.method });
    if (path.includes(keyOf(a))) return { orderId: a, status: 'DONE', totalAmount: 330000 };
    if (path.includes('pk_b_123456')) return { orderId: b, status: 'CANCELED', totalAmount: 330000 };
    return { orderId: c, status: 'PARTIAL_CANCELED', totalAmount: 330000 };
  };
  const call = (who = 'joseph@ekodi.kr', origin = ORIGIN) => reconcileLinkPayments(env, req(`${LINK_BASE}/api/payments/reconcile`, { method: 'POST', body: {}, origin }), { fetcher: user(who), toss });
  assert.equal((await call('someone@gmail.com')).status, 403);
  assert.equal((await call('joseph@ekodi.kr', 'https://evil.example')).status, 403);
  assert.equal(calls.length, 0);
  const out = await (await call()).json();
  assert.equal(out.checked, 3); assert.equal(out.matched, 1);
  assert.deepEqual(out.canceled, [b]);
  assert.equal(out.attention.length, 1); assert.match(out.attention[0].reason, /부분 취소/);
  assert.ok(calls.every(x => !x.method || x.method === 'GET'), 'Toss is only read');
  const st = id => sqlite.prepare('SELECT status FROM ekodipay_link_payments WHERE id=?').get(id).status;
  assert.equal(st(a), 'paid'); assert.equal(st(b), 'canceled'); assert.equal(st(c), 'paid');
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /토스와 대조/);
});

test('goods type per site: physical / digital / subscription are chosen per site and routed to the right shop', async () => {
  const { env, sqlite } = setup();
  const create = (body, e = env) => createLink(e, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: '상품', amount: 9900, ...body } }), { fetcher: user('joseph@ekodi.kr') });
  // books sells paper (physical) and e-books (digital); physical works now
  const paper = await create({ site: 'books', goods: 'physical' });
  assert.equal(paper.status, 201);
  assert.equal(sqlite.prepare('SELECT goods, profile FROM ekodipay_links WHERE id=?').get((await paper.json()).link.id).goods, 'physical');
  // e-book needs the digital shop
  assert.equal((await create({ site: 'books', goods: 'digital' })).status, 409);
  // a type the site does not sell
  assert.equal((await create({ site: 'mall', goods: 'digital' })).status, 400);
  assert.equal((await create({ site: 'print', goods: 'subscription' })).status, 400);
  // subscriptions are never a payment link: they go to card-registered auto billing
  const sub = await create({ site: 'homepage', goods: 'subscription' });
  assert.equal(sub.status, 409); assert.equal((await sub.json()).subscriptionUrl, 'https://ekodi.kr/homepage');
  // with a digital shop, a digital gongbang class is sold on that shop
  const digital = { ...env, EKODIPAY_MERCHANTS: '{"digital":{"label":"에코디 디지털","mid":"q_digital01","owner":"EKODIBIZ","product":"general","approved":true}}',
    TOSS_CLIENT_KEY__DIGITAL: 'live_gck_digitalclient', TOSS_SECRET_KEY__DIGITAL: 'live_gsk_digitalsecret' };
  const cls = await create({ site: 'gongbang', goods: 'digital', title: '원데이 클래스' }, digital);
  assert.equal(cls.status, 201);
  const id = (await cls.json()).link.id;
  assert.equal(sqlite.prepare('SELECT profile FROM ekodipay_links WHERE id=?').get(id).profile, 'digital');
  const page = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/${id}`), digital)).text();
  assert.match(page, /무형 서비스\(1회 결제\)/);
  // a link whose stored type does not match its shop cannot be paid
  sqlite.prepare("UPDATE ekodipay_links SET goods='physical' WHERE id=?").run(id);
  assert.equal((await startCheckout(digital, req(`${LINK_BASE}/api/checkout`, { method: 'POST', body: { link: id }, token: '' }))).status, 503);
  // the admin API tells the form which types each site offers and which are ready
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json();
  assert.deepEqual(list.types.homepage, ['digital', 'subscription']);
  assert.deepEqual(list.typeReady, { physical: true, digital: false, subscription: false });
  assert.equal(list.links.find(l => l.goods === 'physical').goodsName, '실물 상품');
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /<label for="goods">상품 유형<\/label>/);
  assert.equal((admin.match(/<div class="f"><label for=/g) || []).length, 7);
});

test('deploy lane applies the ADD COLUMN migration only while the column is missing', () => {
  const wf = readFileSync(new URL('../.github/workflows/deploy-qtin-order.yml', import.meta.url), 'utf8');
  assert.match(wf, /pragma_table_info\('ekodipay_links'\) WHERE name='goods'/);
  assert.match(wf, /if \[\[ "\$have" == "0" \]\]; then\n\s+npx --yes wrangler@\$\{WRANGLER_VERSION\} d1 execute ekodi-auth --remote --config wrangler\.qtin-order\.toml --command "ALTER TABLE ekodipay_links ADD COLUMN goods TEXT NOT NULL DEFAULT 'physical'"/);
});

test('registered migrations re-run safely on the production DB where goods already exists (Control API lane, 2026-12-12)', async () => {
  const { DatabaseSync } = await import('node:sqlite');
  const create = readFileSync(new URL('../migrations/202612091800_ekodipay_links.sql', import.meta.url), 'utf8');
  const goods = readFileSync(new URL('../migrations/202612121100_ekodipay_link_goods.sql', import.meta.url), 'utf8');
  // 운영: 예전 CREATE(열 없음) + QTIN 경로가 직접 ADD COLUMN → 등록 마이그레이션이 다시 돌아도 실패하지 않아야 한다.
  const prod = new DatabaseSync(':memory:');
  prod.exec(create.replace(/\n\s*goods TEXT[^\n]*/, ''));
  prod.exec("ALTER TABLE ekodipay_links ADD COLUMN goods TEXT NOT NULL DEFAULT 'physical'");
  prod.exec(goods);
  // 새 DB: 두 파일만으로 goods 열을 가진다.
  const fresh = new DatabaseSync(':memory:');
  fresh.exec(create); fresh.exec(goods);
  assert.equal(fresh.prepare("SELECT COUNT(*) n FROM pragma_table_info('ekodipay_links') WHERE name='goods'").get().n, 1);
  assert.doesNotMatch(goods.replace(/--[^\n]*/g, ''), /ALTER\s+TABLE/i);
});

test('simple mobile use: share sheet first, advanced fields folded, home-screen shortcut without an app store', async () => {
  const { env } = setup();
  const admin = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env);
  const html = await admin.text();
  assert.match(html, /navigator\.share/, 'one tap opens KakaoTalk / SMS share sheet');
  assert.match(html, /공유하기/);
  assert.match(html, /<details class="more"><summary>더 보기 \(설명 · 사용 방식 · 유효기간\)<\/summary>/);
  assert.ok(html.indexOf('id="create"') < html.indexOf('id="settleText"'), 'the everyday form comes before settings');
  assert.match(html, /<link rel="manifest" href="\/ekodipay\/link\/manifest\.webmanifest">/);
  assert.match(html, /beforeinstallprompt/);
  const mf = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/manifest.webmanifest`), env);
  assert.equal(mf.status, 200); assert.match(mf.headers.get('content-type'), /manifest\+json/);
  const m = await mf.json();
  assert.equal(m.start_url, '/ekodipay/link/admin'); assert.equal(m.display, 'standalone'); assert.equal(m.scope, '/ekodipay/link/');
  const icon = await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/icon.svg`), env);
  assert.equal(icon.status, 200); assert.match(await icon.text(), /^<svg /);
  // the customer page stays install-free: no login, no app, only the Toss payment window
  const link = await makeLink(env);
  const pay = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/${link.id}`), env)).text();
  assert.doesNotMatch(pay, /loginLink|manifest/);
  assert.match(pay, /회원가입 없이/);
});

test('easy mobile use (EKODIPAY-LINK-010): "33만" amounts, big QR for the counter, in-app browser escape on the pay page', async () => {
  assert.equal(parseWon('330000'), 330000);
  assert.equal(parseWon('330,000원'), 330000);
  assert.equal(parseWon('33만'), 330000);
  assert.equal(parseWon('33만 5천'), 335000);
  assert.equal(parseWon('3천'), 3000);
  assert.equal(parseWon('1억 2천만'), 120000000);
  assert.ok(Number.isNaN(parseWon('삼십만')));
  assert.ok(Number.isNaN(parseWon('')));
  const { env } = setup();
  const r = await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: '현수막', amount: '33만', site: 'print' } }), { fetcher: user('joseph@ekodi.kr') });
  assert.equal(r.status, 201); assert.equal((await r.json()).link.amount, 330000);
  assert.equal((await createLink(env, req(`${LINK_BASE}/api/links`, { method: 'POST', body: { title: 'x', amount: '많이', site: 'print' } }), { fetcher: user('joseph@ekodi.kr') })).status, 400);
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /id="amountPreview"/);
  assert.doesNotMatch(admin, /__PARSE_WON__/, 'parser source is inlined into the admin script');
  assert.match(admin, /const parseWon = function parseWon\(input\)/);
  assert.match(admin, /QR 크게/); assert.match(admin, /function bigQr\(l\)/);
  const link = (await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json()).links[0];
  const page = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/${link.id}`), env)).text();
  assert.match(page, /id="inapp" hidden/);
  assert.match(page, /kakaotalk:\/\/web\/openExternal\?url=/);
  assert.match(page, /다른 브라우저로 열기/);
});

test('operator conveniences (EKODIPAY-LINK-011): unfinished checkout attempts per link, reuse, search & filter', async () => {
  const { env, sqlite } = setup();
  const link = await makeLink(env);
  await checkout(env, link.id); await checkout(env, link.id);
  const { data } = await checkout(env, link.id);
  await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/fail?orderId=${data.orderId}&message=x`), env);
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json();
  const l = list.links.find(x => x.id === link.id);
  assert.equal(l.unfinished.count, 3, 'two pending + one failed attempt');
  assert.ok(l.unfinished.last);
  // once paid, the paid attempt is not counted as unfinished
  const paid = (await checkout(env, link.id)).data;
  await confirmLinkPayment(env, { paymentKey: 'pk_live_ok0001', orderId: paid.orderId, amount: 330000 }, { toss: tossOk() });
  const after = (await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json()).links.find(x => x.id === link.id);
  assert.equal(after.unfinished.count, 3); assert.equal(after.status, 'used');
  const admin = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(admin, /id="linkSearch"/); assert.match(admin, /id="linkFilter"/); assert.match(admin, /결제 미완료 시도 있음/);
  assert.match(admin, /다시 만들기/); assert.match(admin, /function reuse\(l\)/); assert.match(admin, /끝내지 못한 시도/);
  assert.doesNotMatch(admin, /f\.title\.value/, 'form.title is the attribute, not the input');
});

test('payer info (EKODIPAY-LINK-012): opt-in per link, required before confirm, shown only to the operator, masked in notices', async () => {
  const { env, notices } = setup();
  const plain = await makeLink(env, { maxUses: 0 });
  assert.equal(plain.askPayer, false);
  const link = await makeLink(env, { maxUses: 0, askPayer: true, title: '송년회 회비', amount: 20000 });
  assert.equal(link.askPayer, true);
  // 결제 화면: 정보 받는 링크에만 입력칸
  assert.match(await (await renderPayPage(env, link.id)).text(), /id="payerName"[\s\S]*id="payerPhone"/);
  assert.doesNotMatch(await (await renderPayPage(env, plain.id)).text(), /id="payerName"/);
  // 입력값 검사
  assert.equal(cleanPayer({ name: '', phone: '01012345678' }).error, '결제자 이름을 입력해 주세요.');
  assert.ok(cleanPayer({ name: '홍길동', phone: '12-3' }).error);
  assert.equal(cleanPayer({ name: '홍길동', phone: '010 1234 5678' }).phone, '010-1234-5678');
  assert.equal(maskPayerName('홍길동'), '홍*동'); assert.equal(maskPayerName('김철'), '김*');
  const { data } = await checkout(env, link.id);
  // 정보 없이 승인 → 거절(청구 없음), 토스 호출 없음
  const calls = [];
  const miss = await confirmLinkPayment(env, { paymentKey: 'pk_live_payer01', orderId: data.orderId, amount: 20000 }, { toss: tossOk(calls) });
  assert.equal(miss.ok, false); assert.equal(calls.length, 0);
  const save = b => savePayer(env, req(`${LINK_BASE}/api/payer`, { method: 'POST', body: b, token: '' }));
  assert.equal((await savePayer(env, req(`${LINK_BASE}/api/payer`, { method: 'POST', body: { orderId: data.orderId, name: 'x', phone: '01012345678' }, origin: 'https://evil.example' }))).status, 403);
  assert.equal((await save({ orderId: data.orderId, name: '홍길동', phone: '123' })).status, 400);
  assert.equal((await save({ orderId: (await checkout(env, plain.id)).data.orderId, name: '홍길동', phone: '01012345678' })).status, 400, 'plain links do not take payer info');
  assert.equal((await save({ orderId: data.orderId, name: '홍길동', phone: '010-1234-5678', memo: '청년부' })).status, 200);
  const r = await confirmLinkPayment(env, { paymentKey: 'pk_live_payer01', orderId: data.orderId, amount: 20000 }, { toss: tossOk(calls) });
  assert.equal(r.ok, true); assert.equal(calls.length, 1);
  assert.equal((await save({ orderId: data.orderId, name: '바꿈', phone: '01099998888' })).status, 409, 'cannot change after payment');
  const n = notices.at(-1);
  assert.ok(n.lines.some(l => l.includes('홍*동')));
  assert.ok(![n.subject, ...n.lines].some(v => PII.test(v) || v.includes('홍길동')), 'no phone or full name in the notice');
  const list = await (await listLinks(env, req(`${LINK_BASE}/api/links`), { fetcher: user('joseph@ekodi.kr') })).json();
  const row = list.links.find(l => l.id === link.id);
  assert.equal(row.askPayer, true);
  assert.deepEqual(row.payments[0].payer, { name: '홍길동', phone: '010-1234-5678', memo: '청년부' });
  assert.equal(list.links.find(l => l.id === plain.id).askPayer, false);
  assert.equal((await handleEkodiPayLink(req(`${LINK_BASE}/api/payer`, { method: 'POST', body: { orderId: 'bad' }, token: '' }), env)).status, 400);
});

test('paid result page recommends 청계패스 (stage 1 cross link) only on success', () => {
  const okPage = renderResult({ ok: true, payment: { order_name: 'x', amount: 1000, payment_method: '카드', id: 'PL-20261229-abcdefgh' } });
  return okPage.text().then(async t => {
    assert.match(t, /href="https:\/\/ekodi\.kr\/cgma\/my\/pass"/);
    assert.doesNotMatch(await renderResult({ ok: false, message: 'no' }).text(), /cgma\/my\/pass/);
  });
});
