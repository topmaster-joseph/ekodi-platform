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

export async function signPushBodyWeb(secret, timestamp, nonce, bodyText, path = TOSS_PUSH_PATH) {
  const bodyHash = hex(await crypto.subtle.digest('SHA-256', enc.encode(bodyText)));
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(`${timestamp}.${nonce}.POST.${path}.${bodyHash}`)));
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
  const v = await verifySignedPost(request, env, now, TOSS_PUSH_PATH);
  if (v.response) return v.response;
  const { text, iso } = v;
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


// Shared verification for every signed PC→EKODI POST: enabled flag, HMAC over body hash and path,
// 2-minute clock window, one-time nonce.
export async function verifySignedPost(request, env, now, path) {
  const secret = String(env.TOSS_RELAY_SHARED_SECRET || '');
  if (String(env.INVEST_TOSS_READONLY_ENABLED || '') !== 'true' || secret.length < 32) return { response: json(503, { ok: false, code: 'TOSS_READONLY_DISABLED' }) };
  if (!env.DB) return { response: json(503, { ok: false, code: 'DATABASE_UNAVAILABLE' }) };
  const ts = request.headers.get('x-ekodi-timestamp') || '', nonce = request.headers.get('x-ekodi-nonce') || '', sig = request.headers.get('x-ekodi-signature') || '';
  if (!/^[0-9]{13}$/.test(ts) || Math.abs(now - Number(ts)) > MAX_SKEW_MS) return { response: json(401, { ok: false, code: 'STALE_OR_INVALID_TIMESTAMP' }) };
  if (!/^[0-9a-f]{32}$/.test(nonce)) return { response: json(401, { ok: false, code: 'INVALID_NONCE' }) };
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return { response: json(413, { ok: false, code: 'BODY_TOO_LARGE' }) };
  const text = await request.text();
  if (text.length > MAX_BODY) return { response: json(413, { ok: false, code: 'BODY_TOO_LARGE' }) };
  if (!equalHex(await signPushBodyWeb(secret, ts, nonce, text, path), sig)) return { response: json(401, { ok: false, code: 'INVALID_SIGNATURE' }) };
  const iso = new Date(now).toISOString();
  try {
    await env.DB.prepare(`DELETE FROM investment_toss_push_nonces WHERE seen_at < ?`).bind(new Date(now - 3600e3).toISOString()).run();
    const r = await env.DB.prepare(`INSERT OR IGNORE INTO investment_toss_push_nonces(nonce,seen_at) VALUES(?,?)`).bind(nonce, iso).run();
    if (Number(r?.meta?.changes || 0) !== 1) return { response: json(401, { ok: false, code: 'REPLAYED_NONCE' }) };
  } catch { return { response: json(503, { ok: false, code: 'SCHEMA_NOT_READY' }) }; }
  return { text, iso };
}

// ---- Multi-PC lease (INVEST-TOSS-RELAY-003) -------------------------------------------------
export const TOSS_LEASE_PATH = '/api/control/invest/toss-lease';
export const LEASE_TTL_MS = 45 * 60e3;
const RELAY_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;
const IPV4_RE = /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/;
const IPV6_RE = /^[0-9a-fA-F:]{2,39}$/;
export const validPublicIp = ip => typeof ip === 'string' && (IPV4_RE.test(ip) || (ip.includes(':') && IPV6_RE.test(ip)));

// operator-notify.js imports cloudflare:workers, so it is loaded lazily (keeps this module Node-testable).
const defaultNotify = (env, notice) => import('./operator-notify.js').then(m => m.sendOperatorNotice(env, notice));
export async function handleTossLease(request, env, { now = Date.now(), notify = defaultNotify } = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path !== TOSS_LEASE_PATH) return null;
  if (request.method !== 'POST') return json(405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
  const v = await verifySignedPost(request, env, now, TOSS_LEASE_PATH);
  if (v.response) return v.response;
  let body; try { body = JSON.parse(v.text); } catch { return json(400, { ok: false, code: 'LEASE_INVALID' }); }
  const relayId = String(body?.relayId || '');
  if (!RELAY_ID_RE.test(relayId)) return json(400, { ok: false, code: 'RELAY_ID_INVALID' });
  const publicIp = validPublicIp(body?.publicIp) ? body.publicIp : null;
  const lastCode = body?.lastCode == null ? null : (CODE_RE.test(String(body.lastCode)) ? String(body.lastCode) : 'RELAY_ERROR');
  const iso = v.iso, until = new Date(now + LEASE_TTL_MS).toISOString();
  const prev = await env.DB.prepare(`SELECT public_ip,alerted_ip FROM investment_toss_relays WHERE relay_id=?`).bind(relayId).first();
  await env.DB.prepare(`INSERT INTO investment_toss_relays(relay_id,last_seen_at,public_ip,last_code) VALUES(?,?,?,?)
    ON CONFLICT(relay_id) DO UPDATE SET last_seen_at=excluded.last_seen_at,public_ip=COALESCE(excluded.public_ip,investment_toss_relays.public_ip),last_code=excluded.last_code`)
    .bind(relayId, iso, publicIp, lastCode).run();
  // Toss has no API to change the allow-list, so the owner gets one phone alert per new blocked IP.
  let alerted = false;
  if (lastCode === 'TOSS_IP_NOT_ALLOWED' && publicIp && prev?.alerted_ip !== publicIp) {
    const sent = await notify(env, { source: 'invest', subject: '토스 허용 IP 등록 필요',
      lines: [`PC ${relayId} 의 새 공인 IP: ${publicIp}`, '토스증권 PC웹 > 설정 > Open API > 허용 IP 에 이 IP를 추가해 주세요.', '다른 PC가 켜져 있으면 그 PC가 이어서 조회합니다.'],
      link: 'https://ekodi.kr/api/control/invest/toss-relay/health' }).catch(() => ({ ok: false }));
    alerted = Boolean(sent?.ok);
    if (alerted) await env.DB.prepare(`UPDATE investment_toss_relays SET alerted_ip=?,alerted_at=? WHERE relay_id=?`).bind(publicIp, iso, relayId).run();
  }
  // Heartbeat (outside market hours / install test): record presence only, never touch the lease.
  if (body?.heartbeat === true) return json(200, { ok: true, granted: false, heartbeat: true, alerted });
  await env.DB.prepare(`INSERT OR IGNORE INTO investment_toss_relay_lease(id,holder,expires_at,updated_at) VALUES(1,NULL,?,?)`).bind(iso, iso).run();
  if (body?.release === true) {
    await env.DB.prepare(`UPDATE investment_toss_relay_lease SET holder=NULL,expires_at=?,updated_at=? WHERE id=1 AND holder=?`).bind(iso, iso, relayId).run();
    return json(200, { ok: true, granted: false, released: true, alerted });
  }
  const r = await env.DB.prepare(`UPDATE investment_toss_relay_lease SET holder=?,expires_at=?,updated_at=? WHERE id=1 AND (holder IS NULL OR holder=? OR expires_at<?)`)
    .bind(relayId, until, iso, relayId, iso).run();
  const granted = Number(r?.meta?.changes || 0) === 1;
  return json(200, { ok: true, granted, leaseUntil: granted ? until : null, alerted });
}

// Data-free relay summary for the public health route (no hostnames, no IPs).
export async function readTossRelaySummary(env, now = Date.now()) {
  try {
    const since = new Date(now - 15 * 60e3).toISOString();
    const online = await env.DB.prepare(`SELECT COUNT(*) AS n FROM investment_toss_relays WHERE last_seen_at>=?`).bind(since).first();
    const total = await env.DB.prepare(`SELECT COUNT(*) AS n FROM investment_toss_relays`).first();
    const lease = await env.DB.prepare(`SELECT holder,expires_at FROM investment_toss_relay_lease WHERE id=1`).first();
    const last = await env.DB.prepare(`SELECT last_seen_at,last_code FROM investment_toss_relays ORDER BY last_seen_at DESC LIMIT 1`).first();
    return { relaysRegistered: Number(total?.n || 0), relaysOnline: Number(online?.n || 0), activeRelay: Boolean(lease?.holder && lease.expires_at > new Date(now).toISOString()), lastSeenAt: last?.last_seen_at || null, lastCode: last?.last_code || null };
  } catch { return null; }
}

// Data-free summary for the public health route (no symbols, amounts or account ids).
export async function readTossSnapshotSummary(env) {
  try {
    const row = await env.DB.prepare(`SELECT received_at,collected_at,status,error_code,accounts,positions FROM investment_toss_snapshots ORDER BY id DESC LIMIT 1`).first();
    return row ? { receivedAt: row.received_at, collectedAt: row.collected_at, status: row.status, code: row.error_code || null, accounts: row.accounts, positions: row.positions } : null;
  } catch { return null; }
}

// ---- Live stage 1 relay endpoints (INVEST-LIVE-STAGE1-001) ------------------------------------
import { relayClaim, relayReport, stage1Enabled } from './invest-live-stage1.js';
export const TOSS_ORDERS_CLAIM_PATH = '/api/control/invest/toss-orders/claim';
export const TOSS_ORDERS_REPORT_PATH = '/api/control/invest/toss-orders/report';
export async function handleTossOrders(request, env, { now = Date.now(), notify = defaultNotify } = {}) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '');
  if (path !== TOSS_ORDERS_CLAIM_PATH && path !== TOSS_ORDERS_REPORT_PATH) return null;
  if (request.method !== 'POST') return json(405, { ok: false, code: 'METHOD_NOT_ALLOWED' });
  const v = await verifySignedPost(request, env, now, path);
  if (v.response) return v.response;
  let body; try { body = JSON.parse(v.text); } catch { return json(400, { ok: false, code: 'BODY_INVALID' }); }
  const relayId = String(body?.relayId || '');
  if (!RELAY_ID_RE.test(relayId)) return json(400, { ok: false, code: 'RELAY_ID_INVALID' });
  if (path === TOSS_ORDERS_CLAIM_PATH) return json(200, { ok: true, ...(await relayClaim(env.DB, relayId, { now, enabled: stage1Enabled(env) })) });
  const r = await relayReport(env.DB, relayId, body, { now });
  if (r.notice) await notify(env, r.notice).catch(() => null);
  return json(r.ok ? 200 : 400, { ok: r.ok, status: r.status, code: r.code });
}
