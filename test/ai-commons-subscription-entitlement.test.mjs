// EKODIPAY-ENTITLEMENT-002 — 에코디AI 유료 대화 권한을 에코디페이 구독(ai)으로 확인. 실제 AI 호출 없음.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import worker from '../ai-control-worker.js';
import { activeEntitlements, hasSiteEntitlement } from '../ai-control-subscription-entitlement.js';

const SQL = readFileSync(new URL('../migrations/202612131500_ekodipay_subscriptions.sql', import.meta.url), 'utf8');
function d1() {
  const sqlite = new DatabaseSync(':memory:'); sqlite.exec(SQL);
  const prepare = sql => { const st = { a: [], bind(...a) { st.a = a; return st; }, async first() { try { return sqlite.prepare(sql).get(...st.a) ?? null; } catch { return null; } },
    async all() { return { results: sqlite.prepare(sql).all(...st.a) }; }, async run() { const r = sqlite.prepare(sql).run(...st.a); return { meta: { changes: Number(r.changes) } }; } }; return st; };
  return { sqlite, db: { prepare } };
}
const add = (sqlite, { id, owner, site = 'ai', status = 'active', until }) => sqlite.prepare(`INSERT INTO ekodipay_subscriptions(id,site,plan,interval,amount,order_name,owner_ref,customer_key,status,entitlement_until,created_at,updated_at)
  VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(id, site, 'ai-pro', 'month', 19900, '에코디AI 프로', owner, 'ekc_' + id + 'x'.repeat(30), status, until, 'n', 'n');
const FUTURE = new Date(Date.now() + 10 * 86400e3).toISOString(), PAST = new Date(Date.now() - 86400e3).toISOString();

test('shared entitlement: paid/trial period only, own account, right site, fail closed on errors', async () => {
  const { sqlite, db } = d1();
  add(sqlite, { id: 's1', owner: 'm1', until: FUTURE });
  add(sqlite, { id: 's2', owner: 'm2', until: PAST });
  add(sqlite, { id: 's3', owner: 'm3', status: 'incomplete', until: FUTURE });
  add(sqlite, { id: 's4', owner: 'm4', site: 'office', until: FUTURE });
  assert.equal(await hasSiteEntitlement(db, 'm1', 'ai'), true);
  assert.equal(await hasSiteEntitlement(db, 'm2', 'ai'), false, 'expired');
  assert.equal(await hasSiteEntitlement(db, 'm3', 'ai'), false, 'card not registered');
  assert.equal(await hasSiteEntitlement(db, 'm4', 'ai'), false, 'other site');
  assert.equal(await hasSiteEntitlement(db, '', 'ai'), false);
  assert.equal(await hasSiteEntitlement(db, 'm1', 'bogus'), false);
  assert.equal(await hasSiteEntitlement({ prepare: () => { throw new Error('no table'); } }, 'm1', 'ai'), false);
  assert.equal((await activeEntitlements(db, 'm1', 'ai'))[0].plan, 'ai-pro');
});

test('AI Commons paid chat: an active EKODI Pay ai subscription entitles the member; switch still required', async () => {
  const { sqlite, db } = d1();
  add(sqlite, { id: 's1', owner: 'member-sub', until: FUTURE });
  const oldFetch = globalThis.fetch;
  let who = 'member-sub';
  globalThis.fetch = async () => new Response(JSON.stringify({ id: who, email: 'm@example.test' }), { status: 200, headers: { 'content-type': 'application/json' } });
  // AI 운영 테이블은 이 테스트 범위 밖이라 빈 결과로, 구독 조회만 실제 sqlite 로 보낸다.
  const stub = { bind() { return stub; }, async all() { return { results: [] }; }, async first() { return null; }, async run() { return { meta: { changes: 1 } }; } };
  const mixed = { prepare: sql => sql.includes('ekodipay_subscriptions') ? db.prepare(sql) : stub };
  const env = { DB: mixed, SUPABASE_URL: 'https://auth.example.test', SUPABASE_PUBLISHABLE_KEY: 'k', OPENAI_API_KEY: 'secret-test-key', ANTHROPIC_API_KEY: 'secret-test-key', AI_COMMONS_PAID_CHAT_ENABLED: 'true' };
  const status = async () => (await (await worker.fetch(new Request('https://ekodi.kr/api/commons/chat/status', { headers: { authorization: 'Bearer t' } }), env, null)).json()).providers;
  try {
    assert.equal((await status()).gpt, true);
    who = 'member-free';
    assert.equal((await status()).gpt, false, 'no subscription, not on allowlist');
    who = 'member-sub'; env.AI_COMMONS_PAID_CHAT_ENABLED = 'false';
    assert.equal((await status()).gpt, false, 'platform switch off overrides subscription');
  } finally { globalThis.fetch = oldFetch; }
});
