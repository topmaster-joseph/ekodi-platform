// STATS-LINK-CHECK-001 / STATS-SUBTABS-001 (owner 2026-12-26): 통계기관 등 세부 메뉴는 탭, 링크 연결 상태 확인.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkSourceLinks, resetStatsLinkCache, STATS_JS } from '../stats-route.js';
import { sources } from '../stats-foundry/public-statistics.mjs';

test('source link check reports each source once, classifies failures and caches', async () => {
  resetStatsLinkCache();
  let calls = 0;
  const fetchImpl = async url => { calls++; if (url.includes('kosis')) throw Object.assign(new Error('t'), { name: 'TimeoutError' }); return new Response('x', { status: url.includes('ecos') ? 403 : 200 }); };
  const first = await checkSourceLinks({ fetchImpl, now: 1000 });
  assert.equal(first.cache, 'miss');
  assert.equal(first.links.length, sources.length);
  const by = Object.fromEntries(first.links.map(x => [x.id, x]));
  assert.deepEqual([by.kosis.ok, by.kosis.error], [false, 'timeout']);
  assert.deepEqual([by.ecos.ok, by.ecos.status], [false, 403]);
  assert.equal(by['world-bank'].ok, true);
  const again = await checkSourceLinks({ fetchImpl, now: 2000 });
  assert.equal(again.cache, 'hit');
  assert.equal(calls, sources.length + 2, 'one browser-header retry per failed source only; cached: no second round');
  resetStatsLinkCache();
});

test('Korean institution blocks (520~530, timeout, 403) are restricted, not failed; broken URLs stay failed; browser retry can pass', async () => {
  // 2026-12-27 운영: 소상공인365 HTTP 520, 지방재정365 시간초과가 「연결 실패」로 보였다.
  resetStatsLinkCache();
  const fetchImpl = async (url, init) => {
    const browser = /Mozilla/.test(init.headers['user-agent']);
    if (url.includes('bigdata.sbiz')) return new Response('', { status: 520 });
    if (url.includes('lofin365')) throw Object.assign(new Error('t'), { name: 'TimeoutError' });
    if (url.includes('kosis')) return new Response('', { status: 404 });
    if (url.includes('ecos')) return new Response('', { status: browser ? 200 : 403 });
    return new Response('', { status: 200 });
  };
  const by = Object.fromEntries((await checkSourceLinks({ fetchImpl, now: 5000 })).links.map(x => [x.id, x]));
  assert.deepEqual([by.sbiz365.ok, by.sbiz365.status, by.sbiz365.restricted], [false, 520, true]);
  assert.deepEqual([by.lofin365.ok, by.lofin365.error, by.lofin365.restricted], [false, 'timeout', true]);
  assert.deepEqual([by.kosis.ok, by.kosis.status, by.kosis.restricted], [false, 404, undefined]);
  assert.deepEqual([by.ecos.ok, by.ecos.status], [true, 200]);
  assert.match(STATS_JS, /const blocked=x\.restricted\|\|\[401,403,405,429\]/);
  resetStatsLinkCache();
});

test('detail sections render as sub-tabs with live link badges', () => {
  new Function(STATS_JS);
  assert.match(STATS_JS, /subTabs\('korea',\[\['kosis'/);
  assert.match(STATS_JS, /\['sources',L\('통계 기관','Sources'\),sourcesList\('kr'\)\]/);
  assert.match(STATS_JS, /subTabs\('region',/);
  assert.match(STATS_JS, /const items=all\.filter\(x=>x\[2\]\)/, 'unconnected (empty) sections get no tab');
  assert.match(STATS_JS, /data-link-id=/);
  assert.match(STATS_JS, /fetch\('\/stats\/api\/links'/);
  assert.match(STATS_JS, /자동확인 제한 · 확인필요/, 'bot-blocked sites are not called broken or OK');
});
