// EKODI-MAIL-AGENT-ACCESS-001 (2026-12-10 대표 지시)
// "이메일도 에코디 계정금고에서 관리하고, 필요하면 승인을 통해 에코디 작업을 위해 사용할 수 있게 해"
//
// 에코디 메일에 연결된 계정을 AI(에코디 작업 수행자)가 쓰려면 반드시 계정 관리자의 승인을 거친다.
// - 요청: AI가 계정·목적·발신 도메인(최대 5개)·기간을 적어 요청한다. 요청 순간 받은 요청토큰은 승인 전에는 아무 권한이 없다.
// - 알림: 요청이 오면 운영자 휴대폰으로 승인 화면 링크를 보낸다.
// - 승인: 로그인한 계정 관리자만 승인·거절·회수한다. 승인 시 도메인·기간을 좁힐 수만 있다(넓힐 수 없음).
// - 사용: 읽기 전용. 승인된 발신 도메인의 메일만 목록·본문을 볼 수 있고(검색식 + 발신자 재검사 이중 차단),
//         첨부파일 내려받기·발송·삭제·라벨 변경은 없다. 최대 30일 뒤 자동 만료, 하루 200회 상한, 모든 사용은 기록.
// - 개인 무료메일 도메인(gmail.com 등)은 사람 단위가 아니라 사실상 전체 메일이 되므로 허용하지 않는다.
import { googleAccessForAccount } from './mail-control.js';
import { hasGoogleReadScope, listGoogleMailMessages, getGoogleMailMessage } from './mail-google-adapter.js';
import { sendOperatorPush } from './operator-push.js';

export const AGENT_PREFIX = '/api/mail/control/agent';
export const AGENT_NAMES = Object.freeze(['claude', 'gpt', 'gemini', 'ekodi']);
export const MAX_GRANT_DAYS = 30;
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000;
export const DAILY_USE_LIMIT = 200;
const MAX_DOMAINS = 5;
const MAX_PENDING_PER_ACCOUNT = 3;
const MAX_PENDING_TOTAL = 20;
const BROAD_DOMAINS = new Set(['gmail.com', 'googlemail.com', 'naver.com', 'daum.net', 'hanmail.net', 'kakao.com', 'nate.com',
  'outlook.com', 'hotmail.com', 'live.com', 'yahoo.com', 'icloud.com', 'me.com', 'proton.me', 'protonmail.com']);
const APPROVE_PATH = '/mail/admin#agent';

const clean = (v, max = 200) => String(v ?? '').replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

export function normalizeDomains(input) {
  const raw = Array.isArray(input) ? input : String(input || '').split(/[\s,]+/);
  const out = [];
  for (const item of raw) {
    const d = String(item || '').trim().toLowerCase().replace(/^@/, '');
    if (!d) continue;
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(d)) return { error: 'INVALID_DOMAIN', domain: d };
    if (BROAD_DOMAINS.has(d)) return { error: 'BROAD_DOMAIN_NOT_ALLOWED', domain: d };
    if (!out.includes(d)) out.push(d);
  }
  if (!out.length) return { error: 'DOMAIN_REQUIRED' };
  if (out.length > MAX_DOMAINS) return { error: 'TOO_MANY_DOMAINS' };
  return { domains: out };
}

export function senderDomain(fromHeader) {
  const s = String(fromHeader || '');
  const angle = s.match(/<([^<>\s]+@[^<>\s]+)>/);
  const addr = angle ? angle[1] : (s.match(/[^\s<>"']+@[^\s<>"']+/) || [''])[0];
  const at = addr.lastIndexOf('@');
  return at > 0 ? addr.slice(at + 1).toLowerCase().replace(/[>.]+$/, '') : '';
}

export function domainAllowed(fromHeader, domains) {
  const d = senderDomain(fromHeader);
  return Boolean(d) && domains.some((x) => d === x || d.endsWith(`.${x}`));
}

/** 승인 범위를 벗어날 수 없는 Gmail 검색식. 괄호·중괄호를 제거해 발신자 조건을 깨지 못하게 한다. */
export function scopedQuery(domains, userQuery = '') {
  const extra = clean(userQuery, 120).replace(/[(){}]/g, ' ').replace(/\s+/g, ' ').trim();
  const base = `from:(${domains.join(' OR ')})`;
  return extra ? `${base} (${extra})` : base;
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: {
    'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer'
  } });
}
const fail = (code, message, status) => json({ ok: false, code, error: message }, status);

function bearer(request) {
  const v = String(request.headers.get('authorization') || '');
  return v.toLowerCase().startsWith('bearer ') ? v.slice(7).trim() : '';
}

export function newAgentToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return `ekma_${btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(token)));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function ensureAgentSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS mail_agent_grants (
    id TEXT PRIMARY KEY, account_id INTEGER NOT NULL, account_email TEXT NOT NULL, agent TEXT NOT NULL, purpose TEXT NOT NULL,
    sender_domains TEXT NOT NULL, days INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending', token_hash TEXT NOT NULL UNIQUE,
    requested_at TEXT NOT NULL, decided_at TEXT, decided_by TEXT, expires_at TEXT, last_used_at TEXT,
    use_count INTEGER NOT NULL DEFAULT 0, use_day TEXT, use_day_count INTEGER NOT NULL DEFAULT 0)`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_mail_agent_grants_account ON mail_agent_grants(account_id, status)').run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS mail_agent_access_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT, grant_id TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', at TEXT NOT NULL)`).run();
}

/** 저장된 상태에 시간 경과를 반영한 실제 상태. */
export function effectiveStatus(row, now = Date.now()) {
  if (!row) return 'missing';
  if (row.status === 'pending' && now - Date.parse(row.requested_at) > PENDING_TTL_MS) return 'expired';
  if (row.status === 'approved' && (!row.expires_at || now >= Date.parse(row.expires_at))) return 'expired';
  return row.status;
}

function publicGrant(row, now = Date.now()) {
  return {
    id: row.id, accountId: Number(row.account_id), accountEmail: row.account_email, agent: row.agent, purpose: row.purpose,
    senderDomains: JSON.parse(row.sender_domains || '[]'), days: Number(row.days), status: effectiveStatus(row, now),
    requestedAt: row.requested_at, decidedAt: row.decided_at || null, decidedBy: row.decided_by || '', expiresAt: row.expires_at || null,
    lastUsedAt: row.last_used_at || null, useCount: Number(row.use_count || 0)
  };
}

async function log(db, grantId, action, detail = '') {
  await db.prepare('INSERT INTO mail_agent_access_log (grant_id, action, detail, at) VALUES (?,?,?,?)').bind(grantId, action, clean(detail, 300), new Date().toISOString()).run();
}

async function createRequest(request, env, deps) {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('JSON_REQUIRED', 'JSON 요청이 필요합니다.', 400);
  const agent = clean(body.agent, 20).toLowerCase();
  if (!AGENT_NAMES.includes(agent)) return fail('AGENT_NOT_ALLOWED', '등록된 에코디 작업 AI만 요청할 수 있습니다.', 400);
  const purpose = clean(body.purpose, 200);
  if (purpose.length < 5) return fail('PURPOSE_REQUIRED', '사용 목적을 적어 주세요.', 400);
  const doms = normalizeDomains(body.senderDomains ?? body.sender_domains);
  if (doms.error) return fail(doms.error, '발신 도메인을 확인해 주세요.', 400);
  const days = Math.max(1, Math.min(MAX_GRANT_DAYS, Number.parseInt(body.days, 10) || 7));
  const email = clean(body.accountEmail ?? body.account_email, 200).toLowerCase();
  const account = await env.DB.prepare("SELECT id, email_address, provider, connection_status FROM mail_accounts WHERE lower(email_address)=? AND enabled=1 ORDER BY id LIMIT 1").bind(email).first();
  if (!account || account.provider !== 'gmail' || account.connection_status !== 'connected') return fail('ACCOUNT_NOT_AVAILABLE', '연결된 에코디 메일 계정이 아닙니다.', 404);
  const nowIso = new Date().toISOString();
  const since = new Date(Date.now() - PENDING_TTL_MS).toISOString();
  const pendingAccount = await env.DB.prepare("SELECT COUNT(*) n FROM mail_agent_grants WHERE account_id=? AND status='pending' AND requested_at>?").bind(account.id, since).first();
  const pendingTotal = await env.DB.prepare("SELECT COUNT(*) n FROM mail_agent_grants WHERE status='pending' AND requested_at>?").bind(since).first();
  if (Number(pendingAccount?.n || 0) >= MAX_PENDING_PER_ACCOUNT || Number(pendingTotal?.n || 0) >= MAX_PENDING_TOTAL) return fail('TOO_MANY_PENDING', '승인 대기 중인 요청이 많습니다. 기존 요청을 먼저 처리해 주세요.', 429);
  const token = newAgentToken();
  const id = `mag_${crypto.randomUUID().replaceAll('-', '')}`;
  await env.DB.prepare(`INSERT INTO mail_agent_grants (id, account_id, account_email, agent, purpose, sender_domains, days, status, token_hash, requested_at)
    VALUES (?,?,?,?,?,?,?, 'pending', ?, ?)`).bind(id, account.id, account.email_address, agent, purpose, JSON.stringify(doms.domains), days, await hashToken(token), nowIso).run();
  await log(env.DB, id, 'request', `${agent} ${doms.domains.join(',')} ${days}d`);
  let notified = false;
  try {
    const push = await (deps.sendPush || sendOperatorPush)(env, {
      title: 'AI 메일 사용 승인 요청',
      body: `${agent} · ${account.email_address} · ${doms.domains.join(', ')} · ${days}일 — ${purpose}`.slice(0, 180),
      targetPath: APPROVE_PATH
    });
    notified = Boolean(push?.sent || push?.ok || push?.delivered);
  } catch (error) { console.error('EKODI mail agent push', error?.message || error); }
  return json({ ok: true, requestId: id, status: 'pending', token, approveUrl: `https://ekodi.kr${APPROVE_PATH}`, notified,
    note: '요청토큰은 승인 전에는 아무 권한이 없습니다. 승인되면 같은 토큰으로 읽기 전용 조회가 가능합니다.' }, 201);
}

async function grantFromToken(request, env) {
  const token = bearer(request);
  if (!/^ekma_[A-Za-z0-9_-]{40,}$/.test(token)) return { error: fail('TOKEN_REQUIRED', '요청토큰이 필요합니다.', 401) };
  const row = await env.DB.prepare('SELECT * FROM mail_agent_grants WHERE token_hash=?').bind(await hashToken(token)).first();
  if (!row) return { error: fail('TOKEN_UNKNOWN', '알 수 없는 요청토큰입니다.', 401) };
  return { row };
}

async function useGrant(env, row, action, detail) {
  const status = effectiveStatus(row);
  if (status !== 'approved') return fail(status === 'pending' ? 'APPROVAL_PENDING' : 'GRANT_NOT_ACTIVE', status === 'pending' ? '아직 승인되지 않았습니다.' : '사용 승인이 없거나 만료되었습니다.', 403);
  const today = new Date().toISOString().slice(0, 10);
  const dayCount = row.use_day === today ? Number(row.use_day_count || 0) : 0;
  if (dayCount >= DAILY_USE_LIMIT) return fail('DAILY_LIMIT', '오늘 사용 한도를 넘었습니다.', 429);
  const nowIso = new Date().toISOString();
  await env.DB.prepare('UPDATE mail_agent_grants SET use_count=use_count+1, use_day=?, use_day_count=?, last_used_at=? WHERE id=?').bind(today, dayCount + 1, nowIso, row.id).run();
  await log(env.DB, row.id, action, detail);
  return null;
}

async function accountAuth(env, row) {
  const account = await env.DB.prepare('SELECT * FROM mail_accounts WHERE id=? AND enabled=1').bind(row.account_id).first();
  if (!account || account.connection_status !== 'connected' || account.provider !== 'gmail') throw Object.assign(new Error('MAIL_ACCOUNT_NOT_CONNECTED'), { code: 'MAIL_ACCOUNT_NOT_CONNECTED', status: 409 });
  const auth = await googleAccessForAccount(env, env.DB, account);
  if (!hasGoogleReadScope(auth.scopes)) throw Object.assign(new Error('MAIL_READ_SCOPE_REQUIRED'), { code: 'MAIL_READ_SCOPE_REQUIRED', status: 409 });
  return auth;
}

async function agentStatus(request, env) {
  const { row, error } = await grantFromToken(request, env);
  if (error) return error;
  return json({ ok: true, grant: publicGrant(row) });
}

async function agentMessages(request, env, deps, url) {
  const { row, error } = await grantFromToken(request, env);
  if (error) return error;
  const domains = JSON.parse(row.sender_domains || '[]');
  const q = scopedQuery(domains, url.searchParams.get('q') || '');
  const blocked = await useGrant(env, row, 'list', q);
  if (blocked) return blocked;
  try {
    const auth = await (deps.accountAuth || accountAuth)(env, row);
    const data = await (deps.listMessages || listGoogleMailMessages)(auth.accessToken, { q, pageToken: url.searchParams.get('pageToken') || '', maxResults: Math.min(20, Number(url.searchParams.get('maxResults')) || 20), inboxOnly: false });
    const messages = (data.messages || []).filter((m) => domainAllowed(m.from, domains));
    return json({ ok: true, scope: { accountEmail: row.account_email, senderDomains: domains, expiresAt: row.expires_at }, messages, nextPageToken: data.nextPageToken || null });
  } catch (err) {
    console.error('EKODI mail agent list', err?.message || err);
    return fail(String(err?.code || 'MAIL_LIST_FAILED'), '메일 목록을 불러오지 못했습니다.', Number(err?.status) || 502);
  }
}

async function agentMessage(request, env, deps, messageId) {
  const { row, error } = await grantFromToken(request, env);
  if (error) return error;
  const domains = JSON.parse(row.sender_domains || '[]');
  const blocked = await useGrant(env, row, 'read', messageId);
  if (blocked) return blocked;
  try {
    const auth = await (deps.accountAuth || accountAuth)(env, row);
    const message = await (deps.getMessage || getGoogleMailMessage)(auth.accessToken, messageId);
    if (!domainAllowed(message?.from, domains)) {
      await log(env.DB, row.id, 'read_denied', messageId);
      return fail('OUT_OF_SCOPE', '승인 범위 밖의 메일입니다.', 404);
    }
    const { attachments = [], ...rest } = message;
    return json({ ok: true, message: { ...rest, attachments: attachments.map((a) => ({ filename: a.filename, mimeType: a.mimeType, size: a.size })) } });
  } catch (err) {
    console.error('EKODI mail agent read', err?.message || err);
    return fail(String(err?.code || 'MAIL_DETAIL_FAILED'), '메일 본문을 불러오지 못했습니다.', Number(err?.status) || 502);
  }
}

async function managedAccountIds(env, actor, deps) {
  const rows = await env.DB.prepare("SELECT DISTINCT account_id FROM mail_agent_grants").all();
  const ids = [];
  for (const r of rows.results || []) {
    const access = await deps.accountAccess(env.DB, actor, r.account_id);
    if (access?.permissions?.manage) ids.push(Number(r.account_id));
  }
  return ids;
}

async function listForManager(request, env, deps) {
  const actor = await deps.mailActor(request, env);
  if (!actor) return fail('AUTH_REQUIRED', '로그인이 필요합니다.', 401);
  const ids = await managedAccountIds(env, actor, deps);
  if (!ids.length) return json({ ok: true, grants: [] });
  const rows = await env.DB.prepare(`SELECT * FROM mail_agent_grants WHERE account_id IN (${ids.map(() => '?').join(',')}) ORDER BY requested_at DESC LIMIT 50`).bind(...ids).all();
  return json({ ok: true, grants: (rows.results || []).map((r) => publicGrant(r)) });
}

async function decide(request, env, deps, grantId) {
  const actor = await deps.mailActor(request, env);
  if (!actor) return fail('AUTH_REQUIRED', '로그인이 필요합니다.', 401);
  const row = await env.DB.prepare('SELECT * FROM mail_agent_grants WHERE id=?').bind(grantId).first();
  if (!row) return fail('NOT_FOUND', '요청을 찾을 수 없습니다.', 404);
  const access = await deps.accountAccess(env.DB, actor, row.account_id);
  if (!access?.permissions?.manage) return fail('FORBIDDEN', '이 메일 계정의 관리 권한이 없습니다.', 403);
  const body = await request.json().catch(() => ({}));
  const decision = clean(body?.decision, 10);
  const status = effectiveStatus(row);
  const nowIso = new Date().toISOString();
  if (decision === 'approve') {
    if (status !== 'pending') return fail('NOT_PENDING', '대기 중인 요청만 승인할 수 있습니다.', 409);
    const requested = JSON.parse(row.sender_domains || '[]');
    let domains = requested;
    if (body.senderDomains) {
      const narrowed = normalizeDomains(body.senderDomains);
      if (narrowed.error) return fail(narrowed.error, '발신 도메인을 확인해 주세요.', 400);
      if (narrowed.domains.some((d) => !requested.includes(d))) return fail('SCOPE_WIDENING', '요청보다 넓게 승인할 수 없습니다.', 400);
      domains = narrowed.domains;
    }
    const days = Math.max(1, Math.min(Number(row.days), Number.parseInt(body.days, 10) || Number(row.days)));
    const expires = new Date(Date.now() + days * 86400000).toISOString();
    await env.DB.prepare("UPDATE mail_agent_grants SET status='approved', sender_domains=?, days=?, decided_at=?, decided_by=?, expires_at=? WHERE id=? AND status='pending'")
      .bind(JSON.stringify(domains), days, nowIso, actor.email, expires, row.id).run();
    await log(env.DB, row.id, 'approve', `${actor.email} ${domains.join(',')} ${days}d`);
  } else if (decision === 'deny') {
    if (status !== 'pending') return fail('NOT_PENDING', '대기 중인 요청만 거절할 수 있습니다.', 409);
    await env.DB.prepare("UPDATE mail_agent_grants SET status='denied', decided_at=?, decided_by=? WHERE id=?").bind(nowIso, actor.email, row.id).run();
    await log(env.DB, row.id, 'deny', actor.email);
  } else if (decision === 'revoke') {
    if (!['approved', 'pending'].includes(row.status)) return fail('NOT_ACTIVE', '이미 끝난 승인입니다.', 409);
    await env.DB.prepare("UPDATE mail_agent_grants SET status='revoked', decided_at=?, decided_by=? WHERE id=?").bind(nowIso, actor.email, row.id).run();
    await log(env.DB, row.id, 'revoke', actor.email);
  } else {
    return fail('INVALID_DECISION', 'approve·deny·revoke 중 하나여야 합니다.', 400);
  }
  const fresh = await env.DB.prepare('SELECT * FROM mail_agent_grants WHERE id=?').bind(row.id).first();
  return json({ ok: true, grant: publicGrant(fresh) });
}

/** handleMailControl 안에서 호출된다. 이 경로가 아니면 null. */
export async function handleMailAgentAccess(request, env, deps = {}) {
  const url = new URL(request.url);
  if (url.pathname !== AGENT_PREFIX && !url.pathname.startsWith(`${AGENT_PREFIX}/`)) return null;
  await ensureAgentSchema(env.DB);
  const sub = url.pathname.slice(AGENT_PREFIX.length);
  if (sub === '/requests' && request.method === 'POST') return createRequest(request, env, deps);
  if (sub === '/requests' && request.method === 'GET') return listForManager(request, env, deps);
  const decideMatch = sub.match(/^\/requests\/(mag_[a-f0-9]{32})\/decision$/);
  if (decideMatch && request.method === 'POST') return decide(request, env, deps, decideMatch[1]);
  if (sub === '/status' && request.method === 'GET') return agentStatus(request, env);
  if (sub === '/messages' && request.method === 'GET') return agentMessages(request, env, deps, url);
  const msgMatch = sub.match(/^\/messages\/([A-Za-z0-9_-]{5,128})$/);
  if (msgMatch && request.method === 'GET') return agentMessage(request, env, deps, msgMatch[1]);
  return fail('NOT_FOUND', '지원하지 않는 경로입니다.', 404);
}
