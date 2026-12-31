// EKODI-STATS-003 / STATS-LINK-CHECK-003 (2026-12-31 소유자 「둘다. 그리고 해외접속으로 차단되는 것을 우회하거나 개선」)
import test from 'node:test';
import assert from 'node:assert/strict';
import { aptTradeUrl, stdgPopUrl, realdataCacheId, parseAptTradeText, summarizeAptTrades, parseStdgPopText, sumArea } from '../stats-foundry/realdata.mjs';
import { loadAptTrades, loadResidentPopulation, loadSiteTopic, routeStats, STATS_JS } from '../stats-route.js';
import { resolveSiteTopic } from '../stats-foundry/site-topics.mjs';

const KEY = 'k'.repeat(40);
const aptXml = items => `<?xml version="1.0" encoding="UTF-8"?><response><header><resultCode>000</resultCode><resultMsg>OK</resultMsg></header><body><items>${items.map(i => '<item>' + Object.entries(i).map(([k, v]) => `<${k}>${v}</${k}>`).join('') + '</item>').join('')}</items><numOfRows>1000</numOfRows><pageNo>1</pageNo><totalCount>${items.length}</totalCount></body></response>`;

test('URLs: official endpoints, key never in cache ids, inputs validated', () => {
  const a = aptTradeUrl(KEY, { ym: '202611' });
  assert.match(a, /^https:\/\/apis\.data\.go\.kr\/1613000\/RTMSDataSvcAptTrade\/getRTMSDataSvcAptTrade\?/);
  assert.match(a, /LAWD_CD=46840/);
  assert.match(a, /DEAL_YMD=202611/);
  const p = stdgPopUrl(KEY, { ym: '202611' });
  assert.match(p, /^https:\/\/apis\.data\.go\.kr\/1741000\/stdgPpltnHhStus\/selectStdgPpltnHhStus\?/);
  assert.match(p, /stdgCd=4684000000/);
  assert.match(p, /srchFrYm=202611&srchToYm=202611/);
  for (const u of [a, p]) assert.doesNotMatch(realdataCacheId(u), new RegExp(KEY));
  assert.throws(() => aptTradeUrl(KEY, { ym: '2026-11' }), /invalid_ym/);
  assert.throws(() => aptTradeUrl('short', { ym: '202611' }), /datagokr_key_invalid/);
});

test('실거래가 parser: prices with commas, cancelled deals dropped, gateway errors surfaced', () => {
  const rows = parseAptTradeText(aptXml([
    { aptNm: '오룡에듀포레', umdNm: '남악리', excluUseAr: '84.97', dealAmount: '32,500', dealYear: 2026, dealMonth: 11, dealDay: 3, floor: 7, cdealType: '' },
    { aptNm: '취소단지', umdNm: '남악리', excluUseAr: '59.9', dealAmount: '20,000', dealYear: 2026, dealMonth: 11, dealDay: 4, floor: 3, cdealType: 'O' },
    { aptNm: '청계아파트', umdNm: '도림리', excluUseAr: '59.5', dealAmount: '9,800', dealYear: 2026, dealMonth: 11, dealDay: 20, floor: 2 }
  ]));
  assert.equal(rows.length, 2);
  assert.equal(rows[0].price, 32500);
  const sum = summarizeAptTrades([{ ym: '202610', rows: [] }, { ym: '202611', rows }]);
  assert.equal(sum.latest.ym, '202611');
  assert.equal(sum.latest.count, 2);
  assert.equal(sum.medianPrice, 21150);
  assert.equal(sum.topAreas[0].name, '남악리');
  assert.throws(() => parseAptTradeText('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>'), /datagokr_error_SERVICE_KEY_IS_NOT_REGISTERED_ERROR/);
  assert.throws(() => parseAptTradeText('<response><header><resultCode>30</resultCode><resultMsg>SERVICE KEY IS NOT REGISTERED</resultMsg></header></response>'), /datagokr_error_SERVICEKEYISNOTREGISTERED/);
});

test('주민등록 parser: picks known field names, sums 리 rows into 청계면, refuses unknown shapes', () => {
  const body = { Response: { head: { resultCode: '0', resultMsg: 'NORMAL_CODE' }, items: { item: [
    { ctpvNm: '전남광주통합특별시', sggNm: '무안군', stdgNm: '청계면', liNm: '도림리', statsYm: '202611', totNmprCnt: '1200', hhCnt: '600', maleNmprCnt: '610', femlNmprCnt: '590' },
    { ctpvNm: '전남광주통합특별시', sggNm: '무안군', stdgNm: '청계면', liNm: '청천리', statsYm: '202611', totNmprCnt: '800', hhCnt: '400', maleNmprCnt: '400', femlNmprCnt: '400' },
    { ctpvNm: '전남광주통합특별시', sggNm: '무안군', stdgNm: '삼향읍', liNm: '남악리', statsYm: '202611', totNmprCnt: '30000', hhCnt: '12000', maleNmprCnt: '15000', femlNmprCnt: '15000' }
  ] } } };
  const rows = parseStdgPopText(JSON.stringify(body));
  assert.equal(rows.length, 3);
  assert.deepEqual(sumArea(rows, '청계면'), { area: '청계면', pop: 2000, hh: 1000, male: 1010, female: 990, rows: 2 });
  assert.equal(sumArea(rows, '없는면'), null);
  assert.throws(() => parseStdgPopText(JSON.stringify({ items: { item: [{ foo: 1, bar: 2 }] } })), /datagokr_error_fields_foo_bar/);
  assert.throws(() => parseStdgPopText('<x><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></x>'), /SERVICE_KEY_IS_NOT_REGISTERED_ERROR/);
});

test('loaders + topic: monthly figures join the site topics; unregistered service reports its gateway error', async () => {
  const env = { DATA_GO_KR_SERVICE_KEY: KEY };
  const fetchImpl = async u => {
    const s = String(u);
    if (s.includes('RTMSDataSvcAptTrade')) return new Response(aptXml(s.includes('LAWD_CD=46840') ? [] : [{ aptNm: 'A', umdNm: '남악리', excluUseAr: '84', dealAmount: '30,000', dealYear: 2026, dealMonth: 11, dealDay: 1, floor: 5 }]));
    if (s.includes('stdgPpltnHhStus')) return new Response(JSON.stringify({ Response: { head: { resultCode: '0' }, items: { item: [{ stdgNm: '청계면', liNm: '도림리', totNmprCnt: '8100', hhCnt: '3700' }] } } }));
    return new Response('{}', { status: 404 });
  };
  const now = () => Date.parse('2026-12-31T00:00:00Z');
  const apt = await loadAptTrades(env, { fetchImpl, now });
  assert.equal(apt.to, '202612');
  assert.equal(apt.total, 6);
  const pop = await loadResidentPopulation(env, { fetchImpl, now });
  assert.equal(pop.ym, '202611');
  assert.equal(pop.focus.pop, 8100);
  const village = await loadSiteTopic(env, 'village', { fetchImpl, now });
  const ids = village.items.map(x => x.id);
  assert.ok(ids.includes('cheonggye_resident_pop'));
  assert.ok(ids.includes('muan_apt_deals'));
  assert.ok(resolveSiteTopic('mokdaehumun').items.includes('muan_apt_price'));
  const denied = async () => new Response('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_KEY_IS_NOT_REGISTERED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>');
  const r = await routeStats(new Request('https://ekodi.kr/stats/api/molit/apt'), env, undefined, { fetchImpl: denied });
  const j = await r.json();
  assert.equal(j.ok, false);
  assert.match(j.error, /SERVICE_KEY_IS_NOT_REGISTERED_ERROR/, 'gateway reason is shown, not masked as upstream_unavailable');
});

test('restricted links are re-checked from the visitor device; page CSP only adds listed official https origins', async () => {
  new Function(STATS_JS);
  assert.match(STATS_JS, /async function deviceCheck\(url\)/);
  assert.match(STATS_JS, /mode:'no-cors',credentials:'omit'/);
  assert.match(STATS_JS, /링크 정상 · 내 기기 확인/);
  const res = await routeStats(new Request('https://ekodi.kr/stats'), {}, undefined);
  const csp = res.headers.get('content-security-policy');
  assert.match(csp, /connect-src 'self' [^;]*https:\/\/kosis\.kr/);
  assert.match(csp, /https:\/\/bigdata\.sbiz\.or\.kr/);
  assert.match(csp, /https:\/\/www\.lofin365\.go\.kr/);
  assert.doesNotMatch(csp, /connect-src[^;]*\*/);
  assert.match(csp, /script-src 'self';/);
});

test('gateway 401/403 bodies keep their reason and health shows per-source state', async () => {
  const { statsHealth } = await import('../stats-route.js');
  const env = { DATA_GO_KR_SERVICE_KEY: KEY };
  const unauthorized = async () => new Response('<OpenAPI_ServiceResponse><cmmMsgHeader><returnAuthMsg>SERVICE_ACCESS_DENIED_ERROR</returnAuthMsg></cmmMsgHeader></OpenAPI_ServiceResponse>', { status: 401 });
  const r = await routeStats(new Request('https://ekodi.kr/stats/api/mois/population'), env, undefined, { fetchImpl: unauthorized });
  const j = await r.json();
  assert.equal(j.ok, false);
  assert.match(j.error, /datagokr_error_http_401_SERVICE_ACCESS_DENIED_ERROR/);
  const h = statsHealth(Date.now(), env);
  assert.ok(h.upstreams.mois, 'per-source state is visible');
  assert.match(String(h.upstreams.mois.lastError), /http_401/);
  assert.doesNotMatch(JSON.stringify(h), new RegExp(KEY));
});

test('통합특별시 출범 뒤 바뀐 무안군 코드를 이름으로 찾아 새·옛 코드를 함께 조회한다', async () => {
  const { resetUpstreamStateForTest } = await import('../stats-route.js');
  resetUpstreamStateForTest(); // 앞 테스트의 404가 상가정보 차단기를 연 상태를 지운다
  const env = { DATA_GO_KR_SERVICE_KEY: KEY };
  const asked = [];
  const fetchImpl = async u => {
    const url = new URL(String(u));
    if (url.pathname.endsWith('/baroApi')) return new Response(JSON.stringify({ header: { resultCode: '00' }, body: { items: [{ ctprvnNm: '전남광주통합특별시', signguCd: '53840', signguNm: '무안군' }] } }));
    if (url.pathname.includes('RTMSDataSvcAptTrade')) {
      const lawd = url.searchParams.get('LAWD_CD'); asked.push(lawd);
      const items = lawd === '53840' ? [{ aptNm: 'N', umdNm: '남악리', excluUseAr: '84', dealAmount: '31,000', dealYear: 2026, dealMonth: 11, dealDay: 2, floor: 9 }] : [];
      return new Response(aptXml(items));
    }
    if (url.pathname.includes('stdgPpltnHhStus')) {
      const ok = url.searchParams.get('stdgCd') === '5384000000';
      return new Response(JSON.stringify(ok ? { Response: { head: { resultCode: '0' }, items: { item: [{ stdgNm: '청계면', totNmprCnt: '8050', hhCnt: '3690' }] } } } : { Response: { head: { resultCode: 'NODATA_ERROR', resultMsg: 'NODATA_ERROR' } } }));
    }
    return new Response('{}', { status: 404 });
  };
  const now = () => Date.parse('2026-12-31T00:00:00Z');
  const apt = await loadAptTrades(env, { fetchImpl, now });
  assert.ok(asked.includes('53840') && asked.includes('46840'));
  assert.equal(apt.lawdCd, '53840');
  assert.equal(apt.total, 6);
  const pop = await loadResidentPopulation(env, { fetchImpl, now });
  assert.equal(pop.stdgCd, '5384000000');
  assert.equal(pop.focus.pop, 8050);
});

test('주민등록은 100줄 상한을 넘어 모든 페이지를 합친다 (totalCount 있을 때·없을 때)', async () => {
  const { resetUpstreamStateForTest } = await import('../stats-route.js');
  for (const withTotal of [true, false]) {
    resetUpstreamStateForTest();
    const all = Array.from({ length: 250 }, (_, i) => ({ stdgNm: i < 20 ? '청계면' : '삼향읍', liNm: '리' + i, totNmprCnt: '10', hhCnt: '5' }));
    const fetchImpl = async u => {
      const url = new URL(String(u));
      if (!url.pathname.includes('stdgPpltnHhStus')) return new Response('{}', { status: 404 });
      const p = Number(url.searchParams.get('pageNo')), items = all.slice((p - 1) * 100, p * 100);
      return new Response(JSON.stringify({ Response: { head: { resultCode: '0', ...(withTotal ? { totalCount: 250 } : {}) }, items: { item: items } } }));
    };
    const pop = await loadResidentPopulation({ DATA_GO_KR_SERVICE_KEY: KEY }, { fetchImpl, now: () => Date.parse('2026-12-31T00:00:00Z') });
    assert.equal(pop.rowCount, 250, String(withTotal));
    assert.equal(pop.total, 2500);
    assert.equal(pop.focus.pop, 200);
  }
});
