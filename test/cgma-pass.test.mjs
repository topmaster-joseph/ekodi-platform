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
    if(p==='pass/api')assert.deepEqual(await r.json(),{offers:[],shops:[],stamp:false});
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
  assert.deepEqual(Object.keys(first).sort(),['offers','shops','stamp']); // stamp: 적립 켜짐 여부만(개인정보 없음)
  assert.deepEqual(Object.keys(first.offers[0]).sort(),['audience','discount','expires','id','minimum','name','payer','store','title']);
  assert.deepEqual(Object.keys(first.shops[0]).sort(),['id','name']);
  const t=Date.now();await send(customer,'reserve',order,t);
  assert.equal((await browse(db,t)).offers.length,0);
  assert.equal((await browse(db,t+HOLD_MS+1000)).offers.length,1);
  await send(admin,'suspend',{store,verified:true});
  assert.deepEqual(await browse(db),{offers:[],shops:[],stamp:false});
});

test('적립금(2026-12-30 규칙): 꺼짐으로 시작, 상가가 적립할 때만 상인회도 2.5%, 월 1만 원 상한, 카드 승인번호, 환불 되돌림', async () => {
  const { send, order, store } = await fixture();
  const t0 = Date.now(), DAY = 86400000;
  // 꺼져 있으면 완료해도 적립 없음
  const first = await send(customer, 'reserve', order, t0);
  await send(merchant, 'complete', { id: first.id, confirm: true, net: 27000 }, t0);
  let me = await send(customer, 'read', {}, t0);
  assert.equal(me.points.enabled, false); assert.equal(me.points.balance, 0);
  assert.equal(me.points.cgmaBp, 250); assert.equal(me.points.storeDefaultBp, 250); assert.equal(me.points.totalBp, 500);
  assert.equal(me.points.earnCap, 10000); assert.equal(me.points.storeUseCap, 50000);
  // 권한·검사
  const rule = { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true };
  await assert.rejects(send(merchant, 'points_program', rule));
  await assert.rejects(send(admin, 'points_program', { ...rule, cgma_bp: 300, store_default_bp: 250 }), /5%/);
  await assert.rejects(send(admin, 'points_program', { ...rule, cgma_bp: 260 }), /0.5%/);
  await assert.rejects(send(other, 'points_store', { store, bp: 250 }));
  await send(admin, 'points_program', rule, t0);
  // 상가가 참여하지 않으면(비율 없음) 상인회도 적립하지 않는다
  const pub = async (title, at = t0) => (await send(merchant, 'publish', { store, title, minimum: 1000, discount: 500, stock: 50, days: 30 }, at)).id;
  const r1 = await send(customer, 'reserve', { offer: await pub('a'), gross: 20500, method: '현금' }, t0);
  await send(merchant, 'complete', { id: r1.id, confirm: true, net: 20000 }, t0);
  assert.equal((await send(customer, 'read', {}, t0)).points.balance, 0, '가게 미참여 → 적립 없음');
  await send(merchant, 'points_store', { store, bp: 250 }, t0);
  // 카드: 승인번호 끝 4자리 없으면 완료 불가
  const r2 = await send(customer, 'reserve', { offer: await pub('b'), gross: 20500, method: '카드' }, t0);
  await assert.rejects(send(merchant, 'complete', { id: r2.id, confirm: true, net: 20000 }, t0), /승인번호/);
  await assert.rejects(send(merchant, 'complete', { id: r2.id, confirm: true, net: 20000, approval: '12a4' }, t0), /승인번호/);
  await send(merchant, 'complete', { id: r2.id, confirm: true, net: 20000, approval: '4821' }, t0);
  assert.equal((await send(merchant, 'read', {}, t0)).sales.find(x => x.id === r2.id).approval, '4821');
  me = await send(customer, 'read', {}, t0);
  assert.equal(me.points.fromStores, 500); assert.equal(me.points.fromCgma, 500, '20,000원의 2.5% + 2.5%');
  // 월 상한 1만 원: 큰 결제는 남은 9,000원까지만(비율대로 반반)
  const r3 = await send(customer, 'reserve', { offer: await pub('c'), gross: 400500, method: '현금' }, t0);
  await send(merchant, 'complete', { id: r3.id, confirm: true, net: 400000 }, t0);
  me = await send(customer, 'read', {}, t0);
  assert.equal(me.points.monthEarned, 10000); assert.equal(me.points.balance, 10000);
  assert.equal(me.points.fromCgma, 5000);
  // 같은 달 추가 결제는 적립 없음, 다음 달은 다시 적립
  const r4 = await send(customer, 'reserve', { offer: await pub('d'), gross: 20500, method: '현금' }, t0 + 1000);
  await send(merchant, 'complete', { id: r4.id, confirm: true, net: 20000 }, t0 + 1000);
  assert.equal((await send(customer, 'read', {}, t0 + 2000)).points.balance, 10000);
  // 환불 → 그 거래 적립 되돌림
  await send(merchant, 'refund', { id: r3.id, confirm: true, net: 400000 }, t0 + 3000);
  me = await send(customer, 'read', {}, t0 + 4000);
  assert.equal(me.points.balance, 1000);
  assert.equal(me.points.history.filter(x => x.kind === 'reverse').length, 1);
  const next = t0 + 35 * DAY; // 다음 달
  const r5 = await send(customer, 'reserve', { offer: await pub('e', next), gross: 20500, method: '현금' }, next);
  await send(merchant, 'complete', { id: r5.id, confirm: true, net: 20000 }, next);
  assert.equal((await send(customer, 'read', {}, next)).points.monthEarned, 1000);
});

test('쿠폰 없이 적립만 하는 계산대 QR, 적립금 사용(어디서나/그 가게만), 가게 월 사용 한도 5만 원', async () => {
  const { send, store } = await fixture();
  const t0 = Date.now(), DAY = 86400000;
  const mB = { uid: 'store-b2', member: true };
  const { id: storeB } = await send(mB, 'apply', { name: 'B상가' });
  await send(admin, 'approve', { store: storeB, verified: true });
  // 꺼져 있으면 적립 전용 거래 불가
  await assert.rejects(send(customer, 'stamp', { store, gross: 10000, method: '현금' }, t0), /쉬고/);
  await send(admin, 'points_program', { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true }, t0);
  await send(merchant, 'points_store', { store, bp: 250 }, t0);
  await send(mB, 'points_store', { store: storeB, bp: 250 }, t0);
  // A가게: 쿠폰 없이 40만 원 → 1만 원 적립(상한)
  const s1 = await send(customer, 'stamp', { store, gross: 400000, method: '이체' }, t0);
  const view = await send(customer, 'read', {}, t0);
  assert.equal(view.purchases[0].name.length > 0, true);
  assert.equal(view.offers.some(o => o.title === '적립 전용'), false, '숨은 쿠폰은 쿠폰 목록에 없다');
  assert.equal((await send(merchant, 'read', {}, t0)).coupons.some(o => o.title === '적립 전용'), false);
  await send(merchant, 'complete', { id: s1.id, confirm: true, net: 400000 }, t0);
  let me = await send(customer, 'read', {}, t0);
  assert.equal(me.points.fromCgma, 5000); assert.equal(me.points.fromStores, 5000);
  // B가게: 상인회 적립분만, 결제액 50%까지
  await assert.rejects(send(customer, 'stamp', { store: storeB, gross: 20000, method: '현금', points: 6000 }, t0 + 1000), /5,000원/);
  const s2 = await send(customer, 'stamp', { store: storeB, gross: 20000, method: '현금', points: 5000 }, t0 + 1000);
  assert.equal((await send(mB, 'read', {}, t0 + 1000)).sales[0].points_cgma, 5000);
  await assert.rejects(send(mB, 'complete', { id: s2.id, confirm: true, net: 20000 }, t0 + 2000));
  await send(mB, 'complete', { id: s2.id, confirm: true, net: 15000 }, t0 + 2000);
  me = await send(customer, 'read', {}, t0 + 3000);
  assert.equal(me.points.fromCgma, 0, '이번 달 적립 상한에 이미 닿아 B 결제분은 새로 적립되지 않는다');
  assert.equal((await send(mB, 'read', {}, t0 + 3000)).points.stores[0].cgma_used, 5000);
  assert.equal((await send(admin, 'read', {}, t0 + 3000)).points.ledger.find(x => x.name === 'B상가').cgma_used, 5000);
  // 가게 월 사용 한도: 상인회가 한도를 낮추면 그 이상은 쓸 수 없다
  await send(admin, 'points_program', { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 10000, use_store_month_cap: 6000, verified: true }, t0 + 4000);
  await assert.rejects(send(customer, 'stamp', { store: storeB, gross: 20000, method: '현금', points: 1100 }, t0 + 5000), /1,000원/);
  // A가게는 A 적립분 사용 가능(한도 따로)
  const s3 = await send(customer, 'stamp', { store, gross: 10000, method: '현금', points: 5000 }, t0 + 5000);
  await send(merchant, 'complete', { id: s3.id, confirm: true, net: 5000 }, t0 + 5000);
  me = await send(customer, 'read', {}, t0 + 6000);
  assert.equal(me.points.balance, 0);
  // B 환불 → 상인회 적립금 5,000원 복원(새 1년)
  await send(mB, 'refund', { id: s2.id, confirm: true, net: 15000 }, t0 + 7000);
  assert.equal((await send(customer, 'read', {}, t0 + 8000)).points.fromCgma, 5000);
  assert.equal((await send(customer, 'read', {}, t0 + 365 * DAY + 9000)).points.fromCgma, 0, '1년 뒤 소멸');
});

test('기본 적립 비율은 상인회만, 가게는 참여 여부와 추가 적립(가게 단독, 월 상한 밖)만 (2026-12-31)', async () => {
  const { send, store } = await fixture();
  const t0 = Date.now();
  await send(admin, 'points_program', { enabled: true, cgma_bp: 250, store_default_bp: 250, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true }, t0);
  // 가게는 기본 비율을 바꿀 수 없다: 참여만(어떤 값을 보내도 기본 비율로 적립)
  await send(merchant, 'points_store', { store, join: true }, t0);
  await assert.rejects(send(merchant, 'points_program', { enabled: true, cgma_bp: 0, store_default_bp: 500, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true }, t0));
  // 추가 적립 3%, 10% 초과·0.5% 단위 아님은 거부, 남의 가게 거부
  await assert.rejects(send(merchant, 'points_extra', { store, bp: 1050 }, t0));
  await assert.rejects(send(merchant, 'points_extra', { store, bp: 120 }, t0));
  await assert.rejects(send(other, 'points_extra', { store, bp: 300 }, t0));
  await send(merchant, 'points_extra', { store, bp: 300 }, t0);
  const s1 = await send(customer, 'stamp', { store, gross: 20000, method: '현금' }, t0);
  await send(merchant, 'complete', { id: s1.id, confirm: true, net: 20000 }, t0);
  let me = await send(customer, 'read', {}, t0);
  assert.equal(me.points.fromCgma, 500); assert.equal(me.points.fromStores, 500 + 600, '기본 2.5% + 추가 3%');
  assert.equal(me.points.monthEarned, 1000, '월 상한은 기본 적립만 센다');
  assert.ok(me.points.history.some(x => x.kind === 'bonus'));
  const shop = (await send(merchant, 'read', {}, t0)).points.stores[0];
  assert.equal(shop.extra, 300); assert.equal(shop.given, 1100);
  // 관리자가 기본 비율을 바꾸면 참여 가게 모두에 그대로 적용
  await send(admin, 'points_program', { enabled: true, cgma_bp: 200, store_default_bp: 100, earn_month_cap: 10000, use_store_month_cap: 50000, verified: true }, t0 + 1);
  const s2 = await send(customer, 'stamp', { store, gross: 10000, method: '현금' }, t0 + 2);
  await send(merchant, 'complete', { id: s2.id, confirm: true, net: 10000 }, t0 + 2);
  me = await send(customer, 'read', {}, t0 + 3);
  assert.equal(me.points.fromCgma, 700); assert.equal(me.points.fromStores, 1100 + 100 + 300);
  // 참여를 그만두면 상인회·기본 몫은 없고 추가 적립만
  await send(merchant, 'points_store', { store, join: false }, t0 + 4);
  const s3 = await send(customer, 'stamp', { store, gross: 10000, method: '현금' }, t0 + 5);
  await send(merchant, 'complete', { id: s3.id, confirm: true, net: 10000 }, t0 + 5);
  me = await send(customer, 'read', {}, t0 + 6);
  assert.equal(me.points.fromCgma, 700); assert.equal(me.points.fromStores, 1500 + 300);
  // 환불하면 추가 적립도 되돌린다
  await send(merchant, 'refund', { id: s3.id, confirm: true, net: 10000 }, t0 + 7);
  assert.equal((await send(customer, 'read', {}, t0 + 8)).points.fromStores, 1500);
});
