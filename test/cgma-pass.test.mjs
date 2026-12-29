import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, browse, HOLD_MS, isPass, routePass } from '../cgma-pass.js';

function database() {
  const db = new DatabaseSync(':memory:');
  return {
    batch: (qs) => qs.map((q) => q.run()),
    prepare(query) {
      const s = {
        run: (...args) => db.prepare(query).run(...args),
        all: (...args) => db.prepare(query).all(...args),
      };
      return {
        run: () => s.run(),
        bind: (...a) => ({ run: () => ({ meta: s.run(...a) }), all: () => ({ results: s.all(...a) }) }),
      };
    },
  };
}
const merchant = { uid: 'store-a', member: true },
  other = { uid: 'store-b', member: true },
  customer = { uid: 'customer' },
  admin = { uid: 'admin', manager: true, member: true };
async function fixture() {
  const db = database();
  await setup(db);
  const send = (u, action, b = {}, now) => transact(db, u, { action, ...b }, now);
  const { id: store } = await send(merchant, 'apply', { name: '목포대점' });
  await assert.rejects(send({ ...merchant, manager: true }, 'approve', { store, verified: true }));
  await send(admin, 'approve', { store, verified: true });
  const coupon = { store, title: '첫 방문', minimum: 20000, discount: 3000, stock: 1, days: 2 };
  await assert.rejects(send(other, 'publish', coupon));
  const { id: offer } = await send(merchant, 'publish', coupon);
  return { db, send, store, order: { offer, gross: 30000, method: '이체' } };
}
test('직접 결제와 실제 확인을 분리하고 계정·사업장·금액을 확인한다', async () => {
  const { send, order } = await fixture();
  await assert.rejects(send(customer, 'reserve', { ...order, gross: 1000 }));
  const { id } = await send(customer, 'reserve', order);
  const sale = { id, confirm: true, net: 27000 };
  await assert.rejects(send(customer, 'complete', sale));
  await assert.rejects(send(other, 'report', { id }));
  await send(customer, 'report', { id });
  await assert.rejects(send(customer, 'release', { id }));
  assert.deepEqual((await send(other, 'read')).sales, []);
  assert.equal((await send(merchant, 'read')).sales[0].state, 'reported');
  await assert.rejects(send(other, 'complete', sale));
  await assert.rejects(send(merchant, 'complete', { ...sale, net: 30000 }));
  await send(merchant, 'problem', sale);
  await send(merchant, 'complete', sale);
  await assert.rejects(send(merchant, 'complete', sale));
  assert.equal((await send(customer, 'read')).purchases[0].state, 'done');
  await send(merchant, 'refund', sale);
  await assert.rejects(send(merchant, 'refund', sale));
  await send(customer, 'reserve', order);
});
test('마지막 한 장의 동시 요청과 취소 복구', async () => {
  const { send, order } = await fixture();
  const people = [customer, other, customer];
  const rs = await Promise.allSettled(people.map((u) => send(u, 'reserve', order)));
  assert.equal(rs.filter((r) => r.status === 'fulfilled').length, 1);
  await send(customer, 'release', { id: rs[0].value.id });
  await send(other, 'reserve', order);
  await send(merchant, 'stop', { offer: order.offer });
  assert.deepEqual((await send(customer, 'read')).offers, []);
});
test('경로와 인증 경계', async () => {
  for (const p of ['/cgma/pass', '/cgma/pass/my', '/cgma/travel', '/cgma/my/sales'])
    assert.ok(isPass(p));
  assert.ok(!isPass('/cgma/passage'));
  const url = 'https://ekodi.kr/cgma/pass/api';
  const headers = { 'content-type': 'application/json', origin: 'https://bad.example' };
  assert.equal((await routePass(new Request(url, { method: 'POST', headers }), {})).status, 403);
  headers.origin = 'https://ekodi.kr';
  assert.equal((await routePass(new Request(url, { method: 'POST', headers }), {})).status, 401);
});

test('gateway markers survive redirects, pages and authentication failures',async()=>{
  for(const [path,status] of [['/pass',200],['/my/sales',200],['/travel',200],['/join',302],['/pass/app.js',200],['/pass/api',401]]){
    const options=path.endsWith('/api')?{method:'POST',headers:{origin:'https://cgma.or.kr','content-type':'application/json'},body:'{}'}:{};
    const r=await routePass(new Request('https://ekodi.kr/cgma'+path,options),{});
    assert.equal(r.status,status);
    assert.equal(r.headers.get('x-ekodi-route'),'cgma-my');
    assert.match(r.headers.get('cache-control'),/no-store/);
  }
});
test('shared site supports the deployed gateway My prefix',async()=>{
  for(const p of ['pass','pass/app.js','pass/api','pass/my','pass/help','travel','join']){
    const url='https://ekodi.kr/cgma/my/'+p;
    assert.ok(isPass(new URL(url).pathname));
    const r=await routePass(new Request(url),{DB:database()});
    assert.equal(r.status,p==='join'?302:200);
    if(p==='pass/api')assert.deepEqual(await r.json(),{offers:[],shops:[]});
    if(p==='pass/app.js')assert.match(r.headers.get('content-type'),/javascript/);
  }
  assert.equal(isPass('/cgma/my/passive'),false);
});

test('매장은 손님 신고 없이도 실제 수납을 바로 확인할 수 있다',async()=>{
  const {send,order}=await fixture();
  const {id}=await send(customer,'reserve',order);
  assert.equal((await send(merchant,'read')).sales[0].state,'held');
  await assert.rejects(send(other,'complete',{id,confirm:true,net:27000}));
  await assert.rejects(send(merchant,'complete',{id,confirm:true,net:30000}));
  await assert.rejects(send(merchant,'complete',{id,net:27000}));
  await send(merchant,'complete',{id,confirm:true,net:27000});
  await assert.rejects(send(customer,'release',{id}));
  assert.equal((await send(customer,'read')).purchases[0].state,'done');
});
test('결제하지 않은 쿠폰은 2시간 뒤 다른 손님에게 돌아가고, 결제를 알린 거래는 남는다',async()=>{
  const {send,order}=await fixture();const t=Date.now();
  await send(customer,'reserve',order,t);
  await assert.rejects(send(other,'reserve',order,t+HOLD_MS-1000));
  const {id}=await send(other,'reserve',order,t+HOLD_MS+1000);
  assert.equal((await send(customer,'read',{},t+HOLD_MS+1000)).purchases[0].state,'cancelled');
  await send(other,'report',{id},t+HOLD_MS+2000);
  assert.equal((await send(other,'read',{},t+HOLD_MS*5)).purchases[0].state,'reported');
});
test('중지된 매장도 남은 거래를 처리하고, 담당자가 이용을 재개한다',async()=>{
  const {send,store,order}=await fixture();
  const {id}=await send(customer,'reserve',order);
  await send(admin,'suspend',{store,verified:true});
  await assert.rejects(send(other,'reserve',order));
  await assert.rejects(send(merchant,'publish',{store,title:'중지 중',minimum:20000,discount:1000,stock:1,days:1}));
  await send(merchant,'complete',{id,confirm:true,net:27000});
  await assert.rejects(send({...merchant,manager:true},'resume',{store,verified:true}));
  await assert.rejects(send(merchant,'resume',{store,verified:true}));
  await send(admin,'resume',{store,verified:true});
  await send(merchant,'publish',{store,title:'다시 시작',minimum:20000,discount:1000,stock:1,days:1});
  assert.equal((await send(merchant,'read')).coupons.length,2);
  assert.deepEqual((await send(customer,'read')).coupons,[]);
});
test('로그인 전에는 매장명과 쓸 수 있는 쿠폰만 보인다',async()=>{
  const {db,send,store,order}=await fixture();
  const first=await browse(db);
  assert.deepEqual(Object.keys(first).sort(),['offers','shops']);
  assert.deepEqual(Object.keys(first.offers[0]).sort(),['audience','discount','expires','id','minimum','name','payer','store','title']);
  assert.deepEqual(Object.keys(first.shops[0]).sort(),['id','name']);
  const t=Date.now();await send(customer,'reserve',order,t);
  assert.equal((await browse(db,t)).offers.length,0);
  assert.equal((await browse(db,t+HOLD_MS+1000)).offers.length,1);
  await send(admin,'suspend',{store,verified:true});
  assert.deepEqual(await browse(db),{offers:[],shops:[]});
});

test('적립금(2026-12-29): 꺼짐으로 시작, 상인회·매장 부담을 나눠 적립하고 환불 시 되돌린다', async () => {
  const { send, order, store } = await fixture();
  // 꺼져 있으면 완료해도 적립 없음
  const first = await send(customer, 'reserve', order);
  await send(merchant, 'complete', { id: first.id, confirm: true, net: 27000 });
  let me = await send(customer, 'read');
  assert.equal(me.points.enabled, false); assert.equal(me.points.balance, 0);
  // 권한: 일반 회원·고객은 프로그램을 켤 수 없고, 남의 매장 비율을 바꿀 수 없다
  await assert.rejects(send(merchant, 'points_program', { enabled: true, cgma_rate: 5, store_default: 5, verified: true }));
  await assert.rejects(send(admin, 'points_program', { enabled: true, cgma_rate: 11, store_default: 5, verified: true }));
  await assert.rejects(send(other, 'points_store', { store, rate: 5 }));
  await assert.rejects(send(customer, 'points_store', { store, rate: 5 }));
  await send(admin, 'points_program', { enabled: true, cgma_rate: 5, store_default: 5, verified: true });
  await send(merchant, 'points_store', { store, rate: 5 });
  // 새 쿠폰으로 두 번째 거래(같은 쿠폰은 한 사람 한 번)
  const { id: offer2 } = await send(merchant, 'publish', { store, title: '재방문', minimum: 10000, discount: 1000, stock: 5, days: 2 });
  const second = await send(customer, 'reserve', { offer: offer2, gross: 21000, method: '카드' });
  await send(merchant, 'complete', { id: second.id, confirm: true, net: 20000 });
  me = await send(customer, 'read');
  assert.equal(me.points.balance, 2000, '결제액 20,000원의 5%+5%');
  assert.equal(me.points.fromStores, 1000); assert.equal(me.points.fromCgma, 1000);
  const shop = await send(merchant, 'read');
  assert.equal(shop.points.stores[0].rate, 5); assert.equal(shop.points.stores[0].given, 1000);
  assert.equal(shop.points.ledger, undefined, '매장에는 상인회 장부를 보이지 않는다');
  const boss = await send(admin, 'read');
  assert.equal(boss.points.ledger[0].cgma_part, 1000);
  // 환불 기록 → 되돌림, 두 번 되돌리지 않음
  await send(merchant, 'refund', { id: second.id, confirm: true, net: 20000 });
  me = await send(customer, 'read');
  assert.equal(me.points.balance, 0);
  assert.equal(me.points.history.filter(x => x.kind === 'reverse').length, 1);
  // 매장이 참여하지 않으면 상인회 몫만
  await send(merchant, 'points_store', { store, rate: 0 });
  const { id: offer3 } = await send(merchant, 'publish', { store, title: '세 번째', minimum: 10000, discount: 1000, stock: 5, days: 2 });
  const third = await send(customer, 'reserve', { offer: offer3, gross: 11000, method: '현금' });
  await send(merchant, 'complete', { id: third.id, confirm: true, net: 10000 });
  me = await send(customer, 'read');
  assert.equal(me.points.balance, 500); assert.equal(me.points.fromStores, 0);
});

test('적립금 사용(3단계): 상인회분은 어느 매장이나, 매장분은 그 매장만, 결제액의 50%·1년, 환불 시 복원', async () => {
  const { send, order, store } = await fixture();
  const DAY = 86400000, t0 = Date.now();
  // 두 번째 매장(B)
  const mB = { uid: 'store-b2', member: true };
  const { id: storeB } = await send(mB, 'apply', { name: 'B상가' });
  await send(admin, 'approve', { store: storeB, verified: true });
  await send(admin, 'points_program', { enabled: true, cgma_rate: 5, store_default: 5, verified: true });
  await send(merchant, 'points_store', { store, rate: 5 });
  // A상가에서 20,000원 결제 → 상인회 1,000 + A 1,000
  const a1 = await send(customer, 'reserve', order, t0);
  await send(merchant, 'complete', { id: a1.id, confirm: true, net: 27000 }, t0);
  let me = await send(customer, 'read', {}, t0 + 1000);
  assert.equal(me.points.fromCgma, 1350); assert.equal(me.points.fromStores, 1350);
  assert.equal(me.points.storeWallets[0].name, '목포대점');
  // B상가: 상인회분만(1,350), 50% 상한
  const { id: offB } = await send(mB, 'publish', { store: storeB, title: 'B', minimum: 2000, discount: 500, stock: 5, days: 30 }, t0);
  await assert.rejects(send(customer, 'reserve', { offer: offB, gross: 10000, method: '카드', points: 1400 }, t0 + 2000), /1,350원/);
  await assert.rejects(send(customer, 'reserve', { offer: offB, gross: 2500, method: '카드', points: 1100 }, t0 + 2000), /1,000원/, '50% of 2,000');
  const b1 = await send(customer, 'reserve', { offer: offB, gross: 10000, method: '카드', points: 1350 }, t0 + 2000);
  me = await send(customer, 'read', {}, t0 + 3000);
  assert.equal(me.points.fromCgma, 0, '잡아 둔 사용분은 바로 빠진다');
  const sale = (await send(mB, 'read', {}, t0 + 3000)).sales[0];
  assert.equal(sale.points, 1350); assert.equal(sale.points_cgma, 1350);
  await assert.rejects(send(mB, 'complete', { id: b1.id, confirm: true, net: 9500 }, t0 + 4000), '적립금을 뺀 금액으로만 완료');
  await send(mB, 'complete', { id: b1.id, confirm: true, net: 8150 }, t0 + 4000);
  const bOwner = await send(mB, 'read', {}, t0 + 5000);
  assert.equal(bOwner.points.stores[0].cgma_used, 1350, 'B상가가 상인회에서 정산받을 금액');
  const boss = await send(admin, 'read', {}, t0 + 5000);
  assert.equal(boss.points.ledger.find(x => x.name === 'B상가').cgma_used, 1350);
  me = await send(customer, 'read', {}, t0 + 5000);
  assert.equal(me.points.fromCgma, 407, 'B 결제 중 적립금 뺀 8,150원의 상인회 5%만 새로 적립'); assert.equal(me.points.fromStores, 1350);
  // B상가 환불 → 상인회 적립금 복원
  await send(mB, 'refund', { id: b1.id, confirm: true, net: 8150 }, t0 + 6000);
  me = await send(customer, 'read', {}, t0 + 7000);
  assert.equal(me.points.fromCgma, 1350);
  // 1년 뒤: A 적립분은 사라지고, 복원분(새 1년)은 남는다
  me = await send(customer, 'read', {}, t0 + 365 * DAY + 3000);
  assert.equal(me.points.fromStores, 0); assert.equal(me.points.fromCgma, 1350);
});
