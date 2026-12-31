import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, browse, routePass } from '../cgma-pass.js';
import { handlePassAlerts, notifyOrder } from '../cgma-pass-alerts.js';
import { PRACTICE_MAX } from '../cgma-pass-practice.js';
function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: st(q, a).sync() }), sync: () => db.prepare(q).run(...a), all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) || null });
  return { prepare: (q) => st(q), batch: async (qs) => { db.exec('BEGIN'); try { const r = qs.map((q) => ({ meta: q.sync() })); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
const boss = { uid: 'boss', member: true, manager: true }, boss2 = { uid: 'boss2', member: true, manager: true }, owner = { uid: 'store-a', member: true }, guest = { uid: 'g1' };
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]).toString('base64');
async function fixture() {
  const db = database(), m = new Map(), sent = []; await setup(db);
  const env = { CGPASS_PROOF_FILES: { m, put: async (k, v) => m.set(k, v), delete: async (k) => m.delete(k), get: async () => null },
    CONTROL_API: { fetch: (r) => handlePassAlerts(r, { DB: db }, { send: async (d, x) => { sent.push([d.uid, x]); return { ok: true, status: 201 }; } }) } };
  return { db, env, m, sent, send: (u, action, b = {}, now) => transact(db, u, { action, ...b }, now, env) };
}
test('연습: 담당자만, 승인 없이 수납 확인·증빙·환불·알림을 혼자 해 본다', async () => {
  const { env, sent, m, send } = await fixture();
  await assert.rejects(send(owner, 'practice_order', { method: '카드' }), /담당자/);
  await send(boss, 'push_on', { subscription: { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } } });
  const { id } = await send(boss, 'practice_order', { method: '카드' });
  await notifyOrder(env, id);
  assert.match(sent[0][1].title, /연습 매장.*수납 확인/);
  await send(boss, 'complete', { id, confirm: true, net: 27000, approval: '1234' });
  await send(boss, 'proof_photo', { id, image: JPG });
  await send(boss, 'refund_ask', { id, amount: 10000 }); await notifyOrder(env, id);
  assert.ok(sent.some(([, x]) => /취소·환불 요청/.test(x.title)));
  await send(boss, 'partial', { id, cancel: 10000, refund: 10000, confirm: true });
  const v = await send(boss, 'read');
  assert.deepEqual([v.sales.length, v.purchases.length, v.stores[0].state, v.sales[0].photos], [1, 1, 'practice', 1]);
  assert.equal(m.size, 1);
  await send(boss, 'practice_clear', { confirm: true });
  const after = await send(boss, 'read');
  assert.deepEqual([after.sales.length, after.purchases.length, after.stores.length, m.size], [0, 0, 0, 0]);
});
test('연습 매장은 공개·승인·쿠폰·적립에 섞이지 않고, 지우기는 실제 거래를 건드리지 않는다', async () => {
  const { db, send } = await fixture();
  const { id: real } = await send(boss, 'apply', { name: '진짜 가게' }); await send(boss2, 'approve', { store: real, verified: true });
  const { id: offer } = await send(boss, 'publish', { store: real, title: '할인', minimum: 10000, discount: 1000, stock: 5, days: 5 });
  const sale = await send(guest, 'reserve', { offer, gross: 20000, method: '현금' });
  await send(boss, 'complete', { id: sale.id, confirm: true, net: 19000 });
  await send(boss2, 'points_program', { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true });
  const { id } = await send(boss, 'practice_order', { method: '현금' });
  const store = (await send(boss, 'read')).stores.find((s) => s.state === 'practice').id;
  const open = await browse(db);
  assert.equal(open.shops.length, 1); assert.equal(open.offers.length, 1);
  assert.equal((await send(guest, 'read')).offers.some((o) => o.store === store), false);
  assert.equal((await send(boss2, 'read')).review.some((s) => s.id === store), false);
  await assert.rejects(send(boss2, 'approve', { store, verified: true }));
  await assert.rejects(send(boss, 'publish', { store, title: 'x', minimum: 10000, discount: 1000, stock: 5, days: 5 }));
  await assert.rejects(send(boss, 'points_store', { store, join: true }));
  await assert.rejects(send(guest, 'stamp', { store, gross: 10000, method: '현금' }));
  await send(boss, 'complete', { id, confirm: true, net: 27000 });
  assert.equal((await send(boss, 'read')).points.balance, 0);
  await send(boss, 'practice_clear', { confirm: true });
  const v = await send(boss, 'read');
  assert.deepEqual(v.sales.map((o) => o.id), [sale.id]); assert.equal(v.stores.length, 1);
  assert.equal((await send(guest, 'read')).purchases.length, 1);
  for (let i = 0; i < PRACTICE_MAX; i++) await send(boss, 'practice_order', { method: '이체' });
  await assert.rejects(send(boss, 'practice_order', { method: '이체' }), /20건/);
});
test('지원금 정산은 증빙이 필수다', async () => {
  const { send } = await fixture();
  const { id: store } = await send(owner, 'apply', { name: '가게' }); await send(boss, 'approve', { store, verified: true });
  const { id: fund } = await send(boss, 'fund', { kind: 'cgma', payer: '상인회', title: '지원', basis: '의결', minimum: 20000, discount: 5000, support: 3000, per_person: 1, stock: 9, budget: 90000, days: 30, verified: true });
  await send(boss, 'fund_terms', { id: fund, pay_when: '매월', pay_proof: '영수증', verified: true }); await send(boss, 'fund_start', { id: fund, verified: true }); await send(owner, 'join', { fund, store, confirm: true });
  const offer = (await send(guest, 'read')).offers[0].id, ids = [];
  for (const u of ['a', 'b']) { const { id } = await send({ uid: u }, 'reserve', { offer, gross: 20000, method: '현금' }); await send({ uid: u }, 'report', { id }); await send(owner, 'complete', { id, confirm: true, net: 15000 }); ids.push(id); }
  const settle = () => send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true }), note = (id) => send(owner, 'proof_note', { ids: [id], kind: 'receipt', paid_on: '2026-01-02', amount: 15000, last4: '1234' });
  await assert.rejects(settle(), /증빙이 없는 거래 2건/);
  assert.equal((await send(owner, 'read')).owed[0].unproven, 2);
  await note(ids[0]);
  assert.deepEqual([(await settle()).unproven], [1]);
  const [t] = (await send(owner, 'read')).settlements; assert.equal(t.amount, 3000);
  await send(owner, 'proof_unnote', { id: ids[0] });
  const pay = () => send(boss, 'pay', { id: t.id, amount: 3000, memo: '이체', verified: true });
  await assert.rejects(pay(), /증빙이 없는 거래가 1건/);
  await note(ids[0]); await pay();
  await note(ids[1]); await settle();
});
test('화면 문법', async () => {
  const js = await (await routePass(new Request('https://ekodi.kr/cgma/my/pass/app.js'), {})).text();
  assert.doesNotThrow(() => new Function(js)); assert.match(js, /practice_order/);
});
