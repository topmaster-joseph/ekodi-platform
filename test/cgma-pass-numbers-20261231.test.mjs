import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact } from '../cgma-pass.js';
import { CLAIM_MS } from '../cgma-pass-numbers.js';
import { POINT_LIFE_MS } from '../cgma-pass-points.js';
const owner = { uid: 'owner', member: true }, rival = { uid: 'rival', member: true }, boss = { uid: 'boss', member: true, manager: true }, me = { uid: 'me' }, you = { uid: 'you' };
const T = Date.UTC(2027, 0, 5, 3), P = '010-1234-5678';
async function fixture(on = true) {
  const raw = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: st(q, a).sync() }), sync: () => raw.prepare(q).run(...a), all: async () => ({ results: raw.prepare(q).all(...a) }) });
  const db = { prepare: (q) => st(q), batch: async (qs) => qs.map((q) => ({ meta: q.sync() })) }, m = new Map();
  const env = { CGPASS_PROOF_FILES: { get: async (k) => (m.has(k) ? { body: m.get(k) } : null), put: async (k, v) => { if (!m.has(k)) m.set(k, v); }, delete: async (k) => m.delete(k) } };
  await setup(db); let t = T;
  const send = (u, action, b = {}, at) => transact(db, u, { action, ...b }, at ?? (t += 1000), env);
  await send(owner, 'apply', { name: '가게' }); await send(rival, 'apply', { name: '옆집' });
  const [store, next] = ['owner', 'rival'].map((o) => raw.prepare('SELECT id FROM cp_stores WHERE owner=?').get(o).id);
  await send(boss, 'approve', { store, verified: true }); await send(boss, 'approve', { store: next, verified: true });
  await send(boss, 'points_program', { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true });
  await send(owner, 'points_store', { store, join: true }); await send(rival, 'points_store', { store: next, join: true });
  if (on) await send(boss, 'number_program', { enabled: true, verified: true });
  const give = (b = {}, u = owner, at) => send(u, 'number_give', { store, phone: P, gross: 20000, method: '현금', agree: true, confirm: true, ...b }, at);
  const link = async (u, by = owner, phone = P) => { await send(u, 'number_claim', { phone, agree: true }); const { code } = (await send(u, 'read')).numbers.claim; return send(by, 'number_confirm', { code, phone, called: true }); };
  const bal = async (u, at) => (await send(u, 'read', {}, at)).points.balance;
  return { raw, m, send, store, next, give, link, bal };
}
test('처음에는 꺼져 있고, 담당자가 켜면 바로 쓴다. 꺼도 맡긴 적립은 찾는다', async () => {
  const { send, give, link, bal } = await fixture(false);
  const n = (await send(owner, 'read')).numbers; assert.equal(n.enabled, false); assert.equal(n.open, false);
  await assert.rejects(give(), /열지 않았/); await assert.rejects(send(me, 'number_claim', { phone: P, agree: true }), /열지 않았/);
  await assert.rejects(send(owner, 'number_program', { enabled: true, verified: true }), /담당자/);
  await send(boss, 'number_program', { enabled: true, verified: true });
  assert.equal((await give()).earned, 1000);
  await send(boss, 'number_program', { enabled: false, verified: true });
  await assert.rejects(give({ gross: 5000 }), /열지 않았/);
  assert.equal((await link(me)).moved, 1000); assert.equal(await bal(me), 1000);
});
test('번호 원문은 어디에도 남지 않고, 맡긴 적립은 번호를 확인한 계정에서만 쓴다', async () => {
  const { raw, m, send, give, link, bal, store } = await fixture();
  await give(); assert.equal(await bal(me), 0);
  const dump = raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((x) => JSON.stringify(raw.prepare(`SELECT * FROM ${x.name}`).all())).join('');
  assert.ok(!dump.includes('01012345678') && !dump.includes([...m.values()][0]));
  assert.equal((await send(owner, 'read')).sales[0].number4, '5678');
  assert.equal((await link(me)).moved, 1000); assert.equal(await bal(me), 1000);
  // 연결한 뒤에는 번호만 말해도 바로 계정에 쌓인다
  await give({ gross: 40000 }); assert.equal(await bal(me), 3000);
  // 환불하면 되돌린다
  const o = (await send(owner, 'read')).sales.find((x) => x.gross === 40000);
  await send(owner, 'refund', { id: o.id, net: 40000, confirm: true }); assert.equal(await bal(me), 1000);
  await send(me, 'number_unlink'); await give({ gross: 6000 }); assert.equal(await bal(me), 1000);
  assert.ok(store);
});
test('맡긴 상태에서 환불해도 적립이 되돌려지고, 월 상한이 번호에도 적용된다', async () => {
  const { send, give, link } = await fixture();
  const { id } = await give(); await send(owner, 'refund', { id, net: 20000, confirm: true });
  assert.equal((await link(me)).moved, 0);
  const f = await fixture();
  assert.equal((await f.give({ gross: 150000 })).earned, 7500); assert.equal((await f.give({ gross: 160000 })).earned, 2500);
  await assert.rejects(f.give({ gross: 1000 }), /하루 2번/);
  assert.equal((await f.give({ gross: 3000, phone: '01099998888' })).earned, 140);
});
test('잘못된 적립을 막는다', async () => {
  const { send, give, next, link } = await fixture();
  for (const [b, e] of [[{ phone: '0612345678' }, /휴대폰번호/], [{ agree: false }, /동의/], [{ confirm: false }, /결제/], [{ gross: 300001 }, /300,000/], [{ method: '카드' }, /승인번호/], [{ store: next }, /내 매장/]]) await assert.rejects(give(b), e);
  await assert.rejects(give({}, me), /매장만/);
  await give(); await assert.rejects(give(), /방금/);
  // 내 번호를 내 매장에서 적립하지 못하고, 연결 전에 맡긴 내 매장 적립은 옮기지 않는다
  const r = await link(owner, rival); assert.equal(r.moved, 0);
  await assert.rejects(give({ gross: 7000 }), /내 번호/);
  assert.equal((await send(owner, 'read')).points.balance, 0);
});
test('본인 확인: 다른 번호·스스로 확인·지난 번호·여러 번 틀림을 막는다', async () => {
  const { send, give, bal, raw } = await fixture(); await give();
  const claim = async (u) => { await send(u, 'number_claim', { phone: P, agree: true }); return (await send(u, 'read')).numbers.claim.code; };
  let code = await claim(me);
  await assert.rejects(send(owner, 'number_confirm', { code, phone: P }), /전화/);
  await assert.rejects(send(you, 'number_confirm', { code, phone: P, called: true }), /매장이나/);
  for (let i = 0; i < 5; i++) await assert.rejects(send(owner, 'number_confirm', { code, phone: '01000000000', called: true }), /다릅니다/);
  await assert.rejects(send(owner, 'number_confirm', { code, phone: P, called: true }), /10분/);
  code = await claim(boss); await assert.rejects(send(boss, 'number_confirm', { code, phone: P, called: true }), /본인/);
  await send(me, 'number_claim', { phone: P, agree: true }); code = raw.prepare("SELECT code FROM cp_number_claims WHERE uid='me'").get().code;
  await assert.rejects(send(owner, 'number_confirm', { code, phone: P, called: true }, T + CLAIM_MS + 9e6), /10분/);
  assert.equal(await bal(me), 0);
});
test('손님이 지워 달라고 하거나 1년이 지나면 번호 기록이 사라진다', async () => {
  const { send, give, link, raw } = await fixture();
  await give(); await assert.rejects(send(owner, 'number_forget', { phone: P, verified: true }), /담당자/);
  await send(boss, 'number_forget', { phone: P, verified: true });
  assert.equal(raw.prepare('SELECT COUNT(*) n FROM cp_number_deposits').get().n, 0); assert.equal((await link(me)).moved, 0);
  await give({ phone: '01077776666' }); await send(boss, 'number_program', { enabled: true, verified: true }, T + POINT_LIFE_MS + 9e7);
  assert.equal(raw.prepare("SELECT COUNT(*) n FROM cp_points WHERE uid LIKE 'phone:%' AND uid!='phone:gone'").get().n, 0);
});
test('열쇠가 사라지면 새로 만들지 않고 멈춘다', async () => {
  const { give, m } = await fixture(); await give(); m.clear();
  await assert.rejects(give({ gross: 9000 }), /열쇠/); assert.equal(m.size, 0);
});
