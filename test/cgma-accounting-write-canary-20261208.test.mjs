// CGMA-ACCOUNTING-WRITE-CANARY-001 (owner approval 2026-12-08): the logged-in EKODI browser proves that
// 상인회 수입·지출 saving works by adding one 1원 entry to the sandbox year 2000 ledger and deleting it.
// The real ledger and the 원본 구글시트 must stay untouched — enforced by the server, the worker and the lane.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaAccounting, verifierMutationAllowed, VERIFIER_EMAIL, CANARY_YEAR } from '../cgma-accounting-control.js';
import { isAllowedCanaryMutation, CGMA_ACCOUNTING_CANARY_POLICY } from '../scripts/ekodi-background-browser-worker.mjs';

const BASE = '/api/control/storage/google';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers:{ 'content-type':'application/json' } });
function d1() {
  const sqlite = new DatabaseSync(':memory:');
  const statement = (sql, params = []) => ({
    bind: (...next) => statement(sql, next),
    async first() { return sqlite.prepare(sql).get(...params) || null; },
    async all() { return { results:sqlite.prepare(sql).all(...params) }; },
    async run() { const r = sqlite.prepare(sql).run(...params); return { meta:{ changes:Number(r.changes) } }; },
  });
  return { prepare:sql => statement(sql), async batch(list) { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
function harness() {
  const db = d1();
  let email = 'treasurer@cgma.kr';
  const fetched = [];
  const deps = {
    base:BASE, json,
    adminSession:async () => ({ response:json({}, 403) }),
    supabaseJson:async path => path.startsWith('/auth') ? { id:'u', email } : [{ tenant:'cheonggye', tenant_id:'x', authorization_role:'admin' }],
    workspaceSlugs:new Set(['cheonggye', 'cgma']), adminRoles:new Set(['admin', 'manager', 'owner']),
    fetch:async url => { fetched.push(String(url)); return new Response('', { status:404 }); },
  };
  const call = async (method, path, body, year) => {
    const res = await handleCgmaAccounting(new Request(`https://ekodi.kr${BASE}/cheonggye-accounting${path}?year=${year}`, { method, headers:{ authorization:'Bearer a.b.c', 'content-type':'application/json' }, body:body ? JSON.stringify(body) : undefined }), { DB:db }, deps);
    return { status:res.status, body:await res.json() };
  };
  return { call, fetched, as:next => { email = next; } };
}
const entry = date => ({ date, kind:'지출', category:'', description:'[점검] 자동 저장 확인 — 즉시 삭제', amount:'1' });

test('verifier saves and deletes only inside the sandbox year 2000', async () => {
  assert.equal(VERIFIER_EMAIL, 'browser-verifier@ekodi.kr');
  assert.equal(CANARY_YEAR, '2000');
  const h = harness();
  // a real treasurer entry in 2026 that the verifier must never be able to change
  const real = await h.call('POST', '/entries', entry('2026-12-01'), '2026');
  assert.equal(real.status, 201);
  h.as(VERIFIER_EMAIL);
  assert.equal((await h.call('POST', '/entries', entry('2026-12-02'), '2026')).body.code, 'CGMA_ACCOUNTING_VERIFIER_SANDBOX');
  assert.equal((await h.call('DELETE', `/entries/${real.body.id}`, { version:1 }, '2000')).body.code, 'CGMA_ACCOUNTING_VERIFIER_SANDBOX');
  assert.equal((await h.call('PUT', `/entries/${real.body.id}`, { ...entry('2026-12-01'), version:1 }, '2026')).body.code, 'CGMA_ACCOUNTING_VERIFIER_SANDBOX');
  assert.equal((await h.call('POST', '/budget', { direction:'out', name:'x', budget:1 }, '2000')).body.code, 'CGMA_ACCOUNTING_VERIFIER_SANDBOX');
  // the sandbox round trip works
  const made = await h.call('POST', '/entries', entry('2000-12-31'), '2000');
  assert.equal(made.status, 201);
  const view = await h.call('GET', '/', null, '2000');
  assert.equal(view.body.entries.filter(e => e.description.startsWith('[점검]')).length, 1);
  assert.equal((await h.call('DELETE', `/entries/${made.body.id}`, { version:1 }, '2000')).status, 200);
  assert.equal((await h.call('GET', '/', null, '2000')).body.entries.length, 0);
  // the real 2026 entry is untouched
  h.as('treasurer@cgma.kr');
  assert.equal((await h.call('GET', '/', null, '2026')).body.entries.filter(e => e.id === real.body.id).length, 1);
  // no Google Sheet was contacted (no source link configured, and 2000 has no sheet tab anyway)
  assert.equal(h.fetched.length, 0);
});

test('other accounts are not affected by the verifier rule', () => {
  assert.equal(verifierMutationAllowed({ email:'treasurer@cgma.kr', method:'POST', sub:'/entries', year:'2026' }), true);
  assert.equal(verifierMutationAllowed({ email:'BROWSER-VERIFIER@ekodi.kr', method:'POST', sub:'/entries', year:'2026' }), false);
});

test('worker lets only the canary policy POST/DELETE year-2000 entries', () => {
  const A = 'https://ekodi.kr/storage/api/control/storage/google/cheonggye-accounting';
  const id = '0b8f2c3e-1111-4a2b-9c3d-1234567890ab';
  const P = CGMA_ACCOUNTING_CANARY_POLICY;
  assert.equal(isAllowedCanaryMutation(P, 'POST', `${A}/entries?year=2000`), true);
  assert.equal(isAllowedCanaryMutation(P, 'DELETE', `${A}/entries/${id}?year=2000`), true);
  assert.equal(isAllowedCanaryMutation(P, 'POST', `${A}/entries?year=2026`), false);
  assert.equal(isAllowedCanaryMutation(P, 'PUT', `${A}/entries/${id}?year=2000`), false);
  assert.equal(isAllowedCanaryMutation(P, 'POST', `${A}/budget?year=2000`), false);
  assert.equal(isAllowedCanaryMutation(P, 'POST', `${A}/settings?year=2000`), false);
  assert.equal(isAllowedCanaryMutation(P, 'POST', `https://evil.example/storage/api/control/storage/google/cheonggye-accounting/entries?year=2000`), false);
  assert.equal(isAllowedCanaryMutation('', 'POST', `${A}/entries?year=2000`), false);
});

test('lane is dispatch-only, uses the canary policy and ends by checking the sandbox is empty', () => {
  const wf = readFileSync(new URL('../.github/workflows/ekodi-authenticated-browser-check.yml', import.meta.url), 'utf8');
  assert.match(wf, /'\/cgma\/admin\/accounting\?year=2000'(, '\/gongbang\/[a-z]+\/')*\]/);
  const i = wf.indexOf('/cgma/admin/accounting\\?year=2000)');
  const block = wf.slice(i, wf.indexOf(';;', i));
  assert.match(block, /mutation_policy=cgma-accounting-canary-2000/);
  assert.match(block, /"value":"2000-12-31"/);
  assert.match(block, /"value":"1"/);
  assert.equal((block.match(/button\[data-delete\]"\}/g) || []).length, 2); // 삭제 is confirmed by a second press
  assert.match(block, /td\.empty/);
  assert.match(wf, /mutationPolicy:\$mp/);
  // read-only surfaces keep an empty policy
  assert.match(wf, /mutation_policy=''\n\s+case "\$SURFACE" in/);
});

test('accounting UI opens the year named in ?year=', () => {
  const ui = readFileSync(new URL('../cgma-accounting-ui.js', import.meta.url), 'utf8');
  assert.match(ui, /let data = null, year = requestedYear,/);
  assert.match(ui, /\/\^20\\d\{2\}\$\/\.test\(y\)/);
});
