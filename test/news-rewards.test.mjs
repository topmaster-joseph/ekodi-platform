import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact } from '../cgma-pass.js';
import { readNews, submitNews, readNewsAdmin, reviewNews } from '../local-news-api.js';

const NOW = Date.parse('2027-01-10T03:00:00Z'), NEXT = Date.parse('2027-02-01T03:00:00Z');
// 청계잇다와 청계패스가 같은 D1을 쓰는 실제 구성을 그대로 흉내 낸다.
function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({ bind: (...v) => st(q, v), run: async () => ({ meta: db.prepare(q).run(...a) }), all: async () => ({ results: db.prepare(q).all(...a) }), first: async () => db.prepare(q).get(...a) ?? null });
  return { prepare: (q) => st(q), batch: async (qs) => { const out = []; for (const q of qs) out.push(await q.run()); return out; } };
}
const admin = { uid: 'admin', email: 'boss@ekodi.kr', manager: true, member: true }, ann = { uid: 'ann', email: 'ann@x.kr' }, bob = { uid: 'bob', email: 'bob@x.kr' };
let seq = 0;
async function world(on = {}) {
  const db = database(); await setup(db);
  const pass = (u, action, b = {}, now = NOW) => transact(db, u, { action, ...b }, now);
  if (on) await pass(admin, 'news_program', { enabled: true, amount: 2000, person: 3, budget: 100000, verified: true, ...on });
  const submit = (event, now = NOW) => { const n = ++seq; const body = { type: 'item', category: 'events', title: '마을 행사 ' + n, summary: '함께해요', link: 'https://example.com/' + n, source: '주민모임', event }; return submitNews(db, new Request('https://ekodi.kr/x', { headers: { 'cf-connecting-ip': '10.0.0.' + n } }), body, now); };
  const publish = async (reward = true, email = admin.email) => { for (const x of (await readNewsAdmin(db)).pending) await reviewNews(db, { type: 'item', id: x.id, state: 'public', reward }, email); };
  return { db, pass, submit, publish };
}
test('처음에는 꺼져 있어 코드도 안내도 나오지 않는다', async () => {
  const { db, submit, pass } = await world(null);
  assert.deepEqual(await submit('2027-01-30'), { ok: true });
  assert.equal((await readNews(db, NOW)).reward, null);
  assert.equal((await pass(ann, 'read')).news.enabled, false);
  await assert.rejects(pass(ann, 'news_reward', { code: 'ABCDE-23456' }), /쉬고/);
  await assert.rejects(pass(ann, 'news_program', { enabled: true, amount: 2000, person: 3, budget: 100000, verified: true }), /담당자/);
  await assert.rejects(pass(admin, 'news_program', { enabled: true, amount: 0, person: 3, budget: 100000, verified: true }), /확인/);
});
test('7일 전 등록만 코드가 나오고, 대상으로 공개된 뒤 한 번만 받는다', async () => {
  const { db, submit, publish, pass } = await world();
  assert.equal((await submit('2027-01-16')).code, undefined);
  const { code } = await submit('2027-01-17');
  assert.match(code, /^[A-Z2-9]{5}-[A-Z2-9]{5}$/);
  await assert.rejects(pass(ann, 'news_reward', { code }), /검토 중/);
  await publish(false);
  await assert.rejects(pass(ann, 'news_reward', { code }), /대상이 아닌/);
  const row = (await readNewsAdmin(db)).recent.find((x) => x.reward); assert.equal(row.reward, 'waiting');
  await reviewNews(db, { type: 'item', id: row.id, state: 'public', reward: true }, admin.email);
  await assert.rejects(pass(admin, 'news_reward', { code }), /직접 검토/);
  await assert.rejects(pass(ann, 'news_reward', { code: 'WRONG-CODE2' }), /다시 확인/);
  await pass(ann, 'news_reward', { code: code.toLowerCase().replace('-', ' ') });
  await assert.rejects(pass(bob, 'news_reward', { code }), /이미 받은/);
  const me = await pass(ann, 'read'); assert.equal(me.points.fromCgma, 2000); assert.equal(me.news.mine.length, 1);
  // 지급한 뒤 소식을 숨겨도 기록은 그대로다.
  await reviewNews(db, { type: 'item', id: row.id, state: 'hidden' }, admin.email);
  assert.equal((await readNewsAdmin(db)).recent.find((x) => x.id === row.id).reward, 'paid');
  assert.equal((await pass(admin, 'read')).news.months[0].amount, 2000);
});
test('숨긴 소식은 받을 수 없다', async () => {
  const { db, submit, publish, pass } = await world(); const { code } = await submit('2027-01-30'); await publish();
  await reviewNews(db, { type: 'item', id: (await readNewsAdmin(db)).recent[0].id, state: 'hidden' }, admin.email);
  await assert.rejects(pass(ann, 'news_reward', { code }), /대상이 아닌/);
});
test('1인 월 건수와 월 총액을 넘지 않고, 남은 코드는 다음 달에 쓴다', async () => {
  const { submit, publish, pass } = await world({ person: 2, budget: 6000 });
  const codes = []; for (let i = 0; i < 5; i++) codes.push((await submit('2027-02-20')).code); await publish();
  await pass(ann, 'news_reward', { code: codes[0] }); await pass(ann, 'news_reward', { code: codes[1] });
  await assert.rejects(pass(ann, 'news_reward', { code: codes[2] }), /2건을 모두/);
  await pass(bob, 'news_reward', { code: codes[2] });
  await assert.rejects(pass(bob, 'news_reward', { code: codes[3] }), /예산이 모두/);
  await pass(ann, 'news_reward', { code: codes[3] }, NEXT);
  assert.equal((await pass(ann, 'read', {}, NEXT)).points.fromCgma, 6000);
});
test('받은 적립금은 정회원 매장에서 쓰이고 상인회 정산 금액으로 남는다', async () => {
  const { submit, publish, pass } = await world(); const shop = { uid: 'shop', member: true };
  const { code } = await submit('2027-01-30'); await publish(); await pass(ann, 'news_reward', { code });
  const { id: store } = await pass(shop, 'apply', { name: '청계분식' }); await pass(admin, 'approve', { store, verified: true });
  const { id: offer } = await pass(shop, 'publish', { store, title: '첫 방문', minimum: 10000, discount: 1000, stock: 5, days: 30 });
  const { id } = await pass(ann, 'reserve', { offer, gross: 10000, method: '카드', points: 2000 });
  await pass(shop, 'complete', { id, confirm: true, net: 7000, approval: '1234' });
  assert.equal((await pass(ann, 'read')).points.fromCgma, 0);
  assert.equal((await pass(admin, 'read')).points.ledger[0].cgma_used, 2000);
});
