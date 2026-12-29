import test from 'node:test';
import assert from 'node:assert/strict';
import { publicMembership, handleCgmaMembershipPublic, resetMembershipPublicCache } from '../cgma-membership-public.js';
import { normalizePaidDate, membershipYearOf } from '../cgma-member-status-api.js';
import { normalizePaidDate as clientNormalize, membershipYear } from '../cgma-member-admin.js';

const rows = [
  { store:'세븐', name:'가', joinedAt:'25.12.29', amount:60000, phone:'010-0000-0000' },
  { store:'세븐', name:'나', joinedAt:'26.01.07' },
  { store:'메가커피', name:'다', joinedAt:'25.12.29' }, { store:'메가커피', name:'다', joinedAt:'261218' },
  { store:'지난가게', name:'라', joinedAt:'', archiveYear:2025 },
];
const directory = [{ store:'세븐', rep:'나', address:'도림리 480-2' }];

test('납부일자는 점 없이 적어도 연도를 알아본다(서버·화면 같은 규칙)', () => {
  for (const fn of [normalizePaidDate, clientNormalize]) {
    for (const v of ['261218', '20261218', '26 12 18', '26년 12월 18일', '26.12.18', '26. 12. 18.']) assert.equal(fn(v), '26.12.18', v);
    assert.equal(fn('26.1.5'), '26.1.5'); assert.equal(fn('2026-03-05'), '2026-03-05');
    for (const v of ['261318', '261200', '12345', '미정', '']) assert.equal(fn(v), v);
  }
  assert.equal(membershipYearOf('261218'), '2027'); assert.equal(membershipYear('261130'), '2026');
});

test('상호와 회원연도만 내보내고 같은 상호만 주소로 구분한다', () => {
  const out = publicMembership(rows, directory);
  assert.deepEqual(out, [
    { store:'세븐', years:[2026], address:'' }, { store:'세븐', years:[2026], address:'도림리 480-2' },
    { store:'메가커피', years:[2026, 2027] }, { store:'지난가게', years:[2025] },
  ]);
  assert.doesNotMatch(JSON.stringify(out), /010-|60000|25\.12/);
});

test('일부만 읽힌 명단은 내보내지 않는다', async () => {
  const json = (data, status = 200) => Response.json(data, { status });
  const req = new Request('https://x/');
  resetMembershipPublicCache();
  assert.equal((await handleCgmaMembershipPublic(req, { json, source:async () => { throw new Error('x'); } }, 1)).status, 503);
  let calls = 0; const source = async () => { calls += 1; return { rows, directory }; };
  const ok = await handleCgmaMembershipPublic(req, { json, source }, 1000);
  assert.equal(ok.status, 200); assert.match(ok.headers.get('cache-control'), /max-age=300/);
  await handleCgmaMembershipPublic(req, { json, source }, 2000); assert.equal(calls, 1);
  assert.equal((await handleCgmaMembershipPublic(new Request('https://x/', { method:'POST' }), { json, source })).status, 405);
  resetMembershipPublicCache();
});
