// EKODIPAY-CATALOG-001 — 전 사이트 상품 분류 현황: 운영자 전용, 실제 건수만, 읽지 못하면 null('연동 전'), 상점 판정 반영.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleSubscriptions } from '../ekodipay-subscriptions.js';
import { SITE_REGISTRY } from '../ekodipay-catalog.js';

const SQL = ['202612091800_ekodipay_links.sql', '202612120900_ekodipay_link_settings.sql', '202612131500_ekodipay_subscriptions.sql']
  .map(f => readFileSync(new URL(`../migrations/${f}`, import.meta.url), 'utf8')).join('\n');
function setup(extra = {}) {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec(SQL);
  const prepare = sql => { const st = { a: [], bind(...a) { st.a = a; return st; }, async first() { return sqlite.prepare(sql).get(...st.a) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...st.a) }; }, async run() { const r = sqlite.prepare(sql).run(...st.a); return { meta: { changes: Number(r.changes) } }; } }; return st; };
  return { sqlite, env: { DB: { prepare }, PAYMENTS_ENABLED: 'true', TOSS_CLIENT_KEY: 'live_gck_p', TOSS_SECRET_KEY: 'live_gsk_p', EKODIPAY_LINK_OPERATORS: 'joseph@ekodi.kr', ...extra } };
}
const who = email => async () => new Response(JSON.stringify({ id: 'u', email, email_confirmed_at: '2026-01-01' }));
const get = (env, email = 'joseph@ekodi.kr') => handleSubscriptions(new Request('https://ekodi.kr/ekodipay/link/api/sub/admin/catalog', { headers: { authorization: `Bearer ${'t'.repeat(40)}` } }), env, { fetcher: who(email) });

test('catalog: operator only; registry covers the instruction sites; real counts and sale state per category', async () => {
  const { env, sqlite } = setup();
  assert.equal((await get(env, 'member@example.com')).status, 403);
  sqlite.prepare("INSERT INTO ekodipay_plans(id,site,name,amount,interval,trial_days,active,terms_version,created_by,created_at,updated_at) VALUES('ai-pro','ai','프로',19900,'month',0,1,'v','o','n','n')").run();
  sqlite.prepare("INSERT INTO ekodipay_links(id,site,profile,goods,title,amount,max_uses,expires_at,created_by,created_at,updated_at) VALUES('L1','qtin','ekodi','physical','x',1000,1,'2027-01-01','o','n','n')").run();
  const d = await (await get(env)).json();
  assert.equal(d.merchants.physical.state, 'live'); assert.equal(d.merchants.digital.state, 'closed'); assert.equal(d.merchants.billing.state, 'closed');
  const ai = d.sites.find(s => s.id === 'ai');
  assert.equal(ai.rows[0].count, 2, 'admin plan + pricebook ai-plus'); assert.equal(ai.rows[0].categoryName, '구독'); assert.equal(ai.pendingReview, true);
  const office = d.sites.find(s => s.id === 'office');
  assert.equal(office.rows[0].count, 0, 'office plan is 준비 중 (inactive) → 0 on sale');
  const mall = d.sites.find(s => s.id === 'mall');
  assert.equal(mall.rows[0].count, null, 'not read on the server → shown as 연동 전 unless the page reads the public list');
  assert.equal(mall.rows[0].saleState, 'live');
  const paylink = d.sites.find(s => s.id === 'paylink');
  assert.deepEqual(paylink.rows.map(r => [r.categoryName, r.count]), [['유형', 1], ['무형', 0]]);
  for (const name of ['에코디몰 실물상품', '에코디인쇄', '에코디서점 전자책', '에코디AI', '에코디오피스', '교회 홈페이지 서비스']) assert.ok(SITE_REGISTRY.some(s => s.name === name), name);
});

test('catalog: data errors become null (연동 전), never invented zeros', async () => {
  const { env } = setup();
  const broken = { ...env, DB: { prepare: sql => ({ bind() { return this; }, async all() { throw new Error('no table'); }, async first() { return null; } }) } };
  const d = await (await get(broken)).json();
  assert.deepEqual(d.dataErrors.sort(), ['links', 'plans']);
  assert.equal(d.sites.find(s => s.id === 'ai').rows[0].count, null);
});

test('public price list shows every site with VAT-inclusive prices and 준비 중 for unbuilt services', async () => {
  const { env } = setup();
  const r = await handleSubscriptions(new Request('https://ekodi.kr/ekodipay/link/subscribe/prices'), env, {});
  assert.equal(r.status, 200); const t = await r.text();
  assert.match(t, /부가세 포함/); assert.match(t, /에코디AI 플러스/); assert.match(t, /9,900원 \/ 월/); assert.match(t, /준비 중/);
  assert.match(t, /홈페이지 템플릿 세팅/); assert.match(t, /99,000원 \/ 1회/);
  for (const site of ['에코디 홈페이지 제작', '교회 홈페이지 서비스', '에코디AI', '에코디오피스', '에코디마케팅AI', '에코디교육', '에코디비즈', '맞춤형 디자인·기능 스튜디오', '에코디몰', '에코디인쇄', '에코디서점']) assert.ok(t.includes(site), site);
});
