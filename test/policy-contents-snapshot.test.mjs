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
  assert.ok(!f.calls.some(u => u.hostname.endsWith('law.go.kr')), 'relay facts present → no MCP or DRF call');
});

test('a round that keeps failing makes the snapshot partial (the workflow will not publish it)', async () => {
  const s = await buildSnapshot({ fetchImpl: fakeFetch({ failItem: '148976917' }), pace: 1 });
  assert.equal(s.status, 'partial'); assert.deepEqual(s.failedRounds, ['148976917']);
});

test('no relayed facts or an unavailable endpoint degrades to plain law search links', async () => {
  const none = await buildSnapshot({ fetchImpl: fakeFetch({ facts: { ok: true, latest: null, lastAttempt: { status: 'rejected', message: '사용자 정보 검증에 실패하였습니다.' } } }), pace: 1 });
  assert.equal(none.status, 'source_loaded'); assert.equal(none.lawApi.relay, 'relay_rejected'); assert.equal(none.lawApi.status, 'mcp_error');
  assert.ok(none.items.every(it => !it.law));
  const down = await buildSnapshot({ fetchImpl: fakeFetch({ factsStatus: 503 }), pace: 1 });
  assert.equal(down.status, 'source_loaded'); assert.equal(down.lawApi.relay, 'relay_unavailable'); assert.match(down.lawApi.status, /^mcp_/);
});

test('attachLawFacts matches by exact law name only', () => {
  const items = [{ title: '농지법 시행규칙 일부개정령안', lawName: '농지법 시행규칙', lawSearchUrl: 'x' }];
  const r = attachLawFacts(items, FACTS);
  assert.equal(r.matched, 0); assert.equal(items[0].law, undefined);
});

// ── 법제처 공식 법령 MCP (IP 등록 없이) ──
import { createMcpClient, pickLawSearchTool, extractLawFact, lawMcpLookup } from '../scripts/policy-contents-snapshot.mjs';
function fakeMcp({ sse = false, tools, answer }) {
  const seen = [];
  const f = async (url, init) => {
    const u = new URL(String(url));
    if (u.hostname !== 'www.law.go.kr' || u.pathname !== '/lawmcp') throw new Error('unexpected ' + u);
    const msg = JSON.parse(init.body); seen.push({ msg, headers: init.headers });
    if (!('id' in msg)) return new Response(null, { status: 202 });
    let result;
    if (msg.method === 'initialize') result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'law', version: '1.0.0' } };
    else if (msg.method === 'tools/list') result = { tools };
    else if (msg.method === 'tools/call') result = answer(msg.params);
    const payload = JSON.stringify({ jsonrpc: '2.0', id: msg.id, result });
    return sse ? new Response(`event: message\ndata: ${payload}\n\n`, { headers: { 'content-type': 'text/event-stream', 'mcp-session-id': 'sess-1' } })
               : new Response(payload, { headers: { 'content-type': 'application/json', 'mcp-session-id': 'sess-1' } });
  };
  f.seen = seen; return f;
}
const TOOLS = [
  { name: 'search_precedent', description: '판례 검색', inputSchema: { type: 'object', properties: { query: { type: 'string' } } } },
  { name: 'search_law', description: '현행 법령 검색', inputSchema: { type: 'object', properties: { query: { type: 'string' }, display: { type: 'number' } }, required: ['query'] } },
  { name: 'get_law_text', description: '법령 본문', inputSchema: { type: 'object', properties: { mst: { type: 'string' } } } }
];

test('MCP client works over JSON and SSE and keeps the session id', async () => {
  for (const sse of [false, true]) {
    const f = fakeMcp({ sse, tools: TOOLS, answer: () => ({ content: [{ type: 'text', text: 'ok' }] }) });
    const c = createMcpClient({ fetchImpl: f });
    await c.init(); const tools = await c.listTools();
    assert.equal(tools.length, 3);
    const later = f.seen.filter(s => s.msg.method === 'tools/list')[0];
    assert.equal(later.headers['mcp-session-id'], 'sess-1');
    assert.match(later.headers.accept, /text\/event-stream/);
  }
});

test('the law search tool is chosen by name/description, not precedents', () => {
  assert.deepEqual(pickLawSearchTool(TOOLS), { name: 'search_law', arg: 'query' });
  assert.equal(pickLawSearchTool([{ name: 'get_weather', inputSchema: { properties: { city: { type: 'string' } } } }]), null);
  assert.deepEqual(pickLawSearchTool([{ name: 'law_search', inputSchema: { properties: { keyword: { type: 'string' } } } }]), { name: 'law_search', arg: 'keyword' });
});

test('law facts are extracted only for the exact law name (JSON or text results)', () => {
  const json = { content: [{ type: 'text', text: JSON.stringify({ law: [{ '법령명한글': '농지법 시행규칙', '시행일자': '20250101' }, { '법령명한글': '농지법 시행령', '시행일자': '20260601', '공포일자': '20251230', '법령구분명': '대통령령', '소관부처명': '농림축산식품부' }] }) }] };
  assert.deepEqual(extractLawFact(json, '농지법 시행령'), { name: '농지법 시행령', kind: '대통령령', ministry: '농림축산식품부', promulgatedDate: '2025-12-30', effectiveDate: '2026-06-01' });
  const md = { content: [{ type: 'text', text: '## 검색 결과\n### 농지법 시행령\n- 법령구분: 대통령령\n- 공포일자: 2025. 12. 30.\n- 시행일자: 2026. 6. 1.\n### 농지법\n- 시행일자: 2025. 1. 3.' }] };
  const f = extractLawFact(md, '농지법 시행령');
  assert.equal(f.effectiveDate, '2026-06-01'); assert.equal(f.promulgatedDate, '2025-12-30');
  assert.equal(extractLawFact(md, '농지법 시행규칙'), null);
  assert.equal(extractLawFact({ content: [] }, '농지법'), null);
});

test('lawMcpLookup is read-only, paced, and reports a missing tool or failure honestly', async () => {
  const f = fakeMcp({ tools: TOOLS, answer: p => ({ content: [{ type: 'text', text: `### ${p.arguments.query}\n- 시행일자: 2026. 6. 1.` }] }) });
  const r = await lawMcpLookup(['농지법 시행령', '선박입출항법'], { fetchImpl: f, pace: 1 });
  assert.equal(r.status, 'ok'); assert.equal(r.tool, 'search_law'); assert.equal(r.looked, 2); assert.equal(r.laws.length, 2);
  assert.ok(f.seen.every(s => ['initialize', 'notifications/initialized', 'tools/list', 'tools/call'].includes(s.msg.method)));
  const none = await lawMcpLookup(['A법'], { fetchImpl: fakeMcp({ tools: [{ name: 'get_weather', inputSchema: { properties: { city: { type: 'string' } } } }] }), pace: 1 });
  assert.equal(none.status, 'no_search_tool');
  const down = await lawMcpLookup(['A법'], { fetchImpl: async () => new Response('x', { status: 503 }), pace: 1 });
  assert.equal(down.status, 'error'); assert.match(down.message, /mcp_http_503/);
});

test('without relay facts the snapshot gets 시행일 from the official MCP (no server IP needed)', async () => {
  const mcp = fakeMcp({ tools: TOOLS, answer: p => ({ content: [{ type: 'text', text: `### ${p.arguments.query}\n- 공포일자: 2025. 12. 30.\n- 시행일자: 2026. 6. 1.` }] }) });
  const base = fakeFetch({ facts: { ok: true, latest: null, lastAttempt: null } });
  const f = async (url, init) => new URL(String(url)).hostname === 'www.law.go.kr' ? mcp(url, init) : base(url, init);
  const s = await buildSnapshot({ fetchImpl: f, pace: 1 });
  assert.equal(s.lawApi.status, 'mcp_ok'); assert.equal(s.lawApi.source, 'law.go.kr/lawmcp'); assert.ok(s.lawApi.matched >= 2);
  const farm = s.items.find(it => it.title.startsWith('농지법'));
  assert.equal(farm.law.effectiveDate, '2026-06-01'); assert.equal(farm.law.promulgatedDate, '2025-12-30');
  assert.ok(!base.calls.some(u => u.pathname.includes('DRF')));
});
