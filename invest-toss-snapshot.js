// EKODI Invest: receive read-only Toss snapshots pushed by the owner's home/church PC
// (INVEST-TOSS-RELAY-002). The PC holds the Toss credentials and its public IP is the one Toss
// allow-lists; this Worker only verifies, normalizes and stores. Nothing here can place an order.
import { normalizeTossReadOnlyHoldings } from './invest-toss-holdings-normalizer.js';

export const TOSS_PUSH_PATH = '/api/control/invest/toss-snapshot';
const MAX_BODY = 1_500_000;
const MAX_SKEW_MS = 120_000;
const ACCOUNT_RE = /^[0-9A-Za-z_-]{1,40}$/;
const CODE_RE = /^[A-Z0-9_]{3,40}$/;
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

export async function signPushBodyWeb(secret, timestamp, nonce, bodyText) {
  const bodyHash = hex(await crypto.subtle.digest('SHA-256', enc.encode(bodyText)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${nonce}.POST.${TOSS_PUSH_PATH}.${bodyHash}`)));
}
function equalHex(a, b) {
  if (!/^[0-9a-f]{64}$/.test(a) || !/^[0-9a-f]{64}$/.test(b)) return false;
  let d = 0; for (let i = 0; i < 64; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0;
}
const json = (status, obj) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

// Pure: validate and reduce a pushed snapshot to what EKODI keeps.
export function reduceSnapshot(body) {
  if (!body || body.schema !== 'ekodi.invest.toss-push-snapshot.v1' || !Array.isArray(body.accounts) || body.accounts.length > 3) return { ok: false, code: 'SNAPSHOT_INVALID' };
  const collected = Date.parse(body.collectedAt || '');
  if (!Number.isFinite(collected)) return { ok: false, code: 'SNAPSHOT_INVALID' };
  const status = body.status === 'ok' ? 'ok' : 'failed';
  const code = body.code == null ? null : (CODE_RE.test(String(body.code)) ? String(body.code) : 'RELAY_ERROR');
  const accounts = [];
  let positions = 0;
  for (const a of body.accounts) {
    if (!ACCOUNT_RE.test(String(a?.accountSeq || ''))) return { ok: false, code: 'SNAPSHOT_ACCOUNT_INVALID' };
    const n = a.holdings ? normalizeTossReadOnlyHoldings(a.holdings) : null;
    const accepted = Boolean(n?.accepted);
    if (accepted) positions += n.positions.length;
    accounts.push({ accountSeq: String(a.accountSeq), type: typeof a.type === 'string' ? a.type.slice(0, 20) : null,
      holdingsStatus: Number.isInteger(a.holdingsStatus) ? a.holdingsStatus : null,
      holdings: accepted ? { totals: n.holdingsTotals, positions: n.positions } : null,
      rejected: accepted ? null : (n?.reason || (a.holdings ? 'TOSS_HOLDINGS_INVALID' : 'NO_HOLDINGS')) });
  }
  return { ok: true, snapshot: { schema: 'ekodi.invest.toss-snapshot.v1', collectedAt: new Date(collected).toISOString(), status, code, accounts, readOnly: true, liveOrdersEnabled: false }, positions };
}

export async function handleTossSnapshotPush(request, env, { now = Date.now() } = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path !== TOSS_PUSH_PATH) return null;
  if (request.method !== 'POST') return json(405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
  const secret = String(env.TOSS_RELAY_SHARED_SECRET || '');
  if (String(env.INVEST_TOSS_READONLY_ENABLED || '') !== 'true' || secret.length < 32) return json(503, { ok: false, code: 'TOSS_READONLY_DISABLED' });
  if (!env.DB) return json(503, { ok: false, code: 'DATABASE_UNAVAILABLE' });
  const ts = request.headers.get('x-ekodi-timestamp') || '', nonce = request.headers.get('x-ekodi-nonce') || '', sig = request.headers.get('x-ekodi-signature') || '';
  if (!/^[0-9]{13}$/.test(ts) || Math.abs(now - Number(ts)) > MAX_SKEW_MS) return json(401, { ok: false, code: 'STALE_OR_INVALID_TIMESTAMP' });
  if (!/^[0-9a-f]{32}$/.test(nonce)) return json(401, { ok: false, code: 'INVALID_NONCE' });
  const len = Number(request.headers.get('content-length') || 0);
  if (len > MAX_BODY) return json(413, { ok: false, code: 'BODY_TOO_LARGE' });
  const text = await request.text();
  if (text.length > MAX_BODY) return json(413, { ok: false, code: 'BODY_TOO_LARGE' });
  if (!equalHex(await signPushBodyWeb(secret, ts, nonce, text), sig)) return json(401, { ok: false, code: 'INVALID_SIGNATURE' });
  const iso = new Date(now).toISOString();
  try {
    await env.DB.prepare(`DELETE FROM investment_toss_push_nonces WHERE seen_at < ?`).bind(new Date(now - 3600e3).toISOString()).run();
    const r = await env.DB.prepare(`INSERT OR IGNORE INTO investment_toss_push_nonces(nonce,seen_at) VALUES(?,?)`).bind(nonce, iso).run();
    if (Number(r?.meta?.changes || 0) !== 1) return json(401, { ok: false, code: 'REPLAYED_NONCE' });
  } catch { return json(503, { ok: false, code: 'SCHEMA_NOT_READY' }); }
  let body; try { body = JSON.parse(text); } catch { return json(400, { ok: false, code: 'SNAPSHOT_INVALID' }); }
  const red = reduceSnapshot(body);
  if (!red.ok) return json(400, { ok: false, code: red.code });
  const s = red.snapshot;
  await env.DB.prepare(`INSERT INTO investment_toss_snapshots(received_at,collected_at,status,error_code,accounts,positions,snapshot_json) VALUES(?,?,?,?,?,?,?)`)
    .bind(iso, s.collectedAt, s.status, s.code, s.accounts.length, red.positions, JSON.stringify(s)).run();
  // Keep ~30 days of half-hourly snapshots at most.
  await env.DB.prepare(`DELETE FROM investment_toss_snapshots WHERE id NOT IN (SELECT id FROM investment_toss_snapshots ORDER BY id DESC LIMIT 800)`).run();
  return json(200, { ok: true, status: s.status, accounts: s.accounts.length, positions: red.positions });
}

// Data-free summary for the public health route (no symbols, amounts or account ids).
export async function readTossSnapshotSummary(env) {
  try {
    const row = await env.DB.prepare(`SELECT received_at,collected_at,status,error_code,accounts,positions FROM investment_toss_snapshots ORDER BY id DESC LIMIT 1`).first();
    return row ? { receivedAt: row.received_at, collectedAt: row.collected_at, status: row.status, code: row.error_code || null, accounts: row.accounts, positions: row.positions } : null;
  } catch { return null; }
}
