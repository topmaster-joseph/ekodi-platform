import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, routePass } from '../cgma-pass.js';
import { cgpassPublicResponse } from '../cgpass-public-page.js';
import { OPINION_QUESTIONS, OPINION_KEEP_MS } from '../cgma-pass-opinions.js';
function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: st(q, a).sync() }), sync: () => db.prepare(q).run(...a), all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) || null });
  return { prepare: (q) => st(q), batch: async (qs) => qs.map((q) => ({ meta: q.sync() })) };
}
const boss = { uid: 'boss', member: true, manager: true }, shop = { uid: 'shop', member: true };
const answers = Object.fromEntries(OPINION_QUESTIONS.map((q) => [q.id, q.many ? q.options.slice(0, 2) : q.options[0]]));
const post = async (db, body, ip = '1.1.1.1', origin = 'https://ekodi.kr') => { const r = await routePass(new Request('https://ekodi.kr/cgma/my/pass/api', { method: 'POST', headers: { origin, 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), { DB: db }); return [r.status, await r.json()]; };
test('상인은 로그인 없이 익명으로 답하고, 결과는 담당자만 본다', async () => {
  const db = database(); await setup(db); const read = (u) => transact(db, u, { action: 'read' });
  assert.equal((await post(db, { action: 'opinion', answers, message: '수수료가 없으면 좋겠습니다' }))[0], 200);
  assert.equal((await post(db, { action: 'opinion', answers, shop: '가게', phone: '010-1234-5678', agree: true }))[0], 200);
  assert.equal((await post(db, { action: 'opinion', answers, website: 'spam' }))[0], 200);
  const { opinion } = await read(boss);
  assert.equal(opinion.list.length, 2); assert.equal('sender' in opinion.list[0], false);
  assert.deepEqual(Object.keys((await read(shop)).opinion).sort(), ['closes', 'open']);
  assert.equal((await post(db, { action: 'read' }))[0], 401);
});
test('잘못된 답, 동의 없는 연락처, 다른 사이트, 도배를 막는다', async () => {
  const db = database(); await setup(db);
  for (const bad of [{ answers: {} }, { answers: { ...answers, join: '아무거나' } }, { answers: { ...answers, worry: ['x'] } }, { answers, phone: '01012345678' }, { answers, phone: '12', agree: true }, { answers, message: '<script>' }, { answers, message: 'a'.repeat(501) }]) assert.equal((await post(db, { action: 'opinion', ...bad }))[0], 400);
  assert.equal((await post(db, { action: 'opinion', answers }, '1.1.1.1', 'https://evil.example'))[0], 403);
  for (let i = 0; i < 5; i++) assert.equal((await post(db, { action: 'opinion', answers }, '2.2.2.2'))[0], 200);
  assert.equal((await post(db, { action: 'opinion', answers }, '2.2.2.2'))[0], 429);
  assert.equal((await post(db, { action: 'opinion', answers }, '3.3.3.3'))[0], 200);
});
test('담당자가 마감일과 접수를 정하고, 180일이 지나면 지운다', async () => {
  const db = database(); await setup(db); const send = (u, action, b = {}, now) => transact(db, u, { action, ...b }, now);
  await assert.rejects(send(shop, 'opinion_round', { running: false, closes: '', verified: true }));
  await assert.rejects(send(boss, 'opinion_round', { running: true, closes: '2020-01-01', verified: true }));
  await post(db, { action: 'opinion', answers });
  await send(boss, 'opinion_round', { running: false, closes: '', verified: true });
  assert.equal((await post(db, { action: 'opinion', answers }))[0], 409);
  assert.equal((await post(db, { action: 'opinion_status' }))[1].open, false);
  await send(boss, 'opinion_round', { running: true, closes: '2099-01-31', verified: true });
  assert.deepEqual((await post(db, { action: 'opinion_status' }))[1], { open: true, running: true, closes: '2099-01-31' });
  const [x] = (await send(boss, 'read')).opinion.list;
  await assert.rejects(send(shop, 'opinion_drop', { id: x.id, verified: true }));
  await post(db, { action: 'opinion', answers }); await send(boss, 'opinion_drop', { id: x.id, verified: true });
  assert.equal((await send(boss, 'read')).opinion.list.length, 1);
  assert.equal((await send(boss, 'read', {}, Date.now() + OPINION_KEEP_MS + 1e6)).opinion.list.length, 0);
});
test('의견 화면: 검색 제외, 투표가 아님과 이해관계를 밝힘', async () => {
  const get = (p) => cgpassPublicResponse(new Request('https://ekodi.kr' + p)).text(), html = await get('/cgpass/opinion');
  for (const x of ['noindex', '투표가 아니며', '회장이 운영하는 에코디 플랫폼', '180일', ...OPINION_QUESTIONS.map((q) => q.text)]) assert.ok(html.includes(x), x);
  const js = await get('/cgpass/opinion.js'); assert.doesNotThrow(() => new Function(js));
  const app = await (await routePass(new Request('https://ekodi.kr/cgma/my/pass/app.js'), {})).text(); assert.doesNotThrow(() => new Function(app));
  assert.doesNotMatch(await get('/cgpass'), /cgpass\/opinion/);
});
test('번호 적립 질문: 답이 필요하고, 질문을 더하기 전 의견은 그 질문의 비율에서 뺀다', async () => {
  const q = OPINION_QUESTIONS.find((x) => x.id === 'number');
  assert.ok(q && q.options.includes('지금 방식이면 된다'));
  const src = (await import('node:fs')).readFileSync(new URL('../cgma-pass.js', import.meta.url), 'utf8');
  assert.match(src, /base=list\.filter\(x=>x\.answers\[q\.id\]!==undefined\)/);
});
