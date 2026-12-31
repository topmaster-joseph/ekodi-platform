import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, browse, routePass } from '../cgma-pass.js';

function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({
    bind: (...v) => st(q, v),
    run: async () => ({ meta: st(q, a).sync() }),
    sync: () => db.prepare(q).run(...a),
    all: async () => ({ results: db.prepare(q).all(...a) }),
  });
  return {
    prepare: (q) => st(q),
    // D1 batch처럼 한 묶음은 모두 되거나 모두 되지 않는다.
    batch: async (qs) => {
      db.exec('BEGIN');
      try { const r = qs.map((q) => ({ meta: q.sync() })); db.exec('COMMIT'); return r; }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}
// 증빙 필수(2026-12-31): 정산 검사는 영수증 사진이 있는 거래로 한다.
const prove = (db, id) => db.prepare("INSERT INTO ledger_evidence(id,scope,entry_id,r2_key,content_type,uploaded_by,uploaded_at) VALUES(?,'cgpass',?,'k','image/jpeg','t','t')").bind(crypto.randomUUID(), id).run();
const owner = { uid: 'store-a', member: true }, owner2 = { uid: 'store-b', member: true };
const boss = { uid: 'boss', member: true, manager: true }, boss2 = { uid: 'boss2', member: true, manager: true };
const guest = (n) => ({ uid: 'guest-' + n });
const officer = { uid: 'officer', email: 'staff@univ.example' };
const terms = { pay_when: '사업 종료 후 14일 이내 한 번에', pay_proof: '정산서와 거래내역', verified: true };
const program = { kind: 'agency', officer: officer.email, payer: '시험대학교', title: '개강 할인', basis: '협약 1호', minimum: 20000, discount: 5000, support: 3000, per_person: 1, stock: 10, budget: 9000, days: 30, verified: true };
async function fixture(over = {}) {
  const db = database();
  await setup(db);
  const send = (u, action, b = {}, now) => transact(db, u, { action, ...b }, now);
  const stores = [];
  for (const [o, name] of [[owner, '가게A'], [owner2, '가게B']]) {
    const { id } = await send(o, 'apply', { name });
    await send(boss, 'approve', { store: id, verified: true });
    stores.push(id);
  }
  const { id: fund } = await send(boss, 'fund', { ...program, ...over });
  await send(officer, 'fund_terms', { id: fund, ...terms });
  await send(boss, 'fund_start', { id: fund, verified: true });
  await send(owner, 'join', { fund, store: stores[0], confirm: true });
  const offer = async (u = guest(0)) => (await send(u, 'read')).offers.find((o) => o.payer && o.store === stores[0])?.id;
  const buy = async (u, o) => {
    const { id } = await send(u, 'reserve', { offer: o, gross: 20000, method: '카드' });
    await send(u, 'report', { id });
    await send(owner, 'complete', { id, confirm: true, net: 15000, approval: '1234' });
    await prove(db, id);
    return id;
  };
  const bills = async (u = owner) => (await send(u, 'read')).settlements;
  return { db, send, stores, fund, offer, buy, bills };
}
test('지원사업은 담당자만 만들고, 지원금은 할인액을 넘지 못한다', async () => {
  const { send } = await fixture();
  await assert.rejects(send(owner, 'fund', program));
  await assert.rejects(send(boss, 'fund', { ...program, verified: false }));
  await assert.rejects(send(boss, 'fund', { ...program, support: 6000 }));
  await assert.rejects(send(boss, 'fund', { ...program, kind: 'other' }));
  await assert.rejects(send(boss, 'fund', { ...program, budget: 2000 }));
  await assert.rejects(send(boss, 'fund', { ...program, basis: '' }));
});
test('매장은 본인 매장으로만 참여하고 한 번만 참여한다', async () => {
  const { send, stores, fund, offer } = await fixture();
  await assert.rejects(send(owner, 'join', { fund, store: stores[0], confirm: true }));
  await assert.rejects(send(owner, 'join', { fund, store: stores[1], confirm: true }));
  const o = await offer();
  await send(owner, 'stop', { offer: o });
  assert.equal(await offer(), undefined);
  await send(owner, 'join', { fund, store: stores[0], confirm: true });
  assert.equal(await offer(), o);
});
test('지원 쿠폰은 손님이 결제를 알려야 완료되고, 확인 필요로 돌려도 우회할 수 없다', async () => {
  const { send, offer } = await fixture();
  const { id } = await send(guest(1), 'reserve', { offer: await offer(), gross: 20000, method: '카드' });
  const sale = { id, confirm: true, net: 15000, approval: '1234' };
  await assert.rejects(send(owner, 'complete', sale));
  await assert.rejects(send(owner, 'problem', sale));
  await send(guest(1), 'report', { id });
  await send(owner, 'complete', sale);
});
test('예산과 1인 횟수를 넘으면 쓸 수 없고 취소하면 예산이 돌아온다', async () => {
  const { db, send, offer, buy } = await fixture();
  const o = await offer();
  await buy(guest(1), o); await buy(guest(2), o);
  await assert.rejects(send(guest(1), 'reserve', { offer: o, gross: 20000, method: '카드' }));
  const { id } = await send(guest(3), 'reserve', { offer: o, gross: 20000, method: '카드' });
  await assert.rejects(send(guest(4), 'reserve', { offer: o, gross: 20000, method: '카드' }));
  assert.equal((await browse(db)).offers.length, 0);
  await send(guest(3), 'release', { id });
  assert.equal((await browse(db)).offers[0].payer, '시험대학교');
  await send(guest(4), 'reserve', { offer: o, gross: 20000, method: '카드' });
});
test('1인 횟수는 같은 사업의 여러 매장을 합쳐 센다', async () => {
  const { send, stores, fund, offer, buy } = await fixture();
  await send(owner2, 'join', { fund, store: stores[1], confirm: true });
  await buy(guest(1), await offer());
  assert.equal((await send(guest(1), 'read')).offers.length, 0);
  assert.equal((await send(guest(2), 'read')).offers.length, 2);
});
test('정산서는 거래를 한 번만 담고 확인·지급·수령을 순서대로 기록한다', async () => {
  const { send, stores, fund, offer, buy, bills } = await fixture();
  const o = await offer();
  await buy(guest(1), o); await buy(guest(2), o);
  assert.equal((await send(owner, 'read')).owed[0].amount, 6000);
  await assert.rejects(send(owner, 'settle', { fund, until: Date.now(), verified: true }));
  const until = Date.now() + 1000;
  await send(boss, 'settle', { fund, until, verified: true });
  await assert.rejects(send(boss, 'settle', { fund, until, verified: true }));
  const [t] = await bills();
  assert.deepEqual([t.amount, t.count, t.state], [6000, 2, 'open']);
  assert.deepEqual(await bills(owner2), []);
  await assert.rejects(send(owner2, 'agree', { id: t.id, amount: 6000, confirm: true }));
  await assert.rejects(send(owner, 'agree', { id: t.id, amount: 5000, confirm: true }));
  await send(owner, 'agree', { id: t.id, amount: 6000, confirm: true });
  await assert.rejects(send(owner, 'received', { id: t.id, amount: 6000, confirm: true }));
  await assert.rejects(send(boss, 'pay', { id: t.id, amount: 6000, memo: '', verified: true }));
  await assert.rejects(send(boss, 'pay', { id: t.id, amount: 9000, memo: '이체', verified: true }));
  await assert.rejects(send({ ...owner, manager: true }, 'pay', { id: t.id, amount: 6000, memo: '이체', verified: true }));
  await send(boss, 'pay', { id: t.id, amount: 6000, memo: '1월 15일 이체', verified: true });
  await assert.rejects(send(boss, 'void', { id: t.id, verified: true }));
  await send(owner, 'received', { id: t.id, amount: 6000, confirm: true });
  await assert.rejects(send(boss, 'unpay', { id: t.id, verified: true }));
  const f = (await send(boss, 'read')).funds[0];
  assert.deepEqual([f.used, f.waiting, f.paid], [6000, 0, 6000]);
  assert.equal(stores.length, 2);
});
test('지급 전 환불은 정산서에서 빠지고, 지급 뒤 환불은 다음 정산에서 한 번만 차감된다', async () => {
  const { send, fund, offer, buy, bills } = await fixture();
  const o = await offer(), until = () => Date.now() + 1000;
  const a = await buy(guest(1), o), b = await buy(guest(2), o);
  await send(boss, 'settle', { fund, until: until(), verified: true });
  let [t] = await bills();
  await send(owner, 'agree', { id: t.id, amount: 6000, confirm: true });
  await send(owner, 'refund', { id: a, confirm: true, net: 15000 });
  [t] = await bills();
  assert.deepEqual([t.amount, t.state], [3000, 'open']);
  await send(boss, 'pay', { id: t.id, amount: 3000, memo: '이체', verified: true });
  await send(owner, 'refund', { id: b, confirm: true, net: 15000 });
  await assert.rejects(send(boss, 'unpay', { id: t.id, verified: true }));
  await send(boss, 'settle', { fund, until: until(), verified: true });
  assert.deepEqual((await bills()).map((x) => x.amount).sort((x, y) => x - y), [-3000, 3000]);
  await assert.rejects(send(boss, 'settle', { fund, until: until(), verified: true }));
});
test('정산서를 취소하면 거래가 다음 정산서에 다시 담긴다', async () => {
  const { send, fund, offer, buy, bills } = await fixture();
  await buy(guest(1), await offer());
  const settle = () => send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true });
  await settle();
  const [t] = await bills();
  await send(owner, 'dispute', { id: t.id, amount: 3000, confirm: true });
  await assert.rejects(send(boss, 'pay', { id: t.id, amount: 3000, memo: '이체', verified: true }));
  await send(boss, 'void', { id: t.id, verified: true });
  assert.deepEqual(await bills(), []);
  await settle();
  assert.equal((await bills())[0].amount, 3000);
});
test('사업을 끝내면 새 사용은 막히고 남은 정산은 계속된다', async () => {
  const { send, fund, offer, buy, bills } = await fixture();
  const o = await offer();
  await buy(guest(1), o);
  await send(boss, 'fund_close', { id: fund, verified: true });
  await assert.rejects(send(guest(2), 'reserve', { offer: o, gross: 20000, method: '카드' }));
  await send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true });
  assert.equal((await bills()).length, 1);
});
test('정산 자료에는 손님 정보가 없고 다른 매장 자료는 보이지 않는다', async () => {
  const { send, fund, offer, buy } = await fixture();
  await buy(guest(1), await offer());
  await send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true });
  const { rows } = await send(boss2, 'statement', { fund });
  assert.equal(rows.length, 1);
  assert.doesNotMatch(JSON.stringify(rows), /guest-|buyer/);
  assert.equal((await send(owner, 'statement', { fund })).rows.length, 1);
  assert.equal((await send(owner2, 'statement', { fund })).rows.length, 0);
  await assert.rejects(send(guest(1), 'statement', { fund }));
  const seen = await send(guest(1), 'read');
  for (const k of ['programs', 'owed', 'settlements', 'funds', 'ledger']) assert.deepEqual(seen[k], [], k);
  assert.equal((await send(owner, 'read')).programs[0].budget, undefined);
});
test('매장 부담 쿠폰은 예전처럼 정산 없이 바로 완료한다', async () => {
  const { send, stores } = await fixture();
  const { id: offer } = await send(owner, 'publish', { store: stores[0], title: '매장 할인', minimum: 20000, discount: 2000, stock: 5, days: 5 });
  const { id } = await send(guest(9), 'reserve', { offer, gross: 20000, method: '현금' });
  await send(owner, 'complete', { id, confirm: true, net: 18000 });
  assert.deepEqual((await send(owner, 'read')).owed, []);
});
test('화면 스크립트는 문법이 맞고 정산 화면을 담는다', async () => {
  const js = await (await routePass(new Request('https://ekodi.kr/cgma/my/pass/app.js'), {})).text();
  assert.doesNotThrow(() => new Function(js));
  assert.match(js, /지원금 정산서/);
});

test('기관 담당자가 지급시기와 증빙방식을 정하기 전에는 시작·참여·코드 발급이 모두 막힌다', async () => {
  const { send, stores } = await fixture();
  const { id } = await send(boss, 'fund', { ...program, title: '둘째 사업', audience: '재학생' });
  const start = { id, verified: true };
  await assert.rejects(send(boss, 'fund_start', start));
  await assert.rejects(send(owner, 'join', { fund: id, store: stores[0], confirm: true }));
  await assert.rejects(send(boss, 'codes', { id, count: 1, verified: true }));
  await assert.rejects(send(boss, 'fund_terms', { id, ...terms }), '상인회가 기관 대신 정할 수 없다');
  await assert.rejects(send({ uid: 'x', email: 'other@univ.example' }, 'fund_terms', { id, ...terms }));
  await assert.rejects(send({ uid: 'x', email: '' }, 'fund_terms', { id, ...terms }));
  await assert.rejects(send(officer, 'fund_terms', { id, ...terms, pay_when: '' }));
  await assert.rejects(send(officer, 'fund_terms', { id, ...terms, pay_proof: ' ' }));
  await send(officer, 'fund_terms', { id, ...terms });
  await assert.rejects(send(officer, 'fund_start', start));
  await send(boss, 'fund_start', start);
  await assert.rejects(send(officer, 'fund_terms', { id, ...terms, pay_when: '바꾸기' }));
  await assert.rejects(send(boss, 'fund', { ...program, id }));
});
test('상인회가 조건을 고치거나 기관이 수정을 요청하면 다시 확정해야 한다', async () => {
  const { send } = await fixture();
  const { id } = await send(boss, 'fund', program);
  const mine = async () => (await send(officer, 'read')).funds.find((f) => f.id === id);
  await send(officer, 'fund_terms', { id, ...terms });
  assert.equal((await mine()).state, 'agreed');
  await send(boss, 'fund', { ...program, id, budget: 30000 });
  assert.deepEqual([(await mine()).state, (await mine()).budget], ['draft', 30000]);
  await assert.rejects(send(boss, 'fund_start', { id, verified: true }));
  await send(officer, 'fund_terms', { id, ...terms });
  await send(officer, 'fund_note', { id, note: '예산을 줄여 주세요' });
  assert.deepEqual([(await mine()).state, (await mine()).note], ['draft', '예산을 줄여 주세요']);
  await send(boss, 'fund_drop', { id, verified: true });
  assert.equal(await mine(), undefined);
  await assert.rejects(send(boss, 'fund_reopen', { id, verified: true }));
});
test('기관 담당자는 본인 사업의 문서와 정산만 보고 지급 사실을 기록할 수 있다', async () => {
  const { send, fund, offer, buy } = await fixture();
  const other = await send(boss, 'fund', { ...program, officer: 'other@corp.example' });
  await buy(guest(1), await offer());
  await send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true });
  const seen = await send(officer, 'read');
  assert.deepEqual(seen.funds.map((f) => f.id), [fund]);
  assert.equal(seen.ledger.length, 1);
  for (const k of ['review', 'programs', 'stores', 'settlements']) assert.deepEqual(seen[k], [], k);
  const doc = await send(officer, 'papers', { id: fund });
  assert.match(JSON.stringify(doc.agreement), /사업 종료 후 14일 이내 한 번에/);
  assert.match(JSON.stringify(doc.proposal), /개강 할인 제안서/);
  await assert.rejects(send(officer, 'papers', { id: other.id }));
  await assert.rejects(send(owner, 'papers', { id: fund }));
  await assert.rejects(send(officer, 'settle', { fund, until: Date.now(), verified: true }));
  assert.equal((await send(officer, 'statement', { fund })).rows.length, 1);
  await assert.rejects(send(officer, 'statement', { fund: other.id }));
  const t = seen.ledger[0];
  await assert.rejects(send({ uid: 'x', email: 'other@corp.example' }, 'pay', { id: t.id, amount: 3000, memo: '이체', verified: true }));
  await assert.rejects(send(officer, 'void', { id: t.id, verified: true }));
  await send(officer, 'pay', { id: t.id, amount: 3000, memo: '이체', verified: true });
  assert.equal((await send(owner, 'read')).settlements[0].state, 'paid');
  assert.doesNotMatch(JSON.stringify(await send(owner, 'read')), /staff@univ/);
});
test('대상이 정해진 쿠폰은 코드나 학교 이메일로 확인된 사람만 쓴다', async () => {
  const { send, fund: first, stores } = await fixture();
  await send(boss, 'fund_close', { id: first, verified: true });
  const { id } = await send(boss, 'fund', { ...program, audience: '재학생', domains: '@Univ.example', per_person: 2 });
  await send(officer, 'fund_terms', { id, ...terms });
  await send(boss, 'fund_start', { id, verified: true });
  await send(owner, 'join', { fund: id, store: stores[0], confirm: true });
  const see = async (u) => (await send(u, 'read')).offers.find((o) => o.payer);
  const order = async (u) => ({ offer: (await see(u)).id, gross: 20000, method: '카드' });
  assert.equal((await see(guest(1))).locked, 1);
  await assert.rejects(send(guest(1), 'reserve', await order(guest(1))));
  await assert.rejects(send({ uid: 'fake', email: 'a@notuniv.example' }, 'reserve', await order(guest(1))));
  await assert.rejects(send(guest(1), 'codes', { id, count: 1, verified: true }));
  await assert.rejects(send(officer, 'codes', { id, count: 501, verified: true }));
  const { codes } = await send(officer, 'codes', { id, count: 2, verified: true });
  assert.match(codes[0], /^[2-9A-Z]{5}-[2-9A-Z]{5}$/);
  await assert.rejects(send(guest(1), 'redeem', { code: 'AAAAA-AAAAA' }));
  await send(guest(1), 'redeem', { code: codes[0].toLowerCase().replace('-', ' ') });
  await assert.rejects(send(guest(1), 'redeem', { code: codes[1] }), '한 사람이 코드를 여러 개 쓰지 못한다');
  await assert.rejects(send(guest(2), 'redeem', { code: codes[0] }));
  assert.equal((await see(guest(1))).locked, 0);
  await send(guest(1), 'reserve', await order(guest(1)));
  const student = { uid: 'student', email: 's1@univ.example' };
  assert.equal((await see(student)).locked, 0);
  await send(student, 'reserve', await order(student));
  assert.doesNotMatch(JSON.stringify(await send(boss, 'read')), new RegExp(codes[0]));
});
test('상인회 부담 사업은 상인회 담당자가 조건을 정하고, 담당자 본인을 기관 담당자로 둘 수 없다', async () => {
  const { send } = await fixture();
  const me = { ...boss, email: 'boss@x.example' };
  await assert.rejects(send(me, 'fund', { ...program, officer: 'Boss@x.example' }));
  await assert.rejects(send(me, 'fund', { ...program, officer: '' }));
  await assert.rejects(send(me, 'fund', { ...program, domains: 'univ.example' }));
  const { id } = await send(me, 'fund', { ...program, kind: 'cgma' });
  await assert.rejects(send(me, 'fund_start', { id, verified: true }));
  await send(me, 'fund_terms', { id, ...terms });
  await send(me, 'fund_start', { id, verified: true });
});
