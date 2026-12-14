import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSnapshot, attachLawFacts } from '../scripts/policy-contents-snapshot.mjs';
import { CONTENTS_SNAPSHOT_SCHEMA } from '../ekodi-policy-route.js';

const DETAIL = { ok: true, id: '148977478', url: 'https://www.korea.kr/briefing/stateCouncilView.do?newsId=148977478', fetchedAt: '2026-12-13T06:24:36.600Z', title: '제52회 국무회의 브리핑', date: '2026-12-08', summary: '', reports: [{ title: '그냥드림 1주년 추진성과 보고', ministry: '복지부' }], agenda: ['농지법 시행령 일부개정령안', '선박의 입항 및 출항 등에 관한 법률 일부개정법률안'] };
const LIST = { items: [{ kind: 'briefing', id: '148977478' }, { kind: 'briefing', id: '148976917' }] };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });
const FACTS = { ok: true, latest: { collectedAt: '2026-12-15T01:00:00.000Z', status: 'ok', laws: [{ name: '농지법 시행령', kind: '대통령령', ministry: '농림축산식품부', promulgatedDate: '2025-12-30', effectiveDate: '2026-06-01' }] }, lastAttempt: { status: 'ok', receivedAt: '2026-12-15T01:00:01.000Z' } };

function fakeFetch({ failItem = null, facts = FACTS, factsStatus = 200 } = {}) {
  const calls = [];
  const f = async url => {
    const u = new URL(String(url)); calls.push(u);
    if (u.pathname === '/cabinet/api/list') return json(LIST);
    if (u.pathname === '/cabinet/api/item') return u.searchParams.get('id') === failItem ? json({ ok: false }, 502) : json({ ...DETAIL, id: u.searchParams.get('id') });
    if (u.pathname === '/api/control/policy/law-facts') return json(facts, factsStatus);
    throw new Error('unexpected ' + u);
  };
  f.calls = calls; return f;
}

test('complete collection attaches relayed law facts and never calls law.go.kr directly', async () => {
  const f = fakeFetch();
  const s = await buildSnapshot({ fetchImpl: f, pace: 1 });
  assert.equal(s.schema, CONTENTS_SNAPSHOT_SCHEMA);
  assert.equal(s.status, 'source_loaded'); assert.equal(s.rounds, 2);
  assert.equal(s.lawApi.status, 'relay_ok'); assert.equal(s.lawApi.matched, 1);
  const farm = s.items.find(it => it.title.startsWith('농지법'));
  assert.equal(farm.law.effectiveDate, '2026-06-01');
  assert.equal(farm.law.detailUrl, 'https://www.law.go.kr/' + encodeURIComponent('법령') + '/' + encodeURIComponent('농지법 시행령'));
  assert.ok(!f.calls.some(u => u.hostname.endsWith('law.go.kr')));
});

test('a round that keeps failing makes the snapshot partial (the workflow will not publish it)', async () => {
  const s = await buildSnapshot({ fetchImpl: fakeFetch({ failItem: '148976917' }), pace: 1 });
  assert.equal(s.status, 'partial'); assert.deepEqual(s.failedRounds, ['148976917']);
});

test('no relayed facts or an unavailable endpoint degrades to plain law search links', async () => {
  const none = await buildSnapshot({ fetchImpl: fakeFetch({ facts: { ok: true, latest: null, lastAttempt: { status: 'rejected', message: '사용자 정보 검증에 실패하였습니다.' } } }), pace: 1 });
  assert.equal(none.status, 'source_loaded'); assert.equal(none.lawApi.status, 'relay_rejected'); assert.match(none.lawApi.message, /검증/);
  assert.ok(none.items.every(it => !it.law));
  const down = await buildSnapshot({ fetchImpl: fakeFetch({ factsStatus: 503 }), pace: 1 });
  assert.equal(down.status, 'source_loaded'); assert.equal(down.lawApi.status, 'relay_unavailable');
});

test('attachLawFacts matches by exact law name only', () => {
  const items = [{ title: '농지법 시행규칙 일부개정령안', lawName: '농지법 시행규칙', lawSearchUrl: 'x' }];
  const r = attachLawFacts(items, FACTS);
  assert.equal(r.matched, 0); assert.equal(items[0].law, undefined);
});
