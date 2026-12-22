// EKODI-CMD-AUTH-12485 · 소유자 범위 명령 게이트웨이(MCP 불필요)
// 자연어/CLI/HTTPS 명령 → 에코디 통합인증(mailActor) → 권한(1차 세션 또는 위임) → 의도 → 실행 → 저장 → 재조회 검증 → 결과.
// 관리자 명령 API(ai-command-control)를 개방하지 않는다. 이 경로는 요청자 본인 데이터만 다룬다.
// 개인정보(이름·전화·메모)는 원장·로그에 남기지 않는다. 원장에는 의도·상태·항목 ID·검증 결과만 저장한다.
import { mailActor, personKeysOf } from './mail-control.js';
import { mailHubDenied, MAIL_HUB_DENIED_CODE, MAIL_HUB_DENIED_MESSAGE } from './mail-hub-access.js';
import { ensureContactsSchema, loadEntries, normalizeEntry, writeEntry, upsertOwner } from './ekodi-contacts.js';
import { bearerTokenClaims, delegatedClientFromClaims } from './ekodi-authorization.js';
import { applyContactRule, appendLogLines, classifyDuplicate, CONTACT_RULE_PRESETS } from './ekodi-contact-rules.js';

export const USER_COMMAND_PREFIX = '/api/ekodi';
const ALLOWED_ORIGINS = new Set(['https://ekodi.kr']);
const MAX_DELEGATION_DAYS = 90;
export const USER_CAPABILITIES = Object.freeze(['contacts:read', 'contacts:create', 'contacts:update']);
// 삭제·외부전송·결제는 이 경로에서 위임할 수 없다(별도 서비스 권한과 승인 필요).
const FIRST_PARTY_ONLY = new Set(['delegation:manage', 'rules:manage']);
export const PLANNED_SERVICES = Object.freeze(['일정', '이메일', '문서', '교회', '선교회', '교육', '학습', '경영', '비즈', '인쇄', '몰', '사이트 관리', '자동화']);
const LOGIN_URL = 'https://ekodi.kr/my/';
const DELEGATION_URL = 'https://ekodi.kr/mail/contacts/';

const headers = () => ({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: headers() });
const clean = (v, max = 200) => String(v ?? '').replace(/[\0\r\n]/g, ' ').trim().slice(0, max);
async function readJson(request) { try { return await request.json(); } catch { return null; } }

export function authRequired(reason = 'AUTH_REQUIRED') {
  return json({ ok: false, code: 'AUTH_REQUIRED', reason, resolution: { action: 'login', url: LOGIN_URL, cli: 'ekodi auth login', note: '에코디 공식 로그인 후 발급된 세션으로 다시 요청하세요. 비밀번호·OTP·쿠키는 받지 않습니다.' } }, 401);
}

export const tokenClaims = bearerTokenClaims;
export const principalKindFromClaims = delegatedClientFromClaims;

export async function ensureUserCommandSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS ekodi_user_commands (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, idempotency_key TEXT NOT NULL, intent TEXT NOT NULL, state TEXT NOT NULL, principal_kind TEXT NOT NULL, client_id TEXT NOT NULL DEFAULT '', channel TEXT NOT NULL DEFAULT 'https', result_json TEXT NOT NULL DEFAULT '{}', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_ekodi_user_commands_idem ON ekodi_user_commands(owner_key, idempotency_key)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS ekodi_user_delegations (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, client_id TEXT NOT NULL, capabilities_json TEXT NOT NULL, expires_at TEXT NOT NULL, revoked_at TEXT, created_at TEXT NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_ekodi_user_delegations_owner ON ekodi_user_delegations(owner_key, client_id)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_rules (owner_key TEXT PRIMARY KEY, preset TEXT NOT NULL, updated_at TEXT NOT NULL)`),
  ]);
}

const inList = keys => keys.map(() => '?').join(',');

export async function activeDelegation(db, keys, clientId, now = new Date().toISOString()) {
  const row = await db.prepare(`SELECT * FROM ekodi_user_delegations WHERE owner_key IN (${inList(keys)}) AND client_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 1`).bind(...keys, clientId, now).first();
  if (!row) return null;
  let caps = []; try { caps = JSON.parse(row.capabilities_json); } catch {}
  return { id: row.id, clientId: row.client_id, capabilities: caps.filter(c => USER_CAPABILITIES.includes(c)), expiresAt: row.expires_at };
}

export function capabilitiesFor(principal, delegation) {
  if (principal.kind === 'first-party') return [...USER_CAPABILITIES, ...FIRST_PARTY_ONLY];
  return delegation ? delegation.capabilities : [];
}

// 결정적 의도 분석(1차). 중앙 AI는 입력 구조화(사진·손글씨 등)에 쓰고, 실행 권한 판단은 여기서 서버가 한다.
export function parseIntent(text = '', explicit = '') {
  const e = clean(explicit, 40);
  if (['contacts.create', 'contacts.search', 'contacts.list', 'contacts.append'].includes(e)) return e;
  const t = String(text || '');
  if (/주소록|연락처/.test(t)) {
    if (/메모|기록|추가 기록|만남/.test(t) && /추가|덧붙|남겨/.test(t)) return 'contacts.append';
    if (/등록|추가|저장|넣어/.test(t)) return 'contacts.create';
    if (/검색|찾아|조회/.test(t)) return 'contacts.search';
    if (/목록|전체|보여/.test(t)) return 'contacts.list';
  }
  return 'unsupported';
}

const REQUIRED = { 'contacts.create': 'contacts:create', 'contacts.append': 'contacts:update', 'contacts.search': 'contacts:read', 'contacts.list': 'contacts:read' };

async function rulePreset(db, keys) {
  const row = await db.prepare(`SELECT preset FROM contacts_book_rules WHERE owner_key IN (${inList(keys)}) ORDER BY updated_at DESC LIMIT 1`).bind(...keys).first();
  return CONTACT_RULE_PRESETS[row?.preset] ? row.preset : 'plain';
}

function verifyEntry(saved, expected) {
  if (!saved) return { verified: false, reason: 'NOT_FOUND_AFTER_SAVE' };
  const phones = p => (p || []).map(x => x.value).sort().join(',');
  const checks = { name: saved.name === expected.name, phones: phones(saved.phones) === phones(expected.phones), memo: saved.memo === expected.memo };
  return { verified: Object.values(checks).every(Boolean), checks };
}

const mask = name => { const s = String(name || ''); return s.length <= 2 ? s[0] + '*' : s[0] + '*'.repeat(Math.min(4, s.length - 2)) + s.slice(-1); };

export async function executeContactsIntent(db, actor, intent, input = {}, opts = {}) {
  await ensureContactsSchema(db);
  const keys = personKeysOf(actor);
  const entries = await loadEntries(db, keys);
  if (intent === 'contacts.list') return { state: 'verified', result: { count: entries.length, entries: entries.slice(0, 200).map(e => ({ id: e.id, name: e.name, phones: e.phones.map(p => p.value), updatedAt: e.updatedAt })) } };
  if (intent === 'contacts.search') {
    const q = clean(input.query, 60).toLowerCase();
    if (!q) return { state: 'failed', code: 'QUERY_REQUIRED' };
    const digits = q.replace(/\D/g, '');
    const hits = entries.filter(e => e.name.toLowerCase().includes(q) || (digits.length >= 4 && e.phones.some(p => p.value.replace(/\D/g, '').includes(digits))));
    return { state: 'verified', result: { count: hits.length, entries: hits.slice(0, 50).map(e => ({ id: e.id, name: e.name, phones: e.phones.map(p => p.value), memo: e.memo })) } };
  }
  const owner = await upsertOwner(db, actor) ?? await db.prepare('SELECT * FROM contacts_book_owners WHERE owner_key=?').bind(actor.userId).first();
  if (intent === 'contacts.append') {
    const target = entries.find(e => e.id === clean(input.targetId, 40));
    if (!target) return { state: 'failed', code: 'TARGET_NOT_FOUND' };
    const { memo, added, errors } = appendLogLines(target.memo, input.logs || []);
    if (errors.length) return { state: 'failed', code: 'INVALID_LOGS', errors };
    const next = normalizeEntry({ ...target, memo });
    await writeEntry(db, { id: target.id, ownerKey: actor.userId, entry: next, dirty: Boolean(target.google?.linked || owner?.google_account_id) });
    const saved = (await loadEntries(db, keys)).find(e => e.id === target.id);
    const v = verifyEntry(saved, next);
    return { state: v.verified ? 'verified' : 'failed', result: { action: 'memo_appended', entryId: target.id, added: added.length, verification: v } };
  }
  // contacts.create
  const preset = await rulePreset(db, keys);
  const ruled = applyContactRule(preset, input);
  if (!ruled.entry || ruled.errors.length) return { state: 'failed', code: 'INVALID_INPUT', errors: ruled.errors, warnings: ruled.warnings };
  const entry = normalizeEntry({ ...ruled.entry, group: undefined });
  const dup = classifyDuplicate(entries, { ...entry, personName: String(input.name || '').trim() });
  const confirm = clean(input.confirm, 20);
  if (dup.decision === 'NEEDS_CONFIRMATION' && confirm !== 'create_new') {
    return { state: 'human_gate', code: dup.reason, result: { preset, candidates: dup.candidates.map(id => { const e = entries.find(x => x.id === id); return { id, name: opts.maskNames ? mask(e?.name) : e?.name, phoneMatch: dup.reason === 'SAME_PHONE' || dup.reason === 'PHONE_MATCHES_MULTIPLE' }; }), resolve: '같은 사람이면 targetId 와 함께 contacts.append, 다른 사람이면 confirm:"create_new"' }, warnings: ruled.warnings };
  }
  const id = crypto.randomUUID();
  await writeEntry(db, { id, ownerKey: actor.userId, entry, dirty: Boolean(owner?.google_account_id) });
  const saved = (await loadEntries(db, keys)).find(e => e.id === id);
  const v = verifyEntry(saved, entry);
  return { state: v.verified ? 'verified' : 'failed', result: { action: 'created', preset, entryId: id, verification: v, googleSync: owner?.google_account_id ? 'queued' : 'not_linked' }, warnings: ruled.warnings };
}

function ledgerView(row) {
  let result = {}; try { result = JSON.parse(row.result_json); } catch {}
  return { taskId: row.id, intent: row.intent, state: row.state, channel: row.channel, principal: row.principal_kind, createdAt: row.created_at, updatedAt: row.updated_at, result };
}

export async function handleUserCommand(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith(`${USER_COMMAND_PREFIX}/`)) return null;
  const path = url.pathname.slice(USER_COMMAND_PREFIX.length);
  if (!/^\/(auth|commands|delegations|contact-rules)(\/|$)/.test(path)) return null;
  const origin = request.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ ok: false, code: 'ORIGIN_DENIED' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!env.DB) return json({ ok: false, code: 'DB_UNAVAILABLE' }, 503);
  const actor = await mailActor(request, env);
  if (!actor) return authRequired();
  if (!actor.emailVerified) return authRequired('EMAIL_NOT_VERIFIED');
  // EKODI-MAIL-HUB-ACCESS-001: 주소록 명령도 최고관리자 전용(주소록 API 우회 방지).
  if (mailHubDenied(actor, env)) return json({ ok: false, code: MAIL_HUB_DENIED_CODE, error: MAIL_HUB_DENIED_MESSAGE }, 403);
  await ensureUserCommandSchema(env.DB);
  const keys = personKeysOf(actor);
  const principal = principalKindFromClaims(tokenClaims(request));
  const delegation = principal.kind === 'delegated' ? await activeDelegation(env.DB, keys, principal.clientId) : null;
  const caps = capabilitiesFor(principal, delegation);
  const now = new Date().toISOString();

  if (request.method === 'GET' && path === '/auth/status') {
    return json({ ok: true, authenticated: true, mcpRequired: false, principal: principal.kind, clientId: principal.clientId || null, capabilities: caps, delegation: delegation ? { expiresAt: delegation.expiresAt } : null, contactRule: await rulePreset(env.DB, keys) });
  }

  if (path === '/delegations' || path.startsWith('/delegations/')) {
    if (!caps.includes('delegation:manage')) return json({ ok: false, code: 'FIRST_PARTY_SESSION_REQUIRED', resolution: { url: DELEGATION_URL } }, 403);
    if (request.method === 'GET' && path === '/delegations') {
      const rows = (await env.DB.prepare(`SELECT id,client_id,capabilities_json,expires_at,revoked_at,created_at FROM ekodi_user_delegations WHERE owner_key IN (${inList(keys)}) ORDER BY created_at DESC LIMIT 100`).bind(...keys).all()).results || [];
      return json({ ok: true, delegations: rows.map(r => ({ id: r.id, clientId: r.client_id, capabilities: JSON.parse(r.capabilities_json || '[]'), expiresAt: r.expires_at, revokedAt: r.revoked_at, active: !r.revoked_at && r.expires_at > now })) });
    }
    if (request.method === 'POST' && path === '/delegations') {
      const body = await readJson(request) || {};
      const clientId = clean(body.clientId, 120);
      const requested = (Array.isArray(body.capabilities) ? body.capabilities : []).map(c => clean(c, 40));
      const rejected = requested.filter(c => !USER_CAPABILITIES.includes(c));
      if (!clientId || !requested.length || rejected.length) return json({ ok: false, code: 'INVALID_DELEGATION', rejected, allowed: USER_CAPABILITIES }, 400);
      const days = Math.min(MAX_DELEGATION_DAYS, Math.max(1, Number(body.days) || 30));
      const id = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + days * 86400000).toISOString();
      await env.DB.prepare('INSERT INTO ekodi_user_delegations (id,owner_key,client_id,capabilities_json,expires_at,created_at) VALUES (?,?,?,?,?,?)').bind(id, actor.userId, clientId, JSON.stringify([...new Set(requested)]), expiresAt, now).run();
      return json({ ok: true, id, expiresAt }, 201);
    }
    const m = path.match(/^\/delegations\/([0-9a-f-]{36})$/i);
    if (m && request.method === 'DELETE') {
      const r = await env.DB.prepare(`UPDATE ekodi_user_delegations SET revoked_at=? WHERE id=? AND owner_key IN (${inList(keys)}) AND revoked_at IS NULL`).bind(now, m[1], ...keys).run();
      return Number(r?.meta?.changes || 0) ? json({ ok: true, revokedAt: now }) : json({ ok: false, code: 'NOT_FOUND' }, 404);
    }
    return json({ ok: false, code: 'NOT_FOUND' }, 404);
  }

  if (path === '/contact-rules') {
    if (request.method === 'GET') return json({ ok: true, preset: await rulePreset(env.DB, keys), presets: Object.values(CONTACT_RULE_PRESETS) });
    if (request.method === 'POST') {
      if (!caps.includes('rules:manage')) return json({ ok: false, code: 'FIRST_PARTY_SESSION_REQUIRED' }, 403);
      const preset = clean((await readJson(request))?.preset, 40);
      if (!CONTACT_RULE_PRESETS[preset]) return json({ ok: false, code: 'UNKNOWN_PRESET', presets: Object.keys(CONTACT_RULE_PRESETS) }, 400);
      await env.DB.prepare('INSERT INTO contacts_book_rules (owner_key,preset,updated_at) VALUES (?,?,?) ON CONFLICT(owner_key) DO UPDATE SET preset=excluded.preset,updated_at=excluded.updated_at').bind(actor.userId, preset, now).run();
      return json({ ok: true, preset });
    }
  }

  if (request.method === 'POST' && path === '/commands') {
    const body = await readJson(request) || {};
    const idem = clean(request.headers.get('idempotency-key') || body.idempotencyKey, 120);
    if (!idem) return json({ ok: false, code: 'IDEMPOTENCY_KEY_REQUIRED' }, 400);
    const prior = await env.DB.prepare(`SELECT * FROM ekodi_user_commands WHERE owner_key=? AND idempotency_key=?`).bind(actor.userId, idem).first();
    if (prior) return json({ ok: true, duplicate: true, ...ledgerView(prior) });
    const intent = parseIntent(body.text, body.intent);
    if (intent === 'unsupported') return json({ ok: false, code: 'UNSUPPORTED_INTENT', supported: Object.keys(REQUIRED), planned: PLANNED_SERVICES }, 422);
    const need = REQUIRED[intent];
    if (!caps.includes(need)) {
      return principal.kind === 'delegated'
        ? json({ ok: false, code: 'DELEGATION_REQUIRED', missing: need, resolution: { action: 'grant', url: DELEGATION_URL, clientId: principal.clientId } }, 403)
        : json({ ok: false, code: 'CAPABILITY_FORBIDDEN', missing: need }, 403);
    }
    const id = `cmd_${crypto.randomUUID()}`;
    const channel = ['cli', 'natural-language', 'https'].includes(body.channel) ? body.channel : 'https';
    try {
      await env.DB.prepare('INSERT INTO ekodi_user_commands (id,owner_key,idempotency_key,intent,state,principal_kind,client_id,channel,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(id, actor.userId, idem, intent, 'running', principal.kind, principal.clientId, channel, now, now).run();
    } catch {
      const again = await env.DB.prepare(`SELECT * FROM ekodi_user_commands WHERE owner_key=? AND idempotency_key=?`).bind(actor.userId, idem).first();
      if (again) return json({ ok: true, duplicate: true, ...ledgerView(again) });
      throw new Error('USER_COMMAND_LEDGER_WRITE_FAILED');
    }
    let outcome;
    try {
      const input = body.input || {};
      // 여러 명(명함 여러 장 등)은 각각 독립된 연락처로 처리한다. 한 명의 실패가 다른 사람 저장을 막지 않는다.
      if (intent === 'contacts.create' && Array.isArray(input.contacts)) {
        const list = input.contacts.slice(0, 20);
        const items = [];
        for (const item of list) items.push(await executeContactsIntent(env.DB, actor, intent, item || {}, { maskNames: principal.kind === 'delegated' }));
        const state = items.every(i => i.state === 'verified') ? 'verified' : items.some(i => i.state === 'human_gate') ? 'human_gate' : items.some(i => i.state === 'verified') ? 'partial' : 'failed';
        outcome = { state, result: { action: 'batch', items: items.map((i, index) => ({ index, state: i.state, code: i.code || null, errors: i.errors || [], warnings: i.warnings || [], ...(i.result || {}) })) } };
      } else outcome = await executeContactsIntent(env.DB, actor, intent, input, { maskNames: principal.kind === 'delegated' });
    }
    catch (error) { console.error('EKODI user command failed', intent, error?.message || 'error'); outcome = { state: 'failed', code: 'EXECUTION_ERROR' }; }
    // 원장에는 개인정보를 남기지 않는다(검색·목록 결과 본문 제외).
    const ledgerResult = { code: outcome.code || null, warnings: outcome.warnings || [], action: outcome.result?.action || null, entryId: outcome.result?.entryId || null, count: outcome.result?.count ?? null, verification: outcome.result?.verification || null, items: outcome.result?.action === 'batch' ? outcome.result.items.map(i => ({ index: i.index, state: i.state, entryId: i.entryId || null, code: i.code })) : undefined };
    await env.DB.prepare('UPDATE ekodi_user_commands SET state=?,result_json=?,updated_at=? WHERE id=?').bind(outcome.state, JSON.stringify(ledgerResult), new Date().toISOString(), id).run();
    return json({ ok: outcome.state !== 'failed', taskId: id, intent, state: outcome.state, code: outcome.code || null, errors: outcome.errors || [], warnings: outcome.warnings || [], result: outcome.result || null }, outcome.state === 'failed' ? 422 : 200);
  }

  const cm = path.match(/^\/commands\/(cmd_[0-9a-f-]{36})(\/verify)?$/i);
  if (cm) {
    const row = await env.DB.prepare('SELECT * FROM ekodi_user_commands WHERE id=? AND owner_key IN (' + inList(keys) + ')').bind(cm[1], ...keys).first();
    if (!row) return json({ ok: false, code: 'NOT_FOUND' }, 404);
    const view = ledgerView(row);
    if (request.method === 'GET' && !cm[2]) return json({ ok: true, ...view });
    if (request.method === 'POST' && cm[2]) {
      if (!view.result.entryId) return json({ ok: true, ...view, reverified: false, reason: 'NO_ENTRY' });
      const saved = (await loadEntries(env.DB, keys)).find(e => e.id === view.result.entryId);
      return json({ ok: Boolean(saved), ...view, reverified: Boolean(saved), present: Boolean(saved), checkedAt: new Date().toISOString() });
    }
  }
  if (request.method === 'GET' && path === '/commands') {
    const rows = (await env.DB.prepare(`SELECT * FROM ekodi_user_commands WHERE owner_key IN (${inList(keys)}) ORDER BY created_at DESC LIMIT 50`).bind(...keys).all()).results || [];
    return json({ ok: true, commands: rows.map(ledgerView) });
  }
  return json({ ok: false, code: 'NOT_FOUND' }, 404);
}
