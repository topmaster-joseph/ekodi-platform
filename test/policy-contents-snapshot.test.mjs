import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSnapshot, normalizeLawSearch } from '../scripts/policy-contents-snapshot.mjs';
import { CONTENTS_SNAPSHOT_SCHEMA } from '../ekodi-policy-route.js';

const DETAIL = { ok: true, id: '148977478', url: 'https://www.korea.kr/briefing/stateCouncilView.do?newsId=148977478', fetchedAt: '2026-12-13T06:24:36.600Z', title: '제52회 국무회의 브리핑', date: '2026-12-08', summary: '', reports: [{ title: '그냥드림 1주년 추진성과 보고', ministry: '복지부' }], agenda: ['농지법 시행령 일부개정령안', '선박의 입항 및 출항 등에 관한 법률 일부개정법률안'] };
const LIST = { items: [{ kind: 'briefing', id: '148977478' }, { kind: 'briefing', id: '148976917' }] };
const json = (v, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json' } });

function fakeFetch({ failItem = null, law = null, lawStatus = 200 } = {}) {
  const calls = [];
  const f = async url => {
    const u = new URL(String(url)); calls.push(u);
    if (u.pathname === '/cabinet/api/list') return json(LIST);
    if (u.pathname === '/cabinet/api/item') return u.searchParams.get('id') === failItem ? json({ ok: false }, 502) : json({ ...DETAIL, id: u.searchParams.get('id') });
    if (u.hostname === 'www.law.go.kr') { f.lawHeaders = f.lawHeaders || []; return law ? json(law(u.searchParams.get('query')), lawStatus) : json({}, lawStatus); }
    throw new Error('unexpected ' + u);
  };
  f.calls = calls; return f;
}

test('complete collection is marked source_loaded; law API stays off without OC', async () => {
  const f = fakeFetch();
  const s = await buildSnapshot({ fetchImpl: f, oc: '', pace: 1 });
  assert.equal(s.schema, CONTENTS_SNAPSHOT_SCHEMA);
  assert.equal(s.status, 'source_loaded'); assert.equal(s.rounds, 2); assert.deepEqual(s.failedRounds, []);
  assert.equal(s.lawApi.status, 'not_configured');
  assert.ok(s.items.length >= 3);
  assert.ok(!f.calls.some(u => u.hostname === 'www.law.go.kr'));
});

test('a round that keeps failing makes the snapshot partial (the workflow will not publish it)', async () => {
  const s = await buildSnapshot({ fetchImpl: fakeFetch({ failItem: '148976917' }), oc: '', pace: 1 });
  assert.equal(s.status, 'partial'); assert.deepEqual(s.failedRounds, ['148976917']);
});

test('law facts attach by exact law name; the OC never leaks into published links', async () => {
  const law = q => ({ LawSearch: { law: [{ '법령명한글': q, '법령구분명': q.endsWith('시행령') ? '대통령령' : '법률', '소관부처명': '농림축산식품부', '공포일자': '20251230', '시행일자': '20260601', '법령상세링크': '/DRF/lawService.do?OC=secretid&target=law&MST=1&type=HTML' }] } });
  const s = await buildSnapshot({ fetchImpl: fakeFetch({ law }), oc: 'secretid', pace: 1 });
  assert.equal(s.lawApi.status, 'ok'); assert.equal(s.lawApi.matched, 2);
  const farm = s.items.find(it => it.title.startsWith('농지법'));
  assert.equal(farm.law.effectiveDate, '2026-06-01'); assert.equal(farm.law.promulgatedDate, '2025-12-30');
  assert.equal(farm.law.detailUrl, 'https://www.law.go.kr/' + encodeURIComponent('법령') + '/' + encodeURIComponent('농지법 시행령'));
  assert.doesNotMatch(JSON.stringify(s), /secretid/);
});

test('law API refusal (e.g. unregistered IP) is reported, never fatal', async () => {
  const s = await buildSnapshot({ fetchImpl: fakeFetch({ law: () => ({}), lawStatus: 403 }), oc: 'secretid', pace: 1 });
  assert.equal(s.status, 'source_loaded'); assert.equal(s.lawApi.status, 'error:http_403');
  assert.ok(s.items.every(it => !it.law));
});

test('normalizeLawSearch ignores near-miss names and bad dates', () => {
  assert.equal(normalizeLawSearch({ LawSearch: { law: [{ '법령명한글': '농지법 시행규칙' }] } }, '농지법 시행령'), null);
  const one = normalizeLawSearch({ LawSearch: { law: { '법령명한글': '농지법', '시행일자': 'x' } } }, '농지법');
  assert.equal(one.effectiveDate, null);
  assert.equal(normalizeLawSearch(null, '농지법'), null);
});

test('a 200 verification failure from 법제처 is reported as rejected, not as zero matches', async () => {
  const f = fakeFetch({ law: () => ({ result: '사용자 정보 검증에 실패하였습니다.', msg: 'OPEN API 호출 시 사용자 검증을 위하여 정확한 서버장비의 IP주소 및 도메인주소를 등록해 주세요.' }) });
  const s = await buildSnapshot({ fetchImpl: f, oc: 'secretid', pace: 1 });
  assert.equal(s.lawApi.status, 'error:rejected'); assert.equal(s.lawApi.looked, 1);
  assert.match(s.lawApi.message, /사용자 정보 검증에 실패/);
  assert.equal(s.status, 'source_loaded');
  assert.doesNotMatch(JSON.stringify(s), /secretid/);
});
test('law API calls identify the EKODI domain', async () => {
  const seen = [];
  const base = fakeFetch({ law: q => ({ LawSearch: { law: [] } }) });
  const f = async (url, init) => { if (String(url).includes('law.go.kr')) seen.push(init?.headers || {}); return base(url, init); };
  await buildSnapshot({ fetchImpl: f, oc: 'secretid', pace: 1 });
  assert.ok(seen.length > 0); assert.equal(seen[0].referer, 'https://ekodi.kr/policy'); assert.equal(seen[0].origin, 'https://ekodi.kr');
});
