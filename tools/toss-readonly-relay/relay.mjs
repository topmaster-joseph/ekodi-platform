#!/usr/bin/env node
// EKODI Toss Securities READ-ONLY relay (INVEST-TOSS-RELAY-001).
// Runs on ONE small server whose fixed public IP is registered in Toss WTS "허용 IP".
// - Holds the Toss client credentials; the Cloudflare Worker never sees them.
// - Accepts only HMAC-signed GET requests from the EKODI Worker, for three fixed read paths.
// - Read paths are GET-only. Since INVEST-LIVE-STAGE1-001 an order executor exists but stays OFF unless
//   TOSS_ORDER_ENABLED=true on this PC; it only runs owner-approved, capped orders from ekodi.kr.
// Zero dependencies, Node.js 20+.
import http from 'node:http';
import crypto from 'node:crypto';
import os from 'node:os';

const TOSS_BASE = 'https://openapi.tossinvest.com';
const PORT = Number(process.env.TOSS_RELAY_PORT || 8790);
const HOST = process.env.TOSS_RELAY_HOST || '127.0.0.1';
// Read lazily so tests and restarts pick up the current value.
const relaySecret = () => String(process.env.TOSS_RELAY_SHARED_SECRET || '');
// Trim: pasted keys often carry a trailing space or newline, which Toss rejects as invalid_client.
const clientId = () => String(process.env.TOSS_CLIENT_ID || '').trim();
const clientSecret = () => String(process.env.TOSS_CLIENT_SECRET || '').trim();
const MAX_SKEW_MS = 60_000;
const RATE_PER_MIN = 30;

// Fixed relay route -> fixed Toss GET path. Nothing else is reachable.
export const ROUTES = Object.freeze({
  '/v1/accounts': { toss: '/api/v1/accounts', account: false, query: [] },
  '/v1/holdings': { toss: '/api/v1/holdings', account: true, query: ['symbol'] },
  '/v1/prices': { toss: '/api/v1/prices', account: false, query: ['symbols'] }
});
const ACCOUNT_RE = /^[0-9A-Za-z_-]{1,40}$/;
const SYMBOL_RE = /^[0-9A-Z.]{1,12}$/;

export function signRelayRequest(secret, timestamp, nonce, pathWithQuery) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${nonce}.GET.${pathWithQuery}`).digest('hex');
}

function safeEqualHex(a, b) {
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

// Pure: validate the signed request and build the exact upstream request. Throws {status,code}.
export function planUpstream({ method, url, headers, now = Date.now(), secret = relaySecret(), seenNonces }) {
  const fail = (status, code) => { throw Object.assign(new Error(code), { status, code }); };
  if (method !== 'GET') fail(405, 'METHOD_NOT_ALLOWED');
  if (!secret || secret.length < 32) fail(503, 'RELAY_NOT_CONFIGURED');
  const u = new URL(url, 'http://relay.local');
  const route = ROUTES[u.pathname];
  if (!route) fail(404, 'ROUTE_NOT_ALLOWED');
  const ts = String(headers['x-ekodi-timestamp'] || '');
  const nonce = String(headers['x-ekodi-nonce'] || '');
  const sig = String(headers['x-ekodi-signature'] || '');
  if (!/^[0-9]{13}$/.test(ts) || Math.abs(now - Number(ts)) > MAX_SKEW_MS) fail(401, 'STALE_OR_INVALID_TIMESTAMP');
  if (!/^[0-9a-f]{32}$/.test(nonce)) fail(401, 'INVALID_NONCE');
  if (!safeEqualHex(signRelayRequest(secret, ts, nonce, u.pathname + u.search), sig)) fail(401, 'INVALID_SIGNATURE');
  if (seenNonces) {
    if (seenNonces.has(nonce)) fail(401, 'REPLAYED_NONCE');
    seenNonces.set(nonce, now);
  }
  const upstream = new URL(route.toss, TOSS_BASE);
  for (const [k, v] of u.searchParams) {
    if (k === 'account') continue;
    if (!route.query.includes(k)) fail(400, 'QUERY_NOT_ALLOWED');
    const values = k === 'symbols' ? v.split(',') : [v];
    if (!values.length || values.length > 50 || !values.every(x => SYMBOL_RE.test(x))) fail(400, 'INVALID_SYMBOL');
    upstream.searchParams.set(k, values.join(','));
  }
  const out = { url: upstream.href, account: null };
  if (route.account) {
    const account = u.searchParams.get('account') || '';
    if (!ACCOUNT_RE.test(account)) fail(400, 'ACCOUNT_REQUIRED');
    out.account = account;
  } else if (u.searchParams.has('account')) fail(400, 'QUERY_NOT_ALLOWED');
  return out;
}


// Map documented Toss token errors (openapi.json /oauth2/token, FAQ) to safe, actionable codes.
// Never echoes descriptions verbatim; only the failing field name (client_id / client_secret).
export function tokenErrorCode(status, body) {
  const err = String(body?.error || body?.code || '').toLowerCase();
  const desc = String(body?.error_description || body?.message || '');
  if (status === 401 || err === 'invalid_client') {
    const field = /client_secret/.test(desc) ? '_SECRET' : /client_id/.test(desc) ? '_ID' : '';
    return `TOSS_INVALID_CLIENT${field}`;
  }
  if (status === 403) return err === 'access_denied' || /ip/i.test(desc) ? 'TOSS_IP_NOT_ALLOWED' : (/edge/.test(err) ? 'TOSS_EDGE_BLOCKED' : 'TOSS_IP_NOT_ALLOWED');
  if (status === 400) return err === 'unsupported_grant_type' ? 'TOSS_UNSUPPORTED_GRANT' : 'TOSS_INVALID_REQUEST';
  if (status === 429) return 'TOSS_RATE_LIMITED';
  return `TOSS_TOKEN_FAILED_${Number(status) || 0}`;
}

// Toss invalidates the previous token whenever a new one is issued, so exactly one token is
// cached here and concurrent callers share one in-flight request.
let tokenCache = null;
let tokenInFlight = null;
export async function getToken(fetchImpl = fetch, now = Date.now()) {
  if (tokenCache && tokenCache.expiresAt - 300_000 > now) return tokenCache.token;
  if (tokenInFlight) return tokenInFlight;
  tokenInFlight = (async () => {
    if (!clientId() || !clientSecret()) throw Object.assign(new Error('TOSS_NOT_CONFIGURED'), { status: 503, code: 'TOSS_NOT_CONFIGURED' });
    const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId(), client_secret: clientSecret() });
    const res = await fetchImpl(`${TOSS_BASE}/oauth2/token`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body, redirect: 'error', signal: AbortSignal.timeout(10_000) });
    if (!res.ok) throw Object.assign(new Error('TOSS_TOKEN_FAILED'), { status: 502, code: tokenErrorCode(res.status, await res.json().catch(() => null)) });
    const data = await res.json();
    if (!data?.access_token) throw Object.assign(new Error('TOSS_TOKEN_FAILED'), { status: 502, code: 'TOSS_TOKEN_FAILED' });
    tokenCache = { token: data.access_token, expiresAt: now + Math.max(60, Number(data.expires_in) || 3600) * 1000 };
    return tokenCache.token;
  })().finally(() => { tokenInFlight = null; });
  return tokenInFlight;
}
export function __resetTokenForTest() { tokenCache = null; tokenInFlight = null; }

export async function forward(plan, fetchImpl = fetch) {
  const token = await getToken(fetchImpl);
  const headers = { authorization: `Bearer ${token}`, accept: 'application/json' };
  if (plan.account) headers['X-Tossinvest-Account'] = plan.account;
  // The only upstream data call: always GET.
  const res = await fetchImpl(plan.url, { method: 'GET', headers, redirect: 'error', signal: AbortSignal.timeout(10_000) });
  if (res.status === 401) tokenCache = null;
  const text = await res.text();
  if (text.length > 2_000_000) return { status: 502, body: JSON.stringify({ ok: false, code: 'UPSTREAM_TOO_LARGE' }) };
  return { status: res.status === 403 ? 502 : res.status, body: res.status === 403 ? JSON.stringify({ ok: false, code: 'TOSS_IP_NOT_ALLOWED' }) : text };
}


// ---- Push mode (home/church PC, INVEST-TOSS-RELAY-002) ---------------------------------------
// No inbound port, tunnel or hostname: the PC reads Toss (GET only) and POSTs a signed, read-only
// snapshot to ekodi.kr. Works behind any home router; the PC's public IP is what Toss allow-lists.
const EKODI_PUSH_URL = process.env.EKODI_TOSS_PUSH_URL || 'https://ekodi.kr/api/control/invest/toss-snapshot';
const PUSH_PATH = '/api/control/invest/toss-snapshot';
export function signPushBody(secret, timestamp, nonce, bodyText, path = PUSH_PATH) {
  const bodyHash = crypto.createHash('sha256').update(bodyText).digest('hex');
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${nonce}.POST.${path}.${bodyHash}`).digest('hex');
}
const pickAccountSeq = a => String(a?.accountSeq ?? a?.accountId ?? a?.id ?? '');
async function tossGet(path, account, fetchImpl) {
  return forward({ url: new URL(path, TOSS_BASE).href, account }, fetchImpl);
}
// Pure-ish: builds the snapshot body. Account numbers are never included, only accountSeq.
export async function collectSnapshot(fetchImpl = fetch, now = Date.now()) {
  const out = { schema: 'ekodi.invest.toss-push-snapshot.v1', collectedAt: new Date(now).toISOString(), status: 'ok', code: null, accounts: [] };
  try {
    const acc = await tossGet('/api/v1/accounts', null, fetchImpl);
    if (acc.status !== 200) { out.status = 'failed'; out.code = acc.status === 502 && /IP_NOT_ALLOWED/.test(acc.body) ? 'TOSS_IP_NOT_ALLOWED' : acc.status === 401 ? 'TOSS_TOKEN_REVOKED' : `TOSS_HTTP_${acc.status}`; return out; }
    const data = JSON.parse(acc.body);
    const list = Array.isArray(data?.result) ? data.result : Array.isArray(data?.result?.items) ? data.result.items : [];
    for (const a of list.slice(0, 3)) {
      const seq = pickAccountSeq(a);
      if (!ACCOUNT_RE.test(seq)) continue;
      const h = await tossGet('/api/v1/holdings', seq, fetchImpl);
      out.accounts.push({ accountSeq: seq, type: String(a?.accountType ?? a?.type ?? '').slice(0, 20) || null, holdingsStatus: h.status, holdings: h.status === 200 ? JSON.parse(h.body) : null });
    }
  } catch (error) {
    out.status = 'failed'; out.code = error.code || 'RELAY_COLLECT_FAILED';
  }
  return out;
}
export async function pushSnapshot(snapshot, { fetchImpl = fetch, now = Date.now(), secret = relaySecret(), url = EKODI_PUSH_URL } = {}) {
  const bodyText = JSON.stringify(snapshot);
  const ts = String(now), nonce = crypto.randomBytes(16).toString('hex');
  const res = await fetchImpl(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-ekodi-timestamp': ts, 'x-ekodi-nonce': nonce, 'x-ekodi-signature': signPushBody(secret, ts, nonce, bodyText) }, body: bodyText, signal: AbortSignal.timeout(15_000) });
  return res.status;
}
// KST 08:00–20:00 on weekdays, every TOSS_PUSH_INTERVAL_MIN (default 30) minutes.
export function pushDue(now, lastAt, intervalMin = 30) {
  if (!inWindow(now)) return false;
  return !lastAt || now - lastAt >= intervalMin * 60e3;
}
export function inWindow(now) {
  const k = new Date(now + 9 * 3600e3), h = k.getUTCHours(), d = k.getUTCDay();
  return !(d === 0 || d === 6 || h < 8 || h >= 20);
}

// ---- Several PCs, one active (INVEST-TOSS-RELAY-003) ----------------------------------------
// Toss: one valid token per client; a new token revokes the previous one. So PCs take a lease from
// ekodi.kr and only the holder talks to Toss. Standby PCs retry every 5 minutes and take over when
// the holder's lease (45 min) lapses — e.g. that PC was switched off or its IP was refused.
const LEASE_URL = (process.env.EKODI_TOSS_PUSH_URL || 'https://ekodi.kr/api/control/invest/toss-snapshot').replace(/toss-snapshot$/, 'toss-lease');
const LEASE_PATH = '/api/control/invest/toss-lease';
export const relayId = () => String(process.env.TOSS_RELAY_ID || os.hostname() || 'pc').replace(/[^A-Za-z0-9_-]/g, '-').slice(0, 40) || 'pc';
export async function requestLease({ publicIp = null, lastCode = null, release = false, heartbeat = false } = {}, { fetchImpl = fetch, now = Date.now(), secret = relaySecret(), url = LEASE_URL } = {}) {
  const bodyText = JSON.stringify({ relayId: relayId(), publicIp, lastCode, release, heartbeat });
  const ts = String(now), nonce = crypto.randomBytes(16).toString('hex');
  const res = await fetchImpl(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-ekodi-timestamp': ts, 'x-ekodi-nonce': nonce, 'x-ekodi-signature': signPushBody(secret, ts, nonce, bodyText, LEASE_PATH) }, body: bodyText, signal: AbortSignal.timeout(15_000) });
  const data = await res.json().catch(() => null);
  return { status: res.status, granted: Boolean(data?.granted), leaseUntil: data?.leaseUntil ? Date.parse(data.leaseUntil) : 0 };
}
let ipCache = { ip: null, at: 0 };
async function publicIp(fetchImpl = fetch, now = Date.now()) {
  if (ipCache.ip && now - ipCache.at < 10 * 60e3) return ipCache.ip;
  try { const ip = (await (await fetchImpl('https://api.ipify.org', { signal: AbortSignal.timeout(8000) })).text()).trim(); if (/^[0-9a-fA-F:.]{3,39}$/.test(ip)) ipCache = { ip, at: now }; } catch {}
  return ipCache.ip;
}

// One scheduler step; state is kept by the caller. Exported for tests.
export async function relayStep(state, { now = Date.now(), fetchImpl = fetch, interval = 30 } = {}) {
  if (!inWindow(now)) {
    // Presence only (no Toss call, no lease), every 30 minutes, so the owner can see the PC is alive.
    if (state.lastHeartbeat && now - state.lastHeartbeat < 30 * 60e3) return 'outside_window';
    state.lastHeartbeat = now;
    await requestLease({ publicIp: await publicIp(fetchImpl, now), heartbeat: true }, { fetchImpl, now }).catch(() => null);
    return 'heartbeat';
  }
  const leader = state.leaseUntil > now + 60e3;
  if (!leader) {
    if (state.blockedIp && state.blockedIp === await publicIp(fetchImpl, now) && now - state.blockedAt < 60 * 60e3) return 'blocked_ip_backoff';
    if (state.lastLeaseTry && now - state.lastLeaseTry < 5 * 60e3) return 'standby';
    state.lastLeaseTry = now;
    const l = await requestLease({ publicIp: await publicIp(fetchImpl, now) }, { fetchImpl, now });
    if (!l.granted) return 'standby';
    state.leaseUntil = l.leaseUntil; state.lastPushAt = 0;
  }
  if (!pushDue(now, state.lastPushAt, interval)) return 'leader_idle';
  state.lastPushAt = now;
  const snap = await collectSnapshot(fetchImpl, now);
  await pushSnapshot(snap, { fetchImpl, now }).catch(() => null);
  const ip = await publicIp(fetchImpl, now);
  if (snap.code === 'TOSS_IP_NOT_ALLOWED') {
    // Hand over to another PC and let ekodi.kr alert the owner with this PC's new IP.
    await requestLease({ publicIp: ip, lastCode: snap.code, release: true }, { fetchImpl, now }).catch(() => null);
    state.leaseUntil = 0; state.blockedIp = ip; state.blockedAt = now;
    return 'released_ip_not_allowed';
  }
  const l = await requestLease({ publicIp: ip, lastCode: snap.code }, { fetchImpl, now }).catch(() => null);
  if (l?.granted) state.leaseUntil = l.leaseUntil;
  return snap.status === 'ok' ? 'pushed' : 'pushed_failed';
}

// ---- 에코디정책 법령 정보 조회 (POLICY-LAW-RELAY-001, #12258) -----------------------------------
// 법제처 국가법령정보 Open API는 등록된 고정 IP에서만 응답한다. 이 PC(토스 허용 IP와 같은 공인 IP)가 6시간마다
// ekodi.kr에서 조회할 법령명 목록을 받아 '목록 조회'만 하고, 공개 법령 정보만 서명해서 올려 보낸다.
// 토스 당번(lease)과 무관하게 동작하며, LAW_GO_KR_OC가 없으면 아무것도 하지 않는다. OC는 이 PC의 relay.env에만 있다.
const LAW_FACTS_PATH = '/api/control/policy/law-facts';
const LAW_FACTS_URL = process.env.EKODI_LAW_FACTS_URL || 'https://ekodi.kr' + LAW_FACTS_PATH;
const POLICY_CONTENTS_URL = process.env.EKODI_POLICY_CONTENTS_URL || 'https://ekodi.kr/policy/api/contents';
const lawOc = () => String(process.env.LAW_GO_KR_OC || '').trim();
const LAW_EVERY_MS = 6 * 3600e3;
const ymd = v => /^\d{8}$/.test(String(v || '')) ? `${String(v).slice(0, 4)}-${String(v).slice(4, 6)}-${String(v).slice(6, 8)}` : null;
export function pickLaw(json, wanted) {
  const list = json?.LawSearch?.law;
  const rows = Array.isArray(list) ? list : list ? [list] : [];
  const r = rows.find(x => String(x?.['법령명한글'] || '').trim() === wanted);
  return r ? { name: wanted, kind: r['법령구분명'] || null, ministry: r['소관부처명'] || null, promulgatedDate: ymd(r['공포일자']), effectiveDate: ymd(r['시행일자']) } : null;
}
export async function collectLawFacts(fetchImpl = fetch, now = Date.now(), oc = lawOc()) {
  const out = { schema: 'ekodi.policy.law-facts-push.v1', collectedAt: new Date(now).toISOString(), status: 'ok', message: null, looked: 0, laws: [] };
  if (!oc) { out.status = 'not_configured'; return out; }
  let names = [];
  try {
    const r = await fetchImpl(POLICY_CONTENTS_URL, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
    const j = await r.json();
    names = [...new Set((Array.isArray(j?.items) ? j.items : []).map(it => String(it?.lawName || '').trim()).filter(n => n && n.length <= 80))].slice(0, 60);
  } catch { out.status = 'failed'; out.message = 'contents_unavailable'; return out; }
  for (const name of names) {
    out.looked++;
    try {
      const u = new URL('https://www.law.go.kr/DRF/lawSearch.do');
      u.search = new URLSearchParams({ OC: oc, target: 'law', type: 'JSON', query: name, display: '20' }).toString();
      const res = await fetchImpl(u, { signal: AbortSignal.timeout(20_000) });
      if (!res.ok) { out.status = 'failed'; out.message = 'http_' + res.status; break; }
      const body = await res.json();
      if (body && !body.LawSearch && body.result) { out.status = 'rejected'; out.message = String(body.result).slice(0, 80); break; }
      const hit = pickLaw(body, name);
      if (hit) out.laws.push(hit);
    } catch { out.status = 'failed'; out.message = 'lookup_error'; break; }
    await new Promise(r => setTimeout(r, 800));
  }
  return out;
}
export async function pushLawFacts(facts, { fetchImpl = fetch, now = Date.now(), secret = relaySecret(), url = LAW_FACTS_URL } = {}) {
  const bodyText = JSON.stringify(facts);
  const ts = String(now), nonce = crypto.randomBytes(16).toString('hex');
  const res = await fetchImpl(url, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-ekodi-timestamp': ts, 'x-ekodi-nonce': nonce, 'x-ekodi-signature': signPushBody(secret, ts, nonce, bodyText, LAW_FACTS_PATH) }, body: bodyText, signal: AbortSignal.timeout(30_000) });
  return res.status;
}
export async function lawStep(state, { now = Date.now(), fetchImpl = fetch, oc = lawOc() } = {}) {
  if (!oc) return 'law_off';
  if (state.lastLawAt && now - state.lastLawAt < LAW_EVERY_MS) return 'law_idle';
  state.lastLawAt = now;
  const facts = await collectLawFacts(fetchImpl, now, oc);
  const http = await pushLawFacts(facts, { fetchImpl, now }).catch(() => 0);
  return `law_${facts.status}_${facts.laws.length}_http${http}`;
}

// ---- Live stage 1: owner-approved small orders (INVEST-LIVE-STAGE1-001) ------------------------
// Off unless TOSS_ORDER_ENABLED=true on THIS PC. The PC enforces its own cap (≤100,000 KRW, never higher),
// KR 6-digit symbols, LIMIT only, integer quantity and price. It only executes orders that ekodi.kr hands
// to the current lease holder after the owner approved them with OTP. Retries reuse clientOrderId, which
// Toss treats as the same order for 10 minutes.
const ORDERS_CLAIM_PATH = '/api/control/invest/toss-orders/claim';
const ORDERS_REPORT_PATH = '/api/control/invest/toss-orders/report';
const ORDERS_BASE = (process.env.EKODI_TOSS_PUSH_URL || 'https://ekodi.kr/api/control/invest/toss-snapshot').replace(/\/api\/control\/invest\/toss-snapshot$/, '');
export const orderConfig = () => ({
  enabled: String(process.env.TOSS_ORDER_ENABLED || '').trim() === 'true',
  maxKrw: Math.min(100_000, Math.max(0, Number(process.env.TOSS_ORDER_MAX_KRW || 100_000) || 0)),
});
export function inOrderHours(now) {
  const k = new Date(now + 9 * 3600e3), m = k.getUTCHours() * 60 + k.getUTCMinutes(), d = k.getUTCDay();
  return d >= 1 && d <= 5 && m >= 9 * 60 && m < 15 * 60 + 30;
}
// Pure: the PC's own last check before money moves.
export function checkOrderLocally(o, cfg = orderConfig()) {
  if (!cfg.enabled) return 'PC_ORDERS_DISABLED';
  if (!/^[0-9]{6}$/.test(String(o?.symbol || ''))) return 'PC_SYMBOL_NOT_KR';
  if (o?.side !== 'BUY' && o?.side !== 'SELL') return 'PC_SIDE_INVALID';
  if (o?.orderType !== 'LIMIT') return 'PC_LIMIT_ONLY';
  if (!/^[1-9][0-9]{0,4}$/.test(String(o?.quantity || '')) || !/^[1-9][0-9]{0,7}$/.test(String(o?.price || ''))) return 'PC_QTY_PRICE_INVALID';
  if (Number(o.quantity) * Number(o.price) > cfg.maxKrw) return 'PC_CAP_EXCEEDED';
  if (!/^ekodi-[0-9a-f-]{36}$/.test(String(o?.clientOrderId || ''))) return 'PC_CLIENT_ORDER_ID_INVALID';
  return null;
}
async function signedEkodiPost(path, payload, { fetchImpl = fetch, now = Date.now(), secret = relaySecret() } = {}) {
  const bodyText = JSON.stringify(payload);
  const ts = String(now), nonce = crypto.randomBytes(16).toString('hex');
  const res = await fetchImpl(ORDERS_BASE + path, { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-ekodi-timestamp': ts, 'x-ekodi-nonce': nonce, 'x-ekodi-signature': signPushBody(secret, ts, nonce, bodyText, path) }, body: bodyText, signal: AbortSignal.timeout(15_000) });
  return { status: res.status, data: await res.json().catch(() => null) };
}
let accountSeqCache = null;
async function accountSeq(fetchImpl) {
  if (accountSeqCache) return accountSeqCache;
  const acc = await tossGet('/api/v1/accounts', null, fetchImpl);
  if (acc.status !== 200) return null;
  const d = JSON.parse(acc.body);
  const list = Array.isArray(d?.result) ? d.result : Array.isArray(d?.result?.items) ? d.result.items : [];
  const seq = list.map(pickAccountSeq).find(x => ACCOUNT_RE.test(x));
  return (accountSeqCache = seq || null);
}
// Only three order endpoints exist here: create, read one, cancel. Nothing else can be called.
async function tossOrderCall(kind, { body = null, tossOrderId = null, seq }, fetchImpl) {
  const path = kind === 'create' ? '/api/v1/orders' : kind === 'get' ? `/api/v1/orders/${encodeURIComponent(tossOrderId)}` : `/api/v1/orders/${encodeURIComponent(tossOrderId)}/cancel`;
  const method = kind === 'get' ? 'GET' : 'POST';
  const token = await getToken(fetchImpl);
  const res = await fetchImpl(TOSS_BASE + path, { method, redirect: 'error', headers: { authorization: `Bearer ${token}`, accept: 'application/json', 'content-type': 'application/json', 'X-Tossinvest-Account': seq }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10_000) });
  if (res.status === 401) tokenCache = null;
  return { status: res.status, data: await res.json().catch(() => null) };
}
const tossCode = d => String(d?.code || d?.error || d?.result?.code || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60) || null;

export async function ordersStep({ now = Date.now(), fetchImpl = fetch } = {}) {
  const cfg = orderConfig();
  if (!cfg.enabled || !inOrderHours(now)) return 'orders_idle';
  const claim = await signedEkodiPost(ORDERS_CLAIM_PATH, { relayId: relayId() }, { fetchImpl, now });
  if (claim.status !== 200 || !claim.data?.ok) return 'claim_failed';
  const { orders = [], cancels = [], polls = [] } = claim.data;
  if (!orders.length && !cancels.length && !polls.length) return 'no_orders';
  const seq = await accountSeq(fetchImpl);
  if (!seq) return 'account_unavailable';
  const report = p => signedEkodiPost(ORDERS_REPORT_PATH, { relayId: relayId(), ...p }, { fetchImpl, now }).catch(() => null);
  for (const o of orders.slice(0, 3)) {
    const bad = checkOrderLocally(o, cfg);
    if (bad) { await report({ id: o.id, outcome: 'rejected', code: bad }); continue; }
    const r = await tossOrderCall('create', { seq, body: { clientOrderId: o.clientOrderId, symbol: o.symbol, side: o.side, orderType: 'LIMIT', quantity: o.quantity, price: o.price } }, fetchImpl).catch(() => ({ status: 0, data: null }));
    if (r.status === 200 && r.data?.result?.orderId) await report({ id: o.id, outcome: 'submitted', tossOrderId: String(r.data.result.orderId) });
    else if (r.status >= 400 && r.status < 500 && r.status !== 409 && r.status !== 429 && r.status !== 401) await report({ id: o.id, outcome: 'rejected', code: tossCode(r.data) || `TOSS_HTTP_${r.status}` });
    // 0/409/429/401/5xx: uncertain — leave it dispatched; next claim re-sends with the same clientOrderId.
  }
  for (const c of cancels.slice(0, 5)) await tossOrderCall('cancel', { seq, tossOrderId: c.tossOrderId }, fetchImpl).catch(() => null);
  for (const p of polls.slice(0, 5)) {
    const g = await tossOrderCall('get', { seq, tossOrderId: p.tossOrderId }, fetchImpl).catch(() => null);
    const o = g?.data?.result;
    if (g?.status === 200 && o) await report({ id: p.id, outcome: 'submitted', tossOrderId: p.tossOrderId, tossStatus: String(o.status || ''), execution: o.execution || {} });
  }
  return `orders ${orders.length} cancels ${cancels.length} polls ${polls.length}`;
}

async function runPushLoop() {
  if (relaySecret().length < 32) { console.error('TOSS_RELAY_SHARED_SECRET 미설정'); process.exit(2); }
  const interval = Math.min(240, Math.max(10, Number(process.env.TOSS_PUSH_INTERVAL_MIN || 30)));
  if (process.argv.includes('--once')) {
    const snap = await collectSnapshot();
    const ip = await publicIp();
    console.log('once', snap.status, snap.code || '', 'accounts', snap.accounts.length, 'relay', relayId(), 'ip', ip);
    // Install-time proof: record this PC and the test result on ekodi.kr (presence + snapshot, no lease).
    const hb = await requestLease({ publicIp: ip, lastCode: snap.code, heartbeat: true }).catch(() => ({ status: 0 }));
    const pushed = snap.status === 'ok' ? await pushSnapshot(snap).catch(() => 0) : null;
    console.log('ekodi', hb.status === 200 ? 'connected' : `not_connected(${hb.status})`, pushed == null ? '' : `snapshot_http ${pushed}`);
    const hint = { TOSS_INVALID_CLIENT: 'client_id/secret 오입력(토스 FAQ: 허용 IP와 무관)', TOSS_INVALID_CLIENT_ID: 'client_id 오입력', TOSS_INVALID_CLIENT_SECRET: 'client_secret 오입력', TOSS_IP_NOT_ALLOWED: '이 PC의 공인 IP를 토스 허용 IP에 등록하세요', TOSS_INVALID_REQUEST: '요청 형식 오류(빈 값)', TOSS_RATE_LIMITED: '잠시 후 다시 시도' }[snap.code];
    if (!hint && snap.status === 'ok') console.log('hint', '토스 조회 성공');
    if (lawOc()) { const lf = await collectLawFacts(); const lh = await pushLawFacts(lf).catch(() => 0); console.log('law', lf.status, lf.message || '', 'laws', lf.laws.length, '/', lf.looked, 'ekodi_http', lh, lf.status === 'rejected' ? '→ 법제처 마이페이지에 이 PC 공인 IP를 등록하세요: ' + ip : ''); }
    if (hint) console.log('hint', hint);
    return;
  }
  const state = { leaseUntil: 0, lastPushAt: 0, lastLeaseTry: 0, blockedIp: null, blockedAt: 0 };
  const lawState = { lastLawAt: 0 };
  const lawTick = async () => { try { const r = await lawStep(lawState); if (r !== 'law_off' && r !== 'law_idle') console.log(new Date().toISOString(), relayId(), r); } catch { console.log(new Date().toISOString(), 'law step error'); } };
  const tick = async () => {
    try { const r = await relayStep(state, { interval }); if (r !== 'outside_window' && r !== 'leader_idle' && r !== 'standby') console.log(new Date().toISOString(), relayId(), r); } catch { console.log(new Date().toISOString(), 'step failed'); }
    // Orders only from the lease holder (the server re-checks the lease on every claim).
    if (state.leaseUntil > Date.now()) { try { const o = await ordersStep(); if (o !== 'orders_idle' && o !== 'no_orders') console.log(new Date().toISOString(), relayId(), o); } catch { console.log(new Date().toISOString(), 'orders step failed'); } }
  };
  await tick();
  await lawTick();
  setInterval(tick, 60_000);
  setInterval(lawTick, 10 * 60_000);
}

function startServer() {
  const seenNonces = new Map();
  const hits = [];
  const server = http.createServer(async (req, res) => {
    const send = (status, obj) => { res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
    try {
      if (req.method === 'GET' && req.url === '/health') return send(200, { ok: true, service: 'ekodi-toss-readonly-relay', configured: Boolean(relaySecret() && clientId() && clientSecret()), orders: orderConfig().enabled ? 'owner-approved-only' : 'disabled' });
      const now = Date.now();
      for (const [n, t] of seenNonces) if (now - t > MAX_SKEW_MS * 2) seenNonces.delete(n);
      while (hits.length && now - hits[0] > 60_000) hits.shift();
      if (hits.length >= RATE_PER_MIN) return send(429, { ok: false, code: 'RELAY_RATE_LIMITED' });
      hits.push(now);
      const plan = planUpstream({ method: req.method, url: req.url, headers: req.headers, now, seenNonces });
      const out = await forward(plan);
      return send(out.status, out.body);
    } catch (error) {
      // Never echo upstream bodies, tokens or credentials in errors.
      return send(error.status || 500, { ok: false, code: error.code || 'RELAY_ERROR' });
    }
  });
  server.listen(PORT, HOST, () => console.log(`ekodi toss read-only relay listening on ${HOST}:${PORT}`));
}

const isMain = (() => { try { return import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, '/').replace(/^([A-Za-z]:)/, '/$1')}`).href; } catch { return false; } })();
if (isMain) (process.argv.includes('--push') || process.argv.includes('--once')) ? runPushLoop() : startServer();
