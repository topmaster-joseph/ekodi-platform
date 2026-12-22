import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, isPass, routePass } from '../cgma-pass.js';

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
  const send = (u, action, b = {}) => transact(db, u, { action, ...b });
  const { id: store } = await send(merchant, 'apply', { name: '목포대점' });
  await assert.rejects(send({ ...merchant, manager: true }, 'approve', { store, verified: true }));
  await send(admin, 'approve', { store, verified: true });
  const coupon = { store, title: '첫 방문', minimum: 20000, discount: 3000, stock: 1, days: 2 };
  await assert.rejects(send(other, 'publish', coupon));
  const { id: offer } = await send(merchant, 'publish', coupon);
  return { send, store, order: { offer, gross: 30000, method: '이체' } };
}
test('직접 결제와 실제 확인을 분리하고 계정·사업장·금액을 확인한다', async () => {
  const { send, order } = await fixture();
  await assert.rejects(send(customer, 'reserve', { ...order, gross: 1000 }));
  const { id } = await send(customer, 'reserve', order);
  const sale = { id, confirm: true, net: 27000 };
  await assert.rejects(send(merchant, 'complete', sale));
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
    const r=await routePass(new Request(url),{});
    assert.equal(r.status,p==='pass/api'?403:p==='join'?302:200);
    if(p==='pass/app.js')assert.match(r.headers.get('content-type'),/javascript/);
  }
  assert.equal(isPass('/cgma/my/passive'),false);
});
