import test from 'node:test';
import assert from 'node:assert/strict';
import { routeCheckin, churchWorshipDate } from '../checkin-route.js';

const go = async url => routeCheckin(new Request(url));
const SUN = Date.parse('2026-12-20T01:00:00Z'); // 2026-12-20 10:00 KST, Sunday
const MON = Date.parse('2026-12-21T01:00:00Z');

test('dated church bulletin QR opens 마이페이지 헌금/출결 with that Sunday', async () => {
  const r = await go('https://ekodi.kr/checkin?site=church&w=2026-12-20');
  assert.equal(r.status, 302);
  assert.equal(r.headers.get('location'), 'https://ekodi.kr/ekodichurch/my/?tab=records&checkin=worship&w=2026-12-20');
});

test('undated church QR uses today only on a Korean Sunday', () => {
  assert.equal(churchWorshipDate(null, SUN), '2026-12-20');
  assert.equal(churchWorshipDate(null, MON), '');
  assert.equal(churchWorshipDate('2026-12-27', MON), '2026-12-27');
  assert.equal(churchWorshipDate('bad', SUN), '');
});

test('on-screen session QR, other sites and bad dates keep the /checkin page', async () => {
  for (const u of [
    'https://ekodi.kr/checkin?site=church&w=2026-12-20&s=00000000-0000-0000-0000-000000000000',
    'https://ekodi.kr/checkin?site=mission&w=2026-12-20',
    'https://ekodi.kr/checkin?site=church&w=bad',
    'https://ekodi.kr/checkin/my?site=church&w=2026-12-20'
  ]) {
    const r = await go(u);
    assert.equal(r.status, 200, u);
  }
});
