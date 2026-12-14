import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handlePolicyLawFacts, reduceLawFacts, LAW_FACTS_PATH } from '../policy-law-facts.js';
import { collectLawFacts, pickLaw, signPushBody } from '../tools/toss-readonly-relay/relay.mjs';

const SECRET = 'a'.repeat(64);
function fakeDb() {
  const rows = []; const nonces = new Set();
  return { rows, prepare(sql) { let args = []; return { bind(...a) { args = a; return this; },
    async run() { if (/INSERT OR IGNORE INTO investment_toss_push_nonces/.test(sql)) { if (nonces.has(args[0])) return { meta: { changes: 0 } }; nonces.add(args[0]); return { meta: { changes: 1 } }; }
      if (/INSERT INTO policy_law_facts/.test(sql)) rows.push({ id: rows.length + 1, received_at: args[0], collected_at: args[1], status: args[2], message: args[3], laws: args[4], facts_json: args[5] });
      return { meta: { changes: 1 } }; },
    async first() { const list = /status='ok' AND laws>0/.test(sql) ? rows.filter(r => r.status === 'ok' && r.laws > 0) : rows; return list.at(-1) || null; } }; } };
}
const env = db => ({ DB: db, TOSS_RELAY_SHARED_SECRET: SECRET, INVEST_TOSS_READONLY_ENABLED: 'true' });
function signed(body, { now, secret = SECRET, path = LAW_FACTS_PATH } = {}) {
  const text = JSON.stringify(body); const ts = String(now); const nonce = crypto.randomBytes(16).toString('hex');
  return new Request('https://ekodi.kr' + LAW_FACTS_PATH, { method: 'POST', headers: { 'content-type': 'application/json', 'x-ekodi-timestamp': ts, 'x-ekodi-nonce': nonce, 'x-ekodi-signature': signPushBody(secret, ts, nonce, text, path) }, body: text });
}
const PUSH = { schema: 'ekodi.policy.law-facts-push.v1', collectedAt: '2026-12-15T01:00:00.000Z', status: 'ok', looked: 2, laws: [{ name: '농지법 시행령', kind: '대통령령', ministry: '농림축산식품부', promulgatedDate: '2025-12-30', effectiveDate: '2026-06-01' }, { name: '<b>x', effectiveDate: '2026-13' }] };

test('relay-signed law facts are stored and served publicly without IP or OC', async () => {
  const db = fakeDb(); const now = Date.parse('2026-12-15T01:00:05Z');
  const r = await handlePolicyLawFacts(signed(PUSH, { now }), env(db), { now });
  assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true, status: 'ok', laws: 2 });
  const g = await handlePolicyLawFacts(new Request('https://ekodi.kr' + LAW_FACTS_PATH), env(db));
  const j = await g.json();
  assert.equal(j.latest.laws[0].effectiveDate, '2026-06-01');
  assert.equal(j.latest.laws[1].name, 'bx'); assert.equal(j.latest.laws[1].effectiveDate, null);
  assert.doesNotMatch(JSON.stringify(j), /OC|ip/i);
});

test('unsigned, wrongly signed, replayed or stale pushes are refused', async () => {
  const db = fakeDb(); const now = Date.parse('2026-12-15T01:00:05Z');
  assert.equal((await handlePolicyLawFacts(signed(PUSH, { now, secret: 'b'.repeat(64) }), env(db), { now })).status, 401);
  assert.equal((await handlePolicyLawFacts(signed(PUSH, { now: now - 10 * 60e3 }), env(db), { now })).status, 401);
  assert.equal((await handlePolicyLawFacts(signed(PUSH, { now, path: '/api/control/invest/toss-snapshot' }), env(db), { now })).status, 401);
  const req = signed(PUSH, { now }); const again = req.clone();
  assert.equal((await handlePolicyLawFacts(req, env(db), { now })).status, 200);
  assert.equal((await handlePolicyLawFacts(again, env(db), { now })).status, 401);
  assert.equal((await handlePolicyLawFacts(signed(PUSH, { now }), { ...env(db), INVEST_TOSS_READONLY_ENABLED: 'false' }, { now })).status, 503);
  assert.equal(db.rows.length, 1);
});

test('a rejected attempt is recorded but never replaces the last good facts', async () => {
  const db = fakeDb(); let now = Date.parse('2026-12-15T01:00:05Z');
  await handlePolicyLawFacts(signed(PUSH, { now }), env(db), { now });
  now += 60e3;
  await handlePolicyLawFacts(signed({ ...PUSH, status: 'rejected', message: '사용자 정보 검증에 실패하였습니다.', laws: [] }, { now }), env(db), { now });
  const j = await (await handlePolicyLawFacts(new Request('https://ekodi.kr' + LAW_FACTS_PATH), env(db))).json();
  assert.equal(j.latest.laws.length, 2); assert.equal(j.lastAttempt.status, 'rejected');
  assert.equal(reduceLawFacts({ ...PUSH, laws: new Array(81).fill({ name: 'a' }) }).ok, false);
});

test('PC relay: looks up names from ekodi, sends no OC to ekodi, reports rejection', async () => {
  const calls = [];
  const fetchImpl = async url => { const u = new URL(String(url)); calls.push(u);
    if (u.pathname === '/policy/api/contents') return new Response(JSON.stringify({ items: [{ lawName: '농지법 시행령' }, { lawName: '농지법 시행령' }, { lawName: null }] }));
    if (u.hostname === 'www.law.go.kr') return new Response(JSON.stringify({ LawSearch: { law: [{ '법령명한글': '농지법 시행령', '시행일자': '20260601', '공포일자': '20251230', '법령구분명': '대통령령', '소관부처명': '농림축산식품부' }] } }));
    throw new Error('unexpected ' + u); };
  const ok = await collectLawFacts(fetchImpl, Date.parse('2026-12-15T01:00:00Z'), 'myoc');
  assert.equal(ok.status, 'ok'); assert.equal(ok.looked, 1); assert.deepEqual(ok.laws[0], { name: '농지법 시행령', kind: '대통령령', ministry: '농림축산식품부', promulgatedDate: '2025-12-30', effectiveDate: '2026-06-01' });
  assert.equal(calls.filter(u => u.hostname === 'www.law.go.kr')[0].searchParams.get('OC'), 'myoc');
  assert.doesNotMatch(JSON.stringify(ok), /myoc/);
  const rej = await collectLawFacts(async url => new URL(String(url)).pathname === '/policy/api/contents' ? new Response(JSON.stringify({ items: [{ lawName: 'A법' }] })) : new Response(JSON.stringify({ result: '사용자 정보 검증에 실패하였습니다.' })), Date.now(), 'myoc');
  assert.equal(rej.status, 'rejected'); assert.match(rej.message, /검증/);
  assert.equal((await collectLawFacts(fetchImpl, Date.now(), '')).status, 'not_configured');
  assert.equal(pickLaw({ LawSearch: { law: { '법령명한글': '농지법' } } }, '농지법 시행령'), null);
});

test('relay has no write path to law.go.kr and installer keeps OC only on the PC', () => {
  const src = readFileSync(new URL('../tools/toss-readonly-relay/relay.mjs', import.meta.url), 'utf8');
  const lawBlock = src.slice(src.indexOf('POLICY-LAW-RELAY-001'), src.indexOf('async function runPushLoop'));
  assert.doesNotMatch(lawBlock, /method:\s*'(PUT|PATCH|DELETE)'/);
  assert.match(lawBlock, /DRF\/lawSearch\.do/); assert.doesNotMatch(lawBlock, /lawService\.do/);
  const ps = readFileSync(new URL('../tools/toss-readonly-relay/windows/install-toss-relay.ps1', import.meta.url), 'utf8');
  assert.match(ps, /"LAW_GO_KR_OC=\$lawOc"/); assert.doesNotMatch(ps, /topmaster\.joseph/);
});
