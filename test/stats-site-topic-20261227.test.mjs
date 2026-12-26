// EKODI-STATS-002 (2026-12-27 소유자): 사이트별 바닥글 「에코디통계」 팝업에 그 사이트 주제 통계와 관련 국가통계표를 함께.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SITE_TOPICS, resolveSiteTopic, normalizeSiteKey, kosisSearchUrl, kosisSearchCacheId, parseKosisSearch } from '../stats-foundry/site-topics.mjs';
import { loadSiteTopic, routeStats, statsHtml, STATS_JS } from '../stats-route.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('every EKODI site resolves to one topic; unknown or unsafe keys fall back to local', () => {
  assert.equal(resolveSiteTopic('church').id, 'community');
  assert.equal(resolveSiteTopic('ekodimission').id, 'community');
  assert.equal(resolveSiteTopic('mokdaehumun').id, 'market');
  assert.equal(resolveSiteTopic('ekodibiz').id, 'market');
  assert.equal(resolveSiteTopic('village').id, 'village');
  assert.equal(resolveSiteTopic('insurance').id, 'finance');
  assert.equal(resolveSiteTopic('mnubiz').id, 'education');
  assert.equal(resolveSiteTopic('singles').id, 'family');
  assert.equal(resolveSiteTopic('seonammedi').id, 'health');
  assert.equal(resolveSiteTopic('nope').id, 'local');
  assert.equal(normalizeSiteKey('../x'), '');
  assert.equal(normalizeSiteKey('CHURCH'), 'church');
  for (const [id, t] of Object.entries(SITE_TOPICS)) {
    assert.ok(t.ko && t.en && t.lead && t.search && t.items.length >= 3, id);
  }
});

test('KOSIS 통합검색 URL keeps the key out of cache ids; parser rebuilds official links only', () => {
  const url = kosisSearchUrl('SECRET', '종교', 4);
  assert.match(url, /^https:\/\/kosis\.kr\/openapi\/statisticsSearch\.do\?method=getList/);
  assert.match(url, /searchNm=%EC%A2%85%EA%B5%90/);
  assert.doesNotMatch(kosisSearchCacheId(url), /SECRET/);
  assert.throws(() => kosisSearchUrl('k', '<script>'), /invalid_search/);
  assert.match(kosisSearchUrl('k', '종교', 4, '101'), /orgId=101/);
  assert.doesNotMatch(kosisSearchUrl('k', '귀농', 4), /orgId=/);
  assert.throws(() => kosisSearchUrl('k', '종교', 4, 'x y'), /invalid_org/);
  assert.equal(resolveSiteTopic('church').org, '101');
  const rows = parseKosisSearch([
    { ORG_ID: '101', ORG_NM: '국가데이터처', TBL_ID: 'DT_1PM1502', TBL_NM: '<b>종교</b>별 인구', STRT_PRD_DE: '2015', END_PRD_DE: '2015', LINK_URL: 'https://evil.example/' },
    { ORG_ID: '101', ORG_NM: '국가데이터처', TBL_ID: 'DT_1PM1502', TBL_NM: 'dup' },
    { ORG_ID: 'bad id', TBL_ID: 'X', TBL_NM: 'skip' }
  ]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].title, '종교별 인구');
  assert.equal(rows[0].url, 'https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_1PM1502');
  assert.throws(() => parseKosisSearch({ err: '30', errMsg: 'x' }), /kosis_error_30/);
});

test('topic endpoint: no keys → topic with no invented figures; KOSIS search fills related tables', async () => {
  const empty = await loadSiteTopic({}, 'church');
  assert.equal(empty.topic.id, 'community');
  assert.deepEqual(empty.items, []);
  assert.deepEqual(empty.tables, []);
  assert.equal(empty.link, 'https://ekodi.kr/stats?site=church');

  const seen = [];
  const fetchImpl = async u => {
    seen.push(String(u));
    if (String(u).includes('statisticsSearch.do')) return new Response(JSON.stringify([{ ORG_ID: '101', ORG_NM: '국가데이터처', TBL_ID: 'DT_A', TBL_NM: '가구 금융부채', STRT_PRD_DE: '2012', END_PRD_DE: '2025' }]), { headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({ err: '20', errMsg: 'no' }), { headers: { 'content-type': 'application/json' } });
  };
  const fin = await loadSiteTopic({ KOSIS_API_KEY: 'k' }, 'insurance', { fetchImpl });
  assert.equal(fin.topic.id, 'finance');
  assert.equal(fin.tables.length, 1);
  assert.equal(fin.tables[0].url, 'https://kosis.kr/statHtml/statHtml.do?orgId=101&tblId=DT_A');
  assert.ok(seen.some(u => u.includes('searchNm=%EA%B0%80%EA%B3%84%EA%B8%88%EC%9C%B5%EB%B3%B5%EC%A7%80')));

  const res = await routeStats(new Request('https://ekodi.kr/stats/api/topic?site=village'), {}, undefined);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('access-control-allow-origin'), '*');
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.topic.id, 'village');
  assert.equal(JSON.stringify(body).includes('apiKey'), false);
});

test('footer popup asks for the site topic and /stats shows the same topic panel', () => {
  const strip = read('shell/stats-strip.js'), css = read('shell/stats-strip.css'), footer = read('shell/user-ui-footer.js');
  assert.match(strip, /VERSION='5'/);
  assert.match(strip, /TOPIC_API=ORIGIN\+'\/stats\/api\/topic'/);
  assert.match(strip, /function siteKey\(\)/);
  assert.match(strip, /function topicSection\(data\)/);
  assert.match(strip, /buildPopup\(siteSec,topicSec,briefSec\)/);
  assert.match(strip, /startsWith|https:\\\/\\\/kosis\\\.kr/);
  assert.doesNotMatch(strip, /innerHTML|\.style\./);
  assert.match(css, /\.ekodi-stats-pop__tables\{/);
  assert.match(footer, /stats-strip\.js\?v=5/);
  assert.match(statsHtml(), /id="stTopic"/);
  assert.match(STATS_JS, /async function loadTopicRow\(\)/);
  assert.match(STATS_JS, /void loadTopicRow\(\)/);
});
