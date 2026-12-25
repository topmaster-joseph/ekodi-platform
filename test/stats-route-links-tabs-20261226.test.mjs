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
  assert.equal(calls, sources.length, 'cached: no second round of upstream calls');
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
