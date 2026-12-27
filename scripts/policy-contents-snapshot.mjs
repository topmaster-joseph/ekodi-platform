#!/usr/bin/env node
// EKODI POLICY (#12258) 정책 내용 정기 수집기 — GitHub 실행기에서 하루 2회 실행.
// 1) ekodi.kr/cabinet API(기존 국무회의 어댑터: 정책브리핑 원문 파싱·캐시)에서 최근 회차 브리핑 상세를 천천히 읽고
// 2) ekodi-policy-route.js의 projectContents로 분야·종류 분류
// 3) 법령 안건에 법제처 공식 법령 MCP(인증·IP 등록 불필요) 또는 PC 중계 결과의 시행일·공포일을 붙인다.
// 모든 회차를 다 읽은 경우에만 status=source_loaded; 워크플로는 그때만 R2(policy/contents-snapshot.json)에 올린다.
// 사용: node scripts/policy-contents-snapshot.mjs <out.json>
import { writeFileSync } from 'node:fs';
import { projectContents, roundIds, lawName, CONTENTS_SNAPSHOT_SCHEMA } from '../ekodi-policy-route.js';

const ORIGIN = process.env.EKODI_ORIGIN || 'https://ekodi.kr';
const sleep = ms => new Promise(r => setTimeout(r, ms));
export async function getJson(url, { fetchImpl = fetch, tries = 3, pace = 1500, timeoutMs = 20000 } = {}) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchImpl(url, { headers: { accept: 'application/json', 'user-agent': 'EKODI-Policy-Snapshot/1 (+https://ekodi.kr/policy)' }, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return await res.json();
      last = 'http_' + res.status;
    } catch (e) { last = e?.name || 'error'; }
    await sleep(pace * (i + 1));
  }
  throw new Error(last || 'failed');
}

// 법제처 Open API 응답(JSON) 정규화. 필드명은 공식 가이드 기준이며 다르면 null로 남겨 표시하지 않는다.
export function normalizeLawSearch(json, wanted) {
  const list = json?.LawSearch?.law;
  const rows = Array.isArray(list) ? list : list ? [list] : [];
  const pick = rows.find(r => String(r?.['법령명한글'] || '').trim() === wanted) || null;
  if (!pick) return null;
  const d = v => /^\d{8}$/.test(String(v || '')) ? `${String(v).slice(0, 4)}-${String(v).slice(4, 6)}-${String(v).slice(6, 8)}` : null;
  // The API's own detail link carries the OC credential, so the public law page (법령명 주소) is linked instead.
  const detailUrl = 'https://www.law.go.kr/' + encodeURIComponent('법령') + '/' + encodeURIComponent(wanted);
  return { name: wanted, kind: pick['법령구분명'] || null, ministry: pick['소관부처명'] || null, promulgatedDate: d(pick['공포일자']), effectiveDate: d(pick['시행일자']), detailUrl };
}

// ── 법제처 공식 법령 MCP (https://www.law.go.kr/lawmcp, 2026-11-30 공개, 로그인·인증키·IP 등록 불필요) ──
// Open API(DRF)는 등록된 고정 IP만 허용하므로, IP 등록 없이 쓸 수 있는 공식 MCP를 1순위로 쓴다.
// Streamable HTTP JSON-RPC: initialize → notifications/initialized → tools/list → tools/call. 조회만 한다.
export const LAW_MCP_URL = process.env.LAW_MCP_URL || 'https://www.law.go.kr/lawmcp';
function parseRpcBody(text) {
  const t = String(text || '').trim();
  if (!t) return null;
  if (t.startsWith('{')) { try { return JSON.parse(t); } catch { return null; } }
  // SSE: 마지막 data: 줄의 JSON-RPC 응답
  let last = null;
  for (const line of t.split(/\r?\n/)) if (line.startsWith('data:')) { try { last = JSON.parse(line.slice(5).trim()); } catch {} }
  return last;
}
export function createMcpClient({ fetchImpl = fetch, url = LAW_MCP_URL, timeoutMs = 25000 } = {}) {
  let session = null, id = 0;
  async function rpc(method, params, { notify = false } = {}) {
    const body = notify ? { jsonrpc: '2.0', method, params } : { jsonrpc: '2.0', id: ++id, method, params };
    const headers = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', 'user-agent': 'EKODI-Policy-Snapshot/1 (+https://ekodi.kr/policy)' };
    if (session) headers['mcp-session-id'] = session;
    const res = await fetchImpl(url, { method: 'POST', headers, body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
    const sid = res.headers?.get?.('mcp-session-id'); if (sid) session = sid;
    if (notify) return null;
    if (!res.ok) throw new Error('mcp_http_' + res.status);
    const msg = parseRpcBody(await res.text());
    if (!msg) throw new Error('mcp_bad_response');
    if (msg.error) throw new Error('mcp_error_' + (msg.error.code ?? '') );
    return msg.result;
  }
  return {
    async init() { const r = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'ekodi-policy', version: '1.0.0' } }); await rpc('notifications/initialized', {}, { notify: true }).catch(() => null); return r; },
    listTools: async () => (await rpc('tools/list', {}))?.tools || [],
    call: async (name, args) => rpc('tools/call', { name, arguments: args })
  };
}
// 법령 검색 도구와 그 검색어 인자를 도구 설명(schema)에서 고른다. 이름이 바뀌어도 대응하되, 못 찾으면 쓰지 않는다.
export function pickLawSearchTool(tools = []) {
  const score = t => { const n = `${t?.name || ''} ${t?.description || ''}`; let sc = 0;
    if (/search|검색/i.test(n)) sc += 2; if (/law|법령/i.test(n)) sc += 2; if (/prec|판례|interpret|해석|ordin|자치|admrul|행정규칙/i.test(t?.name || '')) sc -= 3; return sc; };
  const best = [...tools].sort((a, b) => score(b) - score(a))[0];
  if (!best || score(best) < 3) return null;
  const props = best.inputSchema?.properties || {};
  const keys = Object.keys(props);
  const q = keys.find(k => /^(query|keyword|search|q|lawName|law_name|name)$/i.test(k)) || (best.inputSchema?.required || []).find(k => props[k]?.type === 'string') || keys.find(k => props[k]?.type === 'string');
  return q ? { name: best.name, arg: q } : null;
}
const KDATE = String.raw`(\d{4})\s*[.\-년]\s*(\d{1,2})\s*[.\-월]\s*(\d{1,2})`;
const iso = (y, m, d) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const compact = s => String(s || '').replace(/\s+/g, '');
// 도구 결과(텍스트·JSON 어느 쪽이든)에서 법령명이 정확히 일치하는 항목의 시행일·공포일만 뽑는다. 확인 안 되면 null.
export function extractLawFact(result, wanted) {
  const texts = [];
  for (const c of result?.content || []) if (typeof c?.text === 'string') texts.push(c.text);
  if (result?.structuredContent) texts.push(JSON.stringify(result.structuredContent));
  const whole = texts.join('\n');
  if (!whole) return null;
  // 1) JSON 형태(법령명한글/시행일자/공포일자)
  for (const t of texts) {
    let j = null; try { j = JSON.parse(t); } catch {}
    const rows = []; const walk = v => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (v['법령명한글'] || v['법령명'] || v.lawName) rows.push(v); Object.values(v).forEach(walk); } };
    if (j) walk(j);
    const r = rows.find(x => compact(x['법령명한글'] || x['법령명'] || x.lawName) === compact(wanted));
    if (r) { const d = v => /^\d{8}$/.test(String(v || '')) ? iso(String(v).slice(0, 4), String(v).slice(4, 6), String(v).slice(6, 8)) : (new RegExp(KDATE).exec(String(v || '')) ? iso(...new RegExp(KDATE).exec(String(v)).slice(1)) : null);
      return { name: wanted, kind: r['법령구분명'] || r.lawType || null, ministry: r['소관부처명'] || r.ministry || null, promulgatedDate: d(r['공포일자'] ?? r.promulgationDate), effectiveDate: d(r['시행일자'] ?? r.enforcementDate) }; }
  }
  // 2) 텍스트 형태: 법령명이 나온 줄 근처(같은 블록)에서 '시행'·'공포' 날짜
  const lines = whole.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const l = compact(lines[i]).replace(/[#*\[\]「」『』]/g, '');
    if (!(l === compact(wanted) || l.startsWith(compact(wanted) + '(') || l.includes('법령명:' + compact(wanted)) || l.endsWith(compact(wanted)))) continue;
    const block = lines.slice(i, i + 8).join(' ');
    const eff = new RegExp('시행(?:일자?)?\\s*[:：]?\\s*' + KDATE).exec(block);
    const pro = new RegExp('공포(?:일자?)?\\s*[:：]?\\s*' + KDATE).exec(block);
    if (eff || pro) return { name: wanted, kind: null, ministry: null, promulgatedDate: pro ? iso(...pro.slice(1)) : null, effectiveDate: eff ? iso(...eff.slice(1)) : null };
  }
  return null;
}
export async function lawMcpLookup(names, { fetchImpl = fetch, pace = 1000, max = 40 } = {}) {
  const out = { status: 'ok', tool: null, looked: 0, laws: [], message: null };
  let client;
  try { client = createMcpClient({ fetchImpl }); await client.init(); }
  catch (e) { return { ...out, status: 'error', message: String(e.message || e).slice(0, 60) }; }
  let tool;
  try { const tools = await client.listTools(); out.toolNames = tools.map(t => t.name).slice(0, 30); tool = pickLawSearchTool(tools); }
  catch (e) { return { ...out, status: 'error', message: String(e.message || e).slice(0, 60) }; }
  if (!tool) return { ...out, status: 'no_search_tool' };
  out.tool = tool.name;
  for (const name of names.slice(0, max)) {
    out.looked++;
    try { const r = await client.call(tool.name, { [tool.arg]: name }); const f = extractLawFact(r, name); if (f) out.laws.push(f); }
    catch (e) { out.status = 'partial'; out.message = String(e.message || e).slice(0, 60); }
    await sleep(pace);
  }
  return out;
}

// 법제처 Open API는 고정 IP에서만 응답한다(2026-12-15 확인). 그래서 GitHub 실행기는 직접 호출하지 않고,
// 집·교회 PC 중계기가 올려 보낸 공개 법령 정보(ekodi.kr/api/control/policy/law-facts)를 읽어 붙인다.
export function attachLawFacts(items, factsJson, now = () => new Date()) {
  const latest = factsJson?.latest;
  const last = factsJson?.lastAttempt || null;
  if (!latest || !Array.isArray(latest.laws)) return { status: last ? 'relay_' + last.status : 'relay_none', matched: 0, message: last?.message || null, collectedAt: null };
  const byName = new Map(latest.laws.map(l => [l.name, l]));
  let matched = 0;
  for (const it of items) {
    const name = it.lawName || (it.lawSearchUrl ? lawName(it.title) : null);
    const f = name && byName.get(name);
    if (f) { matched++; it.law = { name, kind: f.kind || null, ministry: f.ministry || null, promulgatedDate: f.promulgatedDate || null, effectiveDate: f.effectiveDate || null, detailUrl: 'https://www.law.go.kr/' + encodeURIComponent('법령') + '/' + encodeURIComponent(name), checkedAt: latest.collectedAt || null }; }
  }
  return { status: 'relay_ok', matched, collectedAt: latest.collectedAt || null, lastAttempt: last ? { status: last.status, message: last.message || null, receivedAt: last.receivedAt || null } : null };
}

export async function buildSnapshot({ fetchImpl = fetch, now = () => new Date(), pace = 1500 } = {}) {
  const raw = await getJson(`${ORIGIN}/cabinet/api/list`, { fetchImpl, pace });
  const ids = roundIds(raw);
  const details = [];
  const failed = [];
  for (const id of ids) {
    try { const d = await getJson(`${ORIGIN}/cabinet/api/item?id=${id}`, { fetchImpl, pace }); if (d?.ok) details.push(d); else failed.push(id); }
    catch { failed.push(id); }
    await sleep(pace);
  }
  const items = projectContents(details);
  let lawApi;
  try { lawApi = attachLawFacts(items, await getJson(`${ORIGIN}/api/control/policy/law-facts`, { fetchImpl, pace, tries: 2 }), now); }
  catch { lawApi = { status: 'relay_unavailable', matched: 0 }; }
  // 중계 PC 결과가 없으면(서버 IP 등록 없이) 법제처 공식 법령 MCP로 조회한다.
  if (lawApi.status !== 'relay_ok' || !lawApi.matched) {
    const names = [...new Set(items.map(it => it.lawName).filter(Boolean))];
    const mcp = names.length ? await lawMcpLookup(names, { fetchImpl, pace: Math.min(pace, 1000) }) : { status: 'no_names', laws: [], looked: 0 };
    const facts = { latest: { collectedAt: now().toISOString(), laws: mcp.laws } };
    const attached = mcp.laws.length ? attachLawFacts(items, facts, now) : { matched: 0 };
    lawApi = { status: 'mcp_' + mcp.status, source: 'law.go.kr/lawmcp', tool: mcp.tool || null, toolNames: mcp.toolNames || null, looked: mcp.looked, matched: attached.matched || 0, message: mcp.message || null, relay: lawApi.status };
  }
  return {
    schema: CONTENTS_SNAPSHOT_SCHEMA, generatedAt: now().toISOString(), source: 'korea.kr stateCouncil briefing via ekodi.kr/cabinet',
    ids, rounds: details.length, failedRounds: failed, status: ids.length && !failed.length ? 'source_loaded' : details.length ? 'partial' : 'unavailable',
    classification: 'keyword_rule_on_agenda_title', items, lawApi
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const out = process.argv[2] || 'policy-contents-snapshot.json';
  const snap = await buildSnapshot();
  writeFileSync(out, JSON.stringify(snap));
  console.log(JSON.stringify({ status: snap.status, rounds: snap.rounds, ids: snap.ids.length, failed: snap.failedRounds, items: snap.items.length, lawApi: snap.lawApi }));
}
