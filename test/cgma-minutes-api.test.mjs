// 청계면상인회 회의록: 임원 공동 작성 → 검토요청 → 회장 승인 → 정회원에게 결정 사항만 일자별 공개.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleCgmaMinutes, memberProjection, normalizeMinutesInput } from '../cgma-minutes-api.js';

function d1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (source, args = []) => ({
    bind:(...values) => stmt(source, values),
    async run() { const x = sql.prepare(source).run(...args); return { success:true, meta:{ changes:Number(x.changes || 0) } }; },
    async first() { return sql.prepare(source).get(...args) || null; },
    async all() { return { results:sql.prepare(source).all(...args) }; },
  });
  return { sql, prepare:source => stmt(source), async batch(list) { sql.exec('BEGIN'); try { const out = []; for (const s of list) out.push(await s.run()); sql.exec('COMMIT'); return out; } catch (e) { sql.exec('ROLLBACK'); throw e; } } };
}
const SESSIONS = {
  chair:{ email:'chair@x.kr', officer:true, approver:true },
  officer:{ email:'officer@x.kr', officer:true, approver:false },
  member:{ email:'member@x.kr', officer:false, approver:false },
};
function api(env) {
  let tick = 0;
  return async (who, method, path, body) => {
    const response = await handleCgmaMinutes(new Request(`https://ekodi.kr/api/control/storage/google/cgma-minutes${path}`, { method, headers:{ authorization:'Bearer t', 'content-type':'application/json' }, body:body ? JSON.stringify(body) : undefined }), env, {
      base:'/api/control/storage/google', json:(data, status = 200) => Response.json(data, { status }),
      session:async () => (SESSIONS[who] ? { session:SESSIONS[who] } : { response:Response.json({}, { status:401 }) }),
      now:() => new Date(Date.UTC(2026, 11, 23, 0, 0, tick++)).toISOString(),
    });
    return { status:response.status, data:await response.json() };
  };
}
const doc = { meetingDate:'2026-12-22', kind:'임원회의', title:'12월 임원회의', summary:'정기총회 후속 논의', body:'1. 기념품 전달 확인\n2. 2027 일정', attendees:'회장, 총무, 사무국장',
  decisions:[{ text:'2027년 상반기 정기모임은 4월에 연다', status:'agreed' }, { text:'골목축제 날짜', status:'deferred' }] };

test('임원이 함께 작성하고, 회장 승인 뒤에만 정회원에게 결정 사항이 공개된다', async () => {
  const env = { DB:d1() }, call = api(env);
  assert.equal((await call('member', 'POST', '', doc)).status, 403, '정회원은 작성 불가');
  const created = await call('officer', 'POST', '', doc);
  assert.equal(created.status, 201);
  const { id, version } = created.data.item;
  assert.deepEqual((await call('member', 'GET', '/published')).data.items, [], '작성중은 비공개');

  // 다른 임원(회장)도 같은 회의록을 고친다(공동 작성), 오래된 version 은 거절.
  const edited = await call('chair', 'PUT', `/${id}`, { ...doc, version, summary:'정기총회 후속 논의(보완)' });
  assert.equal(edited.status, 200); assert.equal(edited.data.item.revision, 2);
  assert.equal((await call('officer', 'PUT', `/${id}`, { ...doc, version })).status, 409, 'stale version');

  let item = edited.data.item;
  assert.equal((await call('officer', 'POST', `/${id}/approve`, { version:item.version, revision:item.revision })).status, 403, '임원은 승인 불가');
  item = (await call('officer', 'POST', `/${id}/review`, { version:item.version })).data.item;
  assert.equal(item.state, 'review');
  const approved = await call('chair', 'POST', `/${id}/approve`, { version:item.version, revision:item.revision });
  assert.equal(approved.status, 200); assert.equal(approved.data.item.state, 'approved');

  const pub = (await call('member', 'GET', '/published')).data.items;
  assert.equal(pub.length, 1);
  assert.deepEqual(pub[0].decisions, ['2027년 상반기 정기모임은 4월에 연다'], '결정(agreed)만');
  assert.equal(pub[0].meetingDate, '2026-12-22');
  assert.equal(pub[0].body, undefined, '회의 본문은 정회원에게 보내지 않는다');
  assert.equal(pub[0].attendees, undefined);
  assert.equal((await call('member', 'GET', '')).status, 403, '정회원은 작성중 목록 불가');
  assert.equal((await call(null, 'GET', '/published')).status, 401);
  assert.equal((await call('officer', 'DELETE', `/${id}?version=${approved.data.item.version}`)).status, 409, '공개된 회의록은 삭제 불가');
});

test('정정 중에도 직전 승인본이 공개되고, 재승인하면 새 승인본으로 바뀐다', async () => {
  const env = { DB:d1() }, call = api(env);
  let item = (await call('officer', 'POST', '', doc)).data.item;
  item = (await call('officer', 'POST', `/${item.id}/review`, { version:item.version })).data.item;
  item = (await call('chair', 'POST', `/${item.id}/approve`, { version:item.version, revision:item.revision })).data.item;
  assert.equal((await call('officer', 'PUT', `/${item.id}`, { ...doc, version:item.version })).status, 409, '승인본은 정정 전 수정 불가');
  item = (await call('chair', 'POST', `/${item.id}/amend`, { version:item.version })).data.item;
  item = (await call('officer', 'PUT', `/${item.id}`, { ...doc, version:item.version, decisions:[{ text:'상반기 정기모임은 5월로 변경', status:'agreed' }] })).data.item;
  assert.deepEqual((await call('member', 'GET', '/published')).data.items[0].decisions, ['2027년 상반기 정기모임은 4월에 연다'], '정정 중에는 직전 승인본');
  item = (await call('officer', 'POST', `/${item.id}/review`, { version:item.version })).data.item;
  item = (await call('chair', 'POST', `/${item.id}/approve`, { version:item.version, revision:item.revision })).data.item;
  assert.deepEqual((await call('member', 'GET', '/published')).data.items[0].decisions, ['상반기 정기모임은 5월로 변경']);
  const rev = env.DB.sql.prepare('SELECT count(*) AS n FROM cgma_minutes_revisions').get().n;
  assert.ok(rev >= 1, '이전 본문 이력 보존');
});

test('일자별 내림차순 공개, 작성중 삭제, 입력 검증', async () => {
  const env = { DB:d1() }, call = api(env);
  for (const date of ['2026-10-01', '2026-12-17']) {
    let item = (await call('officer', 'POST', '', { ...doc, meetingDate:date })).data.item;
    item = (await call('officer', 'POST', `/${item.id}/review`, { version:item.version })).data.item;
    await call('chair', 'POST', `/${item.id}/approve`, { version:item.version, revision:item.revision });
  }
  const draft = (await call('officer', 'POST', '', { ...doc, meetingDate:'2026-12-30' })).data.item;
  assert.deepEqual((await call('member', 'GET', '/published')).data.items.map(i => i.meetingDate), ['2026-12-17', '2026-10-01']);
  assert.equal((await call('officer', 'DELETE', `/${draft.id}?version=${draft.version}`)).status, 200);
  assert.equal(env.DB.sql.prepare("SELECT count(*) AS n FROM cgma_minutes_audit WHERE action='deleted'").get().n, 1);
  assert.equal((await call('officer', 'POST', '', { ...doc, meetingDate:'2026-13-01' })).status, 400);
  assert.throws(() => normalizeMinutesInput({ meetingDate:'2026-12-01', title:'' }), /제목/);
  assert.equal(memberProjection({ approved_json:null }), null);
});

test('2026-12-23: 회장은 작성중에서 바로 승인·공개, 임원은 검토요청 뒤 회장 승인으로만 공개', async () => {
  const env = { DB:d1() }, call = api(env);
  const mine = (await call('chair', 'POST', '', doc)).data.item;
  const ok = await call('chair', 'POST', `/${mine.id}/approve`, { version:mine.version, revision:mine.revision });
  assert.equal(ok.status, 200); assert.equal(ok.data.item.state, 'approved');
  const theirs = (await call('officer', 'POST', '', { ...doc, meetingDate:'2026-12-20' })).data.item;
  assert.equal((await call('officer', 'POST', `/${theirs.id}/approve`, { version:theirs.version, revision:theirs.revision })).status, 403);
  assert.equal((await call('member', 'GET', '/published')).data.items.length, 1, '임원 작성분은 승인 전 비공개');
  const reviewed = (await call('officer', 'POST', `/${theirs.id}/review`, { version:theirs.version })).data.item;
  await call('chair', 'POST', `/${theirs.id}/approve`, { version:reviewed.version, revision:reviewed.revision });
  assert.deepEqual((await call('member', 'GET', '/published')).data.items.map(i => i.meetingDate), ['2026-12-22', '2026-12-20']);
  const empty = (await call('chair', 'POST', '', { meetingDate:'2026-12-01', title:'빈 회의록' })).data.item;
  assert.equal((await call('chair', 'POST', `/${empty.id}/approve`, { version:empty.version, revision:empty.revision })).status, 400, '빈 회의록은 공개 안 함');
});
