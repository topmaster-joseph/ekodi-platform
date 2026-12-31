import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setup, transact, routePass, isPass } from '../cgma-pass.js';
import { handlePassAlerts, isPassAlertPath, notifyOrder } from '../cgma-pass-alerts.js';

function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: st(q, a).sync() }), sync: () => db.prepare(q).run(...a), all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) || null });
  return { prepare: (q) => st(q), batch: async (qs) => { db.exec('BEGIN'); try { const r = qs.map((q) => ({ meta: q.sync() })); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
const bucket = () => { const m = new Map(); return { m, put: async (k, v) => { m.set(k, v); }, get: async (k) => (m.has(k) ? { body: m.get(k) } : null), delete: async (k) => { m.delete(k); } }; };
const owner = { uid: 'store-a', member: true }, rival = { uid: 'store-b', member: true }, boss = { uid: 'boss', member: true, manager: true, email: 'boss@x.kr' }, me = { uid: 'guest-1' }, officer = { uid: 'off', email: 'staff@univ.example' };
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');
const sub = (n) => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/' + n, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } });
async function fixture() {
  const db = database(); await setup(db);
  const files = bucket(), sent = [];
  const api = (request) => handlePassAlerts(request, { DB: db }, { send: async (d, m) => { sent.push([d.uid, m]); return d.endpoint.endsWith('gone') ? { ok: false, status: 410 } : { ok: true, status: 201 }; } });
  const env = { CGPASS_PROOF_FILES: files, CONTROL_API: { fetch: api } };
  const send = (u, action, b = {}, now) => transact(db, u, { action, ...b }, now, env);
  const { id: store } = await send(owner, 'apply', { name: '가게A' });
  await send(boss, 'approve', { store, verified: true });
  const { id: offer } = await send(owner, 'publish', { store, title: '할인', minimum: 10000, discount: 1000, stock: 90, days: 30 });
  const buy = async (method, u = me) => {
    const { id } = await send(u, 'reserve', { offer, gross: 20000, method });
    await send(owner, 'complete', { id, confirm: true, net: 19000, approval: '1234' });
    return id;
  };
  const sale = async (id) => (await send(owner, 'read')).sales.find((o) => o.id === id);
  return { db, env, files, sent, send, store, offer, buy, sale, api };
}
test('카드: 영수증 사진은 비공개로 3장까지, 그 매장만 본다', async () => {
  const { send, buy, sale, files } = await fixture();
  const id = await buy('카드');
  await assert.rejects(send(rival, 'proof_photo', { id, image: JPG }));
  await assert.rejects(send(me, 'proof_photo', { id, image: JPG }));
  await assert.rejects(send(owner, 'proof_photo', { id, image: Buffer.from('<svg/>').toString('base64') }), /이미지만/);
  await assert.rejects(send(owner, 'proof_photo', { id, image: 'data:abc' }));
  for (let i = 0; i < 3; i++) await send(owner, 'proof_photo', { id, image: JPG });
  await assert.rejects(send(owner, 'proof_photo', { id, image: JPG }), /3장/);
  assert.equal((await sale(id)).photos, 3);
  const { items } = await send(owner, 'proof_files', { id });
  assert.equal((await send(owner, 'proof_file', { id, file: items[0].id })).image, 'data:image/jpeg;base64,' + JPG);
  for (const u of [me, rival, boss, officer]) await assert.rejects(send(u, 'proof_files', { id }), /권한/);
  assert.equal('photos' in (await send(me, 'read')).purchases[0], false, '손님에게는 증빙을 보이지 않는다');
  await send(owner, 'proof_remove', { id, file: items[0].id });
  assert.equal(files.m.size, 2);
  await assert.rejects(send(owner, 'proof_note', { ids: [id], kind: 'deposit', paid_on: '2026-01-01', amount: 1 }), /현금과 이체/);
});
test('현금: 현금영수증은 거래마다, 통장 입금은 여러 건을 묶어 기록하고 계좌번호는 받지 않는다', async () => {
  const { send, buy, sale } = await fixture();
  const ids = []; for (let i = 0; i < 3; i++) ids.push(await buy('현금', { uid: 'g' + i }));
  const note = { ids, kind: 'deposit', paid_on: '2026-12-01', amount: 57000, memo: '신협 통장' };
  await assert.rejects(send(rival, 'proof_note', note));
  await assert.rejects(send(owner, 'proof_note', { ...note, memo: '신협 131-020-123456' }), /계좌번호/);
  await assert.rejects(send(owner, 'proof_note', { ...note, paid_on: '2999-01-01' }), /날짜/);
  await assert.rejects(send(owner, 'proof_note', { ...note, kind: 'transfer' }));
  await assert.rejects(send(owner, 'proof_note', { ...note, kind: 'receipt', last4: '1234' }), /거래마다/);
  await send(owner, 'proof_note', note);
  const rows = await Promise.all(ids.map(sale));
  assert.equal(new Set(rows.map((o) => o.batch)).size, 1);
  assert.deepEqual([rows[0].proof_kind, rows[0].paid_amount, rows[0].proof_memo], ['deposit', 57000, '신협 통장']);
  await send(owner, 'proof_note', { ids: [ids[0]], kind: 'receipt', paid_on: '2026-12-01', amount: 19000, last4: '9876' });
  assert.equal((await sale(ids[0])).last4, '9876');
  await send(owner, 'proof_unnote', { id: ids[1] });
  assert.equal((await sale(ids[1])).proof_kind, null);
});
test('결제수단 바로잡기: 카드로 바꾸면 승인번호가 필요하고 맞지 않는 입금 기록은 지운다', async () => {
  const { db, send, buy, sale } = await fixture();
  const id = await buy('현금');
  await send(owner, 'proof_note', { ids: [id], kind: 'deposit', paid_on: '2026-12-01', amount: 19000 });
  await assert.rejects(send(owner, 'method', { id, method: '카드' }), /승인번호/);
  await assert.rejects(send(rival, 'method', { id, method: '이체' }));
  await send(owner, 'method', { id, method: '카드', approval: '4321' });
  const o = await sale(id);
  assert.deepEqual([o.method, o.approval, o.proof_kind], ['카드', '4321', null]);
  assert.equal((await db.prepare("SELECT count(*) n FROM cp_log WHERE state='method:현금>카드'").first()).n, 1);
});
test('지원 쿠폰 증빙은 담당자가 보고, 지급이 끝나면 바꿀 수 없다', async () => {
  const { send, store } = await fixture();
  const { id: fund } = await send(boss, 'fund', { kind: 'agency', officer: officer.email, payer: '시험대', title: '지원', basis: '협약', minimum: 20000, discount: 5000, support: 3000, per_person: 1, stock: 10, budget: 90000, days: 30, verified: true });
  await send(officer, 'fund_terms', { id: fund, pay_when: '매월', pay_proof: '영수증', verified: true });
  await send(boss, 'fund_start', { id: fund, verified: true }); await send(owner, 'join', { fund, store, confirm: true });
  const offer = (await send(me, 'read')).offers.find((o) => o.payer).id, { id } = await send(me, 'reserve', { offer, gross: 20000, method: '카드' });
  await send(me, 'report', { id }); await send(owner, 'complete', { id, confirm: true, net: 15000, approval: '1234' });
  await send(owner, 'proof_photo', { id, image: JPG });
  assert.equal((await send(officer, 'proof_files', { id })).items.length, 1);
  assert.equal((await send(boss, 'proof_files', { id })).items.length, 1);
  await assert.rejects(send({ uid: 'x', email: 'other@univ.example' }, 'proof_files', { id }));
  await send(boss, 'settle', { fund, until: Date.now() + 1000, verified: true });
  const [t] = (await send(owner, 'read')).settlements;
  assert.deepEqual([t.pays, t.proofs], [1, 1]);
  const { rows } = await send(boss, 'statement', { id: t.id });
  assert.deepEqual([rows[0].photos, rows[0].approval], [1, '1234']);
  await send(boss, 'pay', { id: t.id, amount: 3000, memo: '이체', verified: true });
  await assert.rejects(send(owner, 'proof_remove', { id, file: 'aaaa' }), /지급이 끝난/);
  await assert.rejects(send(owner, 'method', { id, method: '현금' }), /지급이 끝난/);
});
test('알림: 매장과 손님에게 실제 상태로, 같은 일은 한 번만, 만료된 기기는 지운다', async () => {
  const { db, env, sent, send, offer } = await fixture();
  await assert.rejects(send(me, 'push_on', { subscription: { endpoint: 'https://evil.example/x', keys: {} } }));
  await send(owner, 'push_on', { subscription: sub('shop') }); await send(me, 'push_on', { subscription: sub('guest') });
  const { id } = await send(me, 'reserve', { offer, gross: 20000, method: '카드' });
  await notifyOrder(env, id); await notifyOrder(env, id);
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0][0], sent[0][1].targetPath], ['store-a', '/cgma/my/sales']);
  assert.match(sent[0][1].title, /가게A.*수납 확인/); assert.match(sent[0][1].body, /19,000원 · 카드/);
  await send(owner, 'complete', { id, confirm: true, net: 19000, approval: '1234' }); await notifyOrder(env, id);
  assert.equal(sent.at(-1)[0], 'guest-1');
  await send(me, 'refund_ask', { id }); await notifyOrder(env, id);
  assert.match(sent.at(-1)[1].title, /취소·환불 요청/);
  await send(owner, 'refund_decline', { id, note: '드신 음식', confirm: true }); await notifyOrder(env, id);
  await send(me, 'refund_ask', { id }); await notifyOrder(env, id);
  assert.equal(sent.length, 5, '다시 요청하면 다시 알린다');
  await send(owner, 'refund', { id, confirm: true, net: 19000 }); await notifyOrder(env, id);
  assert.match(sent.at(-1)[1].title, /거래 취소/);
  // 이체는 손님이 이체했다고 알린 뒤에만, 손님이 스스로 취소한 것은 알리지 않는다
  const n = sent.length, t = await send(me, 'reserve', { offer, gross: 20000, method: '이체' }); await notifyOrder(env, t.id);
  await send(me, 'release', { id: t.id }); await notifyOrder(env, t.id);
  assert.equal(sent.length, n);
  await send(owner, 'push_on', { subscription: sub('gone') });
  const u = await send(me, 'reserve', { offer, gross: 20000, method: '현금' }); await notifyOrder(env, u.id);
  assert.equal((await db.prepare("SELECT count(*) n FROM cp_push_devices WHERE uid='store-a'").first()).n, 1);
  for (const [, m] of sent) assert.doesNotMatch(JSON.stringify(m), /guest-1|store-a/);
});
test('알림 시험은 본인 기기에 한 번, 밖에서 부르면 보내지 않는다', async () => {
  const { sent, send, api } = await fixture();
  await send(owner, 'push_on', { subscription: sub('shop') });
  await assert.rejects(send(rival, 'push_test', { endpoint: sub('shop').endpoint }));
  await send(owner, 'push_test', { endpoint: sub('shop').endpoint });
  assert.equal(sent.length, 1);
  await assert.rejects(send(owner, 'push_test', { endpoint: sub('shop').endpoint }));
  const call = (path, body) => api(new Request('https://ekodi.kr/api/cgpass' + path, { method: 'POST', body: JSON.stringify(body) }));
  assert.equal((await call('/test', { endpoint: sub('shop').endpoint, at: Date.now() })).status, 404);
  assert.equal((await call('/notify', { id: '../x' })).status, 400);
  assert.equal((await call('/notify', { id: crypto.randomUUID() })).status, 404);
  assert.equal((await call('/devices', {})).status, 404);
  assert.equal(sent.length, 1);
});
test('화면과 배포 연결', async () => {
  const js = await (await routePass(new Request('https://ekodi.kr/cgma/my/pass/app.js'), {})).text();
  assert.doesNotThrow(() => new Function(js));
  assert.ok(isPass('/cgma/my/pass/app.webmanifest'));
  const m = await routePass(new Request('https://ekodi.kr/cgma/my/pass/app.webmanifest'), {});
  assert.equal((await m.json()).display, 'standalone');
  assert.ok(isPassAlertPath('/api/cgpass/notify')); assert.ok(!isPassAlertPath('/api/cgpassage'));
  const read = (f) => readFile(new URL('../' + f, import.meta.url), 'utf8');
  assert.match(await read('customer-entry-worker.js'), /handlePassAlerts\(request, env\)/);
  assert.match(await read('wrangler.site.toml'), /CGPASS_PROOF_FILES/);
  assert.equal((await read('.github/workflows/deploy-control-api.yml')).split("'cgma-pass-alerts.js'").length, 3);
  assert.match(await read('scripts/converge-orchestrated-pr-merge.mjs'), /'cgma-pass-alerts\.js'/);
});
test('설치 안내는 아이폰에만: 안드로이드와 PC에는 앱 정보를 주지 않는다', async () => {
  const page = async (ua) => (await routePass(new Request('https://ekodi.kr/cgma/my/sales', { headers: { 'user-agent': ua } }), {})).text();
  assert.match(await page('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari'), /rel="manifest"/);
  for (const ua of ['Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile', 'Mozilla/5.0 (Windows NT 10.0) Chrome/140', '']) assert.doesNotMatch(await page(ua), /rel="manifest"/);
});
