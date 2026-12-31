// EKODI Invest: Worker-side client for the Toss Securities READ-ONLY relay (INVEST-TOSS-RELAY-001).
// The Worker never holds Toss credentials and never talks to Toss directly (Cloudflare Workers have no
// fixed egress IP, and Toss requires an allow-listed IP). It sends HMAC-signed GETs to the relay,
// which can only read accounts, holdings and prices. There is no order function here or in the relay.
import { normalizeTossReadOnlyHoldings } from './invest-toss-holdings-normalizer.js';
import { readTossSnapshotSummary, readTossRelaySummary } from './invest-toss-snapshot.js';

export const TOSS_RELAY_SCHEMA = 'ekodi.invest.toss-readonly-relay.v1';
const ACCOUNT_RE = /^[0-9A-Za-z_-]{1,40}$/;
const SYMBOL_RE = /^[0-9A-Z.]{1,12}$/;

export function tossRelayConfig(env = {}) {
  const enabled = String(env.INVEST_TOSS_READONLY_ENABLED || '').trim() === 'true';
  let base = null;
  try {
    const u = new URL(String(env.TOSS_RELAY_URL || '').trim());
    if (u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash) base = u.origin + u.pathname.replace(/\/+$/, '');
  } catch {}
  const secret = String(env.TOSS_RELAY_SHARED_SECRET || '');
  return { enabled, base, secret, configured: Boolean(base && secret.length >= 32) };
}

const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export async function signRelayPath(secret, timestamp, nonce, pathWithQuery) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${nonce}.GET.${pathWithQuery}`)));
}

async function relayGet(env, pathWithQuery, { fetchImpl = fetch, now = Date.now() } = {}) {
  const cfg = tossRelayConfig(env);
  if (!cfg.enabled) return { ok: false, code: 'TOSS_READONLY_DISABLED' };
  if (!cfg.configured) return { ok: false, code: 'TOSS_RELAY_NOT_CONFIGURED' };
  const ts = String(now);
  const nonce = hex(crypto.getRandomValues(new Uint8Array(16)));
  const sig = await signRelayPath(cfg.secret, ts, nonce, pathWithQuery);
  let res;
  try {
    res = await fetchImpl(cfg.base + pathWithQuery, { method: 'GET', redirect: 'error', cache: 'no-store', headers: { accept: 'application/json', 'x-ekodi-timestamp': ts, 'x-ekodi-nonce': nonce, 'x-ekodi-signature': sig }, signal: AbortSignal.timeout(12_000) });
  } catch { return { ok: false, code: 'TOSS_RELAY_UNREACHABLE' }; }
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) return { ok: false, code: /^[A-Z_]{3,40}$/.test(String(data?.code || '')) ? data.code : `TOSS_RELAY_HTTP_${res.status}` };
  return { ok: true, data };
}

export async function fetchTossAccounts(env, opts) {
  const r = await relayGet(env, '/v1/accounts', opts);
  if (!r.ok) return r;
  const items = Array.isArray(r.data?.result) ? r.data.result : Array.isArray(r.data?.result?.items) ? r.data.result.items : [];
  // Keep only the opaque accountSeq (used as X-Tossinvest-Account) and a masked label; never full numbers.
  const accounts = items.map(a => ({ accountSeq: String(a?.accountSeq ?? ''), type: String(a?.accountType ?? a?.type ?? '').slice(0, 20) || null }))
    .filter(a => ACCOUNT_RE.test(a.accountSeq)).slice(0, 10);
  return { ok: true, accounts };
}

export async function fetchTossHoldings(env, accountSeq, opts) {
  if (!ACCOUNT_RE.test(String(accountSeq || ''))) return { ok: false, code: 'ACCOUNT_REQUIRED' };
  const r = await relayGet(env, `/v1/holdings?account=${encodeURIComponent(accountSeq)}`, opts);
  if (!r.ok) return r;
  let normalized;
  try { normalized = normalizeTossReadOnlyHoldings(r.data); } catch { return { ok: false, code: 'TOSS_HOLDINGS_INVALID' }; }
  if (!normalized?.accepted) return { ok: false, code: String(normalized?.reason || 'TOSS_HOLDINGS_INVALID').slice(0, 60) };
  return { ok: true, holdings: normalized };
}

export async function fetchTossPrices(env, symbols = [], opts) {
  const list = [...new Set((Array.isArray(symbols) ? symbols : []).map(s => String(s || '').trim().toUpperCase()).filter(s => SYMBOL_RE.test(s)))].slice(0, 50);
  if (!list.length) return { ok: false, code: 'INVALID_SYMBOL' };
  const r = await relayGet(env, `/v1/prices?symbols=${list.join(',')}`, opts);
  return r.ok ? { ok: true, raw: r.data } : r;
}

// Public, data-free status for the Control API: no account, price, key or token values.
export async function tossRelayHealth(env, { fetchImpl = fetch } = {}) {
  const cfg = tossRelayConfig(env);
  const pushSecretReady = String(env.TOSS_RELAY_SHARED_SECRET || '').length >= 32;
  const out = { ok: true, schema: TOSS_RELAY_SCHEMA, enabled: cfg.enabled, mode: cfg.base ? 'pull' : 'push', pushReady: cfg.enabled && pushSecretReady, pushSecretPresent: pushSecretReady, lastSnapshot: env.DB ? await readTossSnapshotSummary(env) : null, relays: env.DB ? await readTossRelaySummary(env) : null, relayConfigured: cfg.configured, relayReachable: null, tossConfigured: null, orders: String(env.INVEST_LIVE_STAGE1_ENABLED || '') === 'true' ? 'owner-approved-stage1-only' : 'impossible' };
  if (!cfg.configured) return out;
  try {
    const res = await fetchImpl(cfg.base + '/health', { method: 'GET', redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000) });
    const data = await res.json().catch(() => null);
    out.relayReachable = res.ok && data?.service === 'ekodi-toss-readonly-relay';
    out.tossConfigured = out.relayReachable ? Boolean(data?.configured) : null;
  } catch { out.relayReachable = false; }
  return out;
}

export async function handleTossRelayHealth(request, env) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path !== '/api/control/invest/toss-relay/health') return null;
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  if (request.method !== 'GET') return new Response(JSON.stringify({ ok: false, error: 'METHOD_NOT_ALLOWED' }), { status: 405, headers });
  return new Response(JSON.stringify(await tossRelayHealth(env)), { status: 200, headers });
}
