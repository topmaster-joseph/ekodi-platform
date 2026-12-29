import { DatabaseSync } from 'node:sqlite';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, transact, isPass } from '../cgma-pass.js';
import { KEEP_MS } from '../cgma-pass-sponsors.js';
import { cgpassPublicResponse } from '../cgpass-public-page.js';

function database() {
  const db = new DatabaseSync(':memory:');
  const st = (q, a = []) => ({
    bind: (...v) => st(q, v),
    run: async () => ({ meta: db.prepare(q).run(...a) }),
    all: async () => ({ results: db.prepare(q).all(...a) }),
  });
  return { prepare: (q) => st(q), batch: async (qs) => { const r = []; for (const q of qs) r.push(await q.run()); return r; } };
}
const boss = { uid: 'boss', member: true, manager: true };
const donor = { uid: 'd1', email: 'staff@univ.example' }, other = { uid: 'd2', email: 'x@y.example' };
const form = { org: '시험대학교', person: '김시험', phone: '061-450-0000', kind: '공공기관·대학', area: '청계패스 할인쿠폰', budget: 500000, audience: '학생', message: '함께하고 싶습니다', agree: true };
async function fixture() {
  const db = database();
  await setup(db);
  return (u, action, b = {}, now) => transact(db, u, { action, ...b }, now);
}

test('신청은 확인된 이메일과 동의가 있어야 하고, 신청자 본인과 담당자에게만 보인다', async () => {
  const send = await fixture();
  await assert.rejects(send({ uid: 'a' }, 'sponsor', form), /이메일이 확인된/);
  await assert.rejects(send(donor, 'sponsor', { ...form, agree: false }), /동의/);
  await assert.rejects(send(donor, 'sponsor', { ...form, budget: -1 }));
  await assert.rejects(send(donor, 'sponsor', { ...form, area: '기부' }));
  await assert.rejects(send(donor, 'sponsor', { ...form, message: '<b>' }), /기호/);
  await assert.rejects(send(donor, 'sponsor', { ...form, phone: '123' }), /전화번호/);
  await send(donor, 'sponsor', form);
  const mine = await send(donor, 'read'), theirs = await send(other, 'read'), manager = await send(boss, 'read');
  assert.equal(mine.mySponsors.length, 1);
  assert.equal(mine.sponsors.length, 0);
  assert.equal(JSON.stringify(theirs).includes('시험대학교'), false);
  assert.equal(manager.sponsors[0].email, donor.email);
  assert.equal(manager.sponsors[0].phone, '0614500000');
});
test('검토 중인 신청은 한 사람에 3건까지다', async () => {
  const send = await fixture();
  for (let i = 0; i < 3; i++) await send(donor, 'sponsor', form);
  await assert.rejects(send(donor, 'sponsor', form), /3건/);
});
test('답변은 담당자만 남기고, 거두면 내용이 지워지며, 거절한 신청은 6개월 뒤 지워진다', async () => {
  const send = await fixture(), t = 1.8e12;
  const { id } = await send(donor, 'sponsor', form, t);
  await assert.rejects(send(other, 'sponsor_reply', { id, state: 'declined', note: '아니오', verified: true }), /담당자/);
  await assert.rejects(send(other, 'sponsor_cancel', { id }));
  await assert.rejects(send(boss, 'sponsor_reply', { id, state: 'accepted', note: '예', verified: true }));
  await send(boss, 'sponsor_reply', { id, state: 'talking', note: '상의해요', verified: true }, t);
  assert.equal((await send(donor, 'read')).mySponsors[0].note, '상의해요');
  await send(donor, 'sponsor_cancel', { id });
  assert.equal((await send(boss, 'read')).sponsors.length, 0);
  const second = await send(donor, 'sponsor', form, t);
  await send(boss, 'sponsor_reply', { id: second.id, state: 'declined', note: '이번에는 어렵습니다', verified: true }, t);
  assert.equal((await send(boss, 'read', {}, t + KEEP_MS - 1)).sponsors.length, 1);
  assert.equal((await send(boss, 'read', {}, t + KEEP_MS + 1)).sponsors.length, 0);
  assert.equal((await send(donor, 'read', {}, t + KEEP_MS + 1)).mySponsors.length, 0);
});
test('지원사업으로 등록하면 신청이 이어지고 신청자가 기관 담당자가 된다', async () => {
  const send = await fixture();
  const { id } = await send(donor, 'sponsor', form);
  const fund = { kind: 'agency', officer: donor.email, payer: '시험대학교', title: '개강 할인', basis: '신청', minimum: 20000, discount: 5000, support: 5000, per_person: 1, stock: 10, budget: 500000, days: 30, audience: '', domains: '', request: id, verified: true };
  await assert.rejects(send(donor, 'fund', fund));
  assert.equal((await send(donor, 'read')).mySponsors[0].state, 'new');
  await send(boss, 'fund', fund);
  const d = await send(donor, 'read');
  assert.equal(d.mySponsors[0].state, 'accepted');
  assert.equal(d.funds.length, 1);
  await assert.rejects(send(donor, 'sponsor_cancel', { id }));
});
test('공개 제안서는 돈을 받지 않는다고 밝히고 신청 화면으로 이어진다', async () => {
  const get = (p, m = 'GET') => cgpassPublicResponse(new Request('https://ekodi.kr' + p, { method: m }));
  const html = await get('/cgpass/sponsor').text();
  for (const x of ['신청 단계에서는 돈을 받지 않습니다', '기부금영수증은 발급되지 않습니다', '회장이 운영하는 에코디 플랫폼', '/cgma/my/pass/sponsor']) assert.ok(html.includes(x), x);
  assert.doesNotMatch(html, /계좌|noindex/);
  assert.match(get('/cgpass/sponsor.js').headers.get('content-type'), /javascript/);
  for (const p of ['/cgpass/admin', '/cgpass/other']) assert.equal(get(p), null, p);
  assert.equal(get('/cgpass', 'POST'), null);
  assert.ok(isPass('/cgma/my/pass/sponsor'));
  assert.match(await readFile('prototypes/cgma-my.js', 'utf8'), /'sales','history','offers','sponsor'/);
});
