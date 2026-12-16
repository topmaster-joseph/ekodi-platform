// EKODIPAY-ADMIN-MERCHANTS-001 — PG·상점관리 (계약 진행 기록 ≠ 실제 승인). 합성 키, 토스 호출 없음.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleEkodiPayLink, linkReadiness, LINK_BASE, MISSING_LABELS } from '../ekodipay-link.js';

const migration = ['202612091800_ekodipay_links.sql', '202612120900_ekodipay_link_settings.sql', '202612121100_ekodipay_link_goods.sql']
  .map(f => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).join('\n');
const ORIGIN = 'https://ekodi.kr';
function d1(sqlite) {
  const prepare = sql => { const st = { a: [], bind(...a) { st.a = a; return st; }, async first() { return sqlite.prepare(sql).get(...st.a) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...st.a) }; }, async run() { const r = sqlite.prepare(sql).run(...st.a); return { meta: { changes: Number(r.changes) } }; } }; return st; };
  return { prepare, async batch(l) { for (const s of l) await s.run(); } };
}
function setup(extra = {}) {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec(migration);
  return { sqlite, env: { DB: d1(sqlite), PAYMENTS_ENABLED: 'true', TOSS_CLIENT_KEY: 'live_gck_physclient', TOSS_SECRET_KEY: 'live_gsk_PHYSSECRET', EKODIPAY_LINK_OPERATORS: 'joseph@ekodi.kr', ...extra } };
}
const fetcher = email => async () => new Response(JSON.stringify({ id: 'u1', email, email_confirmed_at: '2026-01-01' }));
const req = (path, { method = 'GET', body, origin = ORIGIN } = {}) => new Request(ORIGIN + path, { method,
  headers: { 'content-type': 'application/json', authorization: `Bearer ${'a'.repeat(40)}`, ...(origin ? { origin } : {}) }, body: body ? JSON.stringify(body) : undefined });
const call = (env, path, opt, email = 'joseph@ekodi.kr') => handleEkodiPayLink(req(path, opt), env, { fetcher: fetcher(email) });

test('merchant overview: three categories, owner-brief defaults, verified state separate, no key values', async () => {
  const { env } = setup({ EKODIPAY_MERCHANTS: JSON.stringify({ digital: { mid: 'q_digi0001', owner: 'EKODIBIZ', product: 'general' } }),
    TOSS_CLIENT_KEY__DIGITAL: 'live_ck_DIGICLIENT', TOSS_SECRET_KEY__DIGITAL: 'live_sk_DIGISECRET' });
  const r = await call(env, `${LINK_BASE}/api/merchants`);
  assert.equal(r.status, 200);
  const text = await r.text(); const d = JSON.parse(text);
  assert.deepEqual(d.merchants.map(m => m.category), ['physical', 'digital', 'billing']);
  assert.deepEqual(d.merchants.map(m => m.declared.label), ['사용 중', '심사 중', '신청 준비 중']);
  assert.deepEqual(d.merchants.map(m => m.state), ['live', 'closed', 'closed']);
  assert.equal(d.merchants[1].verified.approved, false);
  assert.ok(d.merchants[1].missing.some(m => m.code === 'pg-approval-not-verified' && m.label === MISSING_LABELS['pg-approval-not-verified']));
  assert.ok(d.merchants[2].missing.some(m => m.code === 'billing-merchant-not-registered'));
  assert.doesNotMatch(text, /PHYSSECRET|DIGISECRET|DIGICLIENT|physclient/);
});

test('declaring a contract as active never opens payment (record only); mismatch is flagged', async () => {
  const { env, sqlite } = setup({ EKODIPAY_MERCHANTS: JSON.stringify({ digital: { mid: 'q_digi0001', owner: 'EKODIBIZ', product: 'general' } }),
    TOSS_CLIENT_KEY__DIGITAL: 'live_ck_d', TOSS_SECRET_KEY__DIGITAL: 'live_sk_d' });
  const s = await call(env, `${LINK_BASE}/api/merchants/declared`, { method: 'POST', body: { category: 'digital', status: 'active', note: '승인 메일 받음' } });
  assert.equal(s.status, 200); assert.equal((await s.json()).affectsPayment, false);
  assert.equal(linkReadiness(env, { goods: 'digital' }).ready, false);
  const d = await (await call(env, `${LINK_BASE}/api/merchants`)).json();
  const digital = d.merchants.find(m => m.category === 'digital');
  assert.equal(digital.declared.status, 'active'); assert.equal(digital.declared.note, '승인 메일 받음'); assert.equal(digital.declared.source, 'operator');
  assert.equal(digital.mismatch, true); assert.equal(digital.state, 'closed');
  assert.equal(sqlite.prepare("SELECT count(*) n FROM ekodipay_link_audit WHERE action='contract.declared'").get().n, 1);
});

test('merchant APIs require an operator, same origin and valid values', async () => {
  const { env } = setup();
  assert.equal((await call(env, `${LINK_BASE}/api/merchants`, {}, 'stranger@example.com')).status, 403);
  assert.equal((await call(env, `${LINK_BASE}/api/merchants/declared`, { method: 'POST', body: { category: 'digital', status: 'active' }, origin: 'https://evil.example' })).status, 403);
  assert.equal((await call(env, `${LINK_BASE}/api/merchants/declared`, { method: 'POST', body: { category: 'shop', status: 'active' } })).status, 400);
  assert.equal((await call(env, `${LINK_BASE}/api/merchants/declared`, { method: 'POST', body: { category: 'billing', status: 'approved' } })).status, 400);
});

test('admin page carries the PG·상점관리 panel and official Toss links', async () => {
  const { env } = setup();
  const html = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(html, /PG·상점관리 \(유형·무형·구독 상점\)/);
  assert.match(html, /id="merchants"/);
  assert.match(html, /onboarding\.tosspayments\.com\/registration\/business-registration-number/);
  assert.match(html, /loadMerchants/);
});

test('admin page opens with top tabs and each panel belongs to one tab (EKODIPAY-ADMIN-TABS-001)', async () => {
  const { env } = setup();
  const html = await (await handleEkodiPayLink(new Request(`${ORIGIN}${LINK_BASE}/admin`), env)).text();
  assert.match(html, /<nav class="tabs" id="adminTabs"/);
  for (const t of ['link', 'catalog', 'subs', 'pg', 'review']) { assert.match(html, new RegExp(`data-go="${t}"`)); assert.match(html, new RegExp(`data-tab="${t}"`)); }
  assert.match(html, /id="catalogPanel" data-tab="catalog"/);
});
