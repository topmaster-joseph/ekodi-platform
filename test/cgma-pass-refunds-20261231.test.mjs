import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, routePass } from '../cgma-pass.js';
import { partialPlan, ASK_MS } from '../cgma-pass-refunds.js';
import { split, plan } from '../cgma-pass-points.js';

function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: st(q, a).sync() }), sync: () => db.prepare(q).run(...a), all: async () => ({ results: db.prepare(q).all(...a) }) });
  return { prepare: (q) => st(q), batch: async (qs) => { db.exec('BEGIN'); try { const r = qs.map((q) => ({ meta: q.sync() })); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
const owner = { uid: 'store-a', member: true }, rival = { uid: 'store-b', member: true }, boss = { uid: 'boss', member: true, manager: true };
const me = { uid: 'guest-1' }, you = { uid: 'guest-2' };
async function fixture() {
  const db = database(); await setup(db);
  const send = (u, action, b = {}, now) => transact(db, u, { action, ...b }, now);
  const { id: store } = await send(owner, 'apply', { name: '가게A' });
  await send(boss, 'approve', { store, verified: true });
  const coupon = (x = {}) => send(owner, 'publish', { store, title: '할인', minimum: 20000, discount: 3000, stock: 50, days: 30, ...x }).then((r) => r.id);
  const buy = async (offer, gross, net, x = {}, u = me) => {
    const { id } = await send(u, 'reserve', { offer, gross, method: '이체', ...x });
    await send(u, 'report', { id });
    await send(owner, 'complete', { id, confirm: true, net });
    return id;
  };
  const sale = async (id) => (await send(owner, 'read')).sales.find((o) => o.id === id);
  return { db, send, store, coupon, buy, sale };
}
test('일부 환불: 최소 주문액 이상이면 할인 유지, 못 미치면 할인액을 빼고, 돌려줄 돈이 없으면 막는다', () => {
  const o = { gross: 30000, discount: 3000, minimum: 20000 };
  const pick = (c, x = {}) => { const p = partialPlan({ ...o, ...x }, c); return [p.refund, p.withdrawn, p.ok]; };
  assert.deepEqual(pick(10000), [10000, false, true]);
  assert.deepEqual(pick(12000), [9000, true, true]);
  assert.deepEqual(pick(1000, { gross: 20000 }), [-2000, true, false]);
  assert.equal(pick(30000)[2], false);
  assert.equal(pick(0)[2], false);
  // 두 번 나눠 취소해도 한 번에 취소한 것과 같다
  assert.deepEqual(pick(2000, { cancelled: 10000, refunded: 10000 }), [-1000, true, false]);
  assert.deepEqual(pick(8000, { cancelled: 10000, refunded: 10000 }), [5000, true, true]);
  assert.equal(partialPlan(o, 18000).refund, 15000);
});
test('매장만, 화면에서 본 금액으로만 기록하고 전액 환불은 남은 금액으로 한다', async () => {
  const { send, coupon, buy, sale } = await fixture();
  const id = await buy(await coupon(), 30000, 27000), b = { id, cancel: 10000, refund: 10000, confirm: true };
  await assert.rejects(send(me, 'partial', b));
  await assert.rejects(send(rival, 'partial', b));
  await assert.rejects(send(owner, 'partial', { ...b, refund: 9000 }), /새로고침/);
  await assert.rejects(send(owner, 'partial', { ...b, confirm: false }));
  await assert.rejects(send(owner, 'partial', { ...b, cancel: 30000 }), /전액 환불/);
  await send(owner, 'partial', b);
  let o = await sale(id);
  assert.deepEqual([o.state, o.cancelled, o.refunded, o.withdrawn], ['done', 10000, 10000, 0]);
  await assert.rejects(send(owner, 'refund', { id, confirm: true, net: 27000 }));
  await send(owner, 'refund', { id, confirm: true, net: 17000 });
  await assert.rejects(send(owner, 'partial', { ...b, cancel: 8000, refund: 5000 }));
  o = await sale(id); assert.equal(o.state, 'cancelled');
});
test('손님 요청: 본인 거래만, 매장이 답하거나 기록하면 닫히고, 세 번과 90일까지', async () => {
  const { send, coupon, buy, sale } = await fixture();
  const id = await buy(await coupon(), 30000, 27000);
  await assert.rejects(send(you, 'refund_ask', { id }));
  await assert.rejects(send(me, 'refund_ask', { id, amount: 40000 }));
  await assert.rejects(send(me, 'refund_ask', { id }, Date.now() + ASK_MS + 1e6));
  await send(me, 'refund_ask', { id, amount: 10000, note: '하나 취소했어요' });
  await assert.rejects(send(me, 'refund_ask', { id }));
  let o = await sale(id); assert.deepEqual([o.ask, o.ask_amount, o.ask_note], ['open', 10000, '하나 취소했어요']);
  await assert.rejects(send(rival, 'refund_decline', { id, note: 'x', confirm: true }));
  await assert.rejects(send(owner, 'refund_decline', { id, note: '', confirm: true }));
  await send(owner, 'refund_decline', { id, note: '이미 드신 음식입니다', confirm: true });
  assert.equal((await send(me, 'read')).purchases[0].ask_reply, '이미 드신 음식입니다');
  await send(me, 'refund_ask', { id });
  await assert.rejects(send(you, 'refund_unask', { id }));
  await send(me, 'refund_unask', { id });
  await send(me, 'refund_ask', { id, amount: 10000 });
  await send(owner, 'partial', { id, cancel: 10000, refund: 10000, confirm: true });
  assert.equal((await sale(id)).ask, 'done');
  await assert.rejects(send(me, 'refund_ask', { id }), /세 번/);
  // 수납 확인 전 거래도 요청할 수 있고, 매장이 취소하면 닫힌다
  const r = await send(you, 'reserve', { offer: await coupon(), gross: 20000, method: '카드' });
  await assert.rejects(send(you, 'refund_ask', { id: r.id }));
  await send(you, 'report', { id: r.id }); await send(you, 'refund_ask', { id: r.id });
  await send(owner, 'cancel', { id: r.id, confirm: true, net: 17000 });
  assert.equal((await sale(r.id)).ask, 'done');
});
test('적립금: 남은 결제액만큼만 남기고, 많이 쓴 적립금은 돌려주며, 이어서 전액 환불하면 0이 된다', async () => {
  const { send, store, coupon, buy } = await fixture();
  await send(boss, 'points_program', { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 100000, use_store_month_cap: 500000, verified: true });
  await send(owner, 'points_store', { store, join: true }); await send(owner, 'points_extra', { store, bp: 100 });
  const wallet = async () => (await send(me, 'read')).points;
  const a = await buy(await coupon(), 203000, 200000);
  assert.deepEqual([(await wallet()).fromCgma, (await wallet()).fromStores], [5000, 7000]);
  await send(owner, 'partial', { id: a, cancel: 100000, refund: 100000, confirm: true });
  assert.deepEqual([(await wallet()).fromCgma, (await wallet()).fromStores, (await wallet()).monthEarned], [2500, 3500, 5000]);
  // 적립금 6,000원을 쓰고 대부분을 취소: 남은 주문 4,000원은 적립금으로 충당, 2,000원 반환
  const b = await buy(await coupon({ minimum: 1000, discount: 500 }), 20500, 14000, { points: 6000 });
  const before = (await wallet()).balance;
  await send(owner, 'partial', { id: b, cancel: 16000, refund: 14000, confirm: true });
  const w = await wallet();
  assert.equal(w.balance, 2000, '이 거래의 적립은 모두 회수되고 쓴 적립금 2,000원이 돌아온다');
  assert.ok(before > 0);
  await send(owner, 'refund', { id: b, confirm: true, net: 0 });
  assert.equal((await wallet()).balance, 6000);
  await send(owner, 'refund', { id: a, confirm: true, net: 100000 });
  assert.equal((await wallet()).balance, 0);
});
test('지원금: 할인이 취소되면 정산에서 빠지고, 이미 지급했으면 한 번 차감되며, 요청 중인 거래는 미룬다', async () => {
  const { send, store } = await fixture();
  const { id: fund } = await send(boss, 'fund', { kind: 'cgma', payer: '청계면상인회', title: '지원', basis: '의결', minimum: 20000, discount: 5000, support: 3000, per_person: 1, stock: 10, budget: 90000, days: 30, verified: true });
  await send(boss, 'fund_terms', { id: fund, pay_when: '매월', pay_proof: '정산서', verified: true });
  await send(boss, 'fund_start', { id: fund, verified: true }); await send(owner, 'join', { fund, store, confirm: true });
  const offer = (await send(me, 'read')).offers[0].id, ids = [];
  for (let i = 1; i <= 4; i++) { const u = { uid: 'g' + i }, { id } = await send(u, 'reserve', { offer, gross: 30000, method: '현금' }); await send(u, 'report', { id }); await send(owner, 'complete', { id, confirm: true, net: 25000 }); await send(owner, 'proof_note', { ids: [id], kind: 'receipt', paid_on: '2026-01-02', amount: 25000, last4: '1234' }); ids.push(id); }
  const used = async () => (await send(boss, 'read')).funds[0].used, owed = async () => (await send(owner, 'read')).owed[0]?.amount || 0;
  await send(owner, 'partial', { id: ids[0], cancel: 5000, refund: 5000, confirm: true });
  assert.deepEqual([await used(), await owed()], [12000, 12000], '할인이 유지되면 지원금도 그대로');
  await send(owner, 'partial', { id: ids[1], cancel: 15000, refund: 10000, confirm: true });
  assert.deepEqual([await used(), await owed()], [9000, 9000]);
  await send({ uid: 'g3' }, 'refund_ask', { id: ids[2] });
  const settle = () => send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true }), bills = async () => (await send(owner, 'read')).settlements.map((t) => t.amount).sort((a, b) => a - b);
  await settle(); assert.deepEqual(await bills(), [6000]);
  await send(owner, 'refund_decline', { id: ids[2], note: '환불 없음', confirm: true });
  await settle(); assert.deepEqual(await bills(), [3000, 6000]);
  // 지급 전 할인 취소 → 정산서에서 빠짐, 지급 후 할인 취소 → 다음 정산에서 한 번 차감
  await send(owner, 'partial', { id: ids[2], cancel: 15000, refund: 10000, confirm: true });
  assert.deepEqual(await bills(), [6000]);
  const t = (await send(owner, 'read')).settlements[0];
  await send({ uid: 'g4' }, 'refund_ask', { id: ids[3] });
  assert.equal((await send(owner, 'read')).settlements[0].asks, 1);
  await send(boss, 'pay', { id: t.id, amount: 6000, memo: '이체', verified: true });
  await send(owner, 'partial', { id: ids[3], cancel: 15000, refund: 10000, confirm: true });
  await assert.rejects(send(boss, 'unpay', { id: t.id, verified: true }));
  await settle(); assert.deepEqual(await bills(), [-3000, 6000]);
  await send(owner, 'refund', { id: ids[3], confirm: true, net: 15000 });
  await assert.rejects(settle(), /새로 정산할/);
});
test('금액 단위: 할인·지원금·적립금 사용 100원, 적립 10원', async () => {
  const { send, coupon } = await fixture();
  await assert.rejects(coupon({ discount: 2950 }), /100원 단위/);
  await assert.rejects(send(boss, 'fund', { kind: 'cgma', payer: '상인회', title: 't', basis: 'b', minimum: 20000, discount: 3000, support: 1550, per_person: 1, stock: 1, budget: 9000, days: 3, verified: true }), /100원 단위/);
  assert.deepEqual(split(12345, 250, 250), { store_part: 300, cgma_part: 300 });
  assert.equal(plan({ cgma: 1290, stores: {} }, 's', 20000, 5000).max, 1200);
});
test('화면은 서버와 같은 계산식을 쓰고 문법이 맞다', async () => {
  const js = await (await routePass(new Request('https://ekodi.kr/cgma/my/pass/app.js'), {})).text();
  assert.doesNotThrow(() => new Function(js));
  assert.ok(js.includes(partialPlan.toString()));
  for (const x of ['취소·환불 요청', '일부 환불 기록', '환불 대상 아님']) assert.ok(js.includes(x), x);
});
