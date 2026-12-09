// EKODI Site Admin Layout Ledger (SITE-AI-LAYOUT-REPAIR-001)
//
// Owner instruction 2026-12-06/07: "이런 소소한 문제들의 수정은 각각의 사이트AI가 자체적으로 자율로
// 진행하면 좋겠다" — 2단계 진행, 민감한 사항은 일차적으로 중앙AI와 협업, 필요한 경우 최고관리자 승인.
//
// The site AI repairs its own admin screens by writing a small, site-local layout record — never code:
//   hidden : menu keys to hide (a broken or duplicate menu is quarantined, not deleted)
//   labels : menu key -> shorter/clearer label
//   align  : 'left' to force left-aligned admin content
// Authority: the content-profile site AI already holds autonomous 'repair' (ekodi-site-ai-authority.js).
// Every write is a new version with full history, and one call restores the previous version.
// Sensitive menus (교적·돌봄·출결·재정·권한) can never be hidden or renamed by the site AI: those findings
// go to the central AI first (issue label central-review) and, where needed, to the super administrator.

export const SITE_AI_LAYOUT_POLICY_ID = 'SITE-AI-LAYOUT-REPAIR-001';
export const SITE_AI_SYSTEM_IDENTITY = 'browser-verifier@ekodi.kr';
export const SITE_AI_SYSTEM_METADATA = 'authenticated-browser-verifier';
// Canonical subject keys (site-chrome canonicalSiteSubject maps the public 'ekodichurch' to 'ekodi-church').
export const LAYOUT_SITES = Object.freeze(['ekodi-church', 'ekodichurch']);
export const PROTECTED_MENU_KEYS = Object.freeze([
  'people', 'attendance', 'care', 'offerings', 'banking', 'accounting', 'receipts', 'access', 'members', 'services',
  // core ministry screens are never hidden by the site AI either
  'overview', 'worship', 'calendar',
]);
// Only a marker that proves the screen's own site configuration is broken may quarantine a menu.
// Permission walls, slow loads, empty panels and engine errors go to the central AI instead.
export const QUARANTINE_MARKERS = Object.freeze(['managed_site_not_found']);
const KEY_RE = /^[a-z][a-z0-9-]{1,30}$/;
const MAX_HIDDEN = 12;
const MAX_LABEL = 20;
const MAX_OPS = 5;
const DAILY_SITE_AI_VERSIONS = 6;

const clean = (value, max = 200) => String(value ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

export function emptyLayout() { return { hidden: [], labels: {}, align: 'default' }; }

export function normalizeLayout(input = {}) {
  const value = input && typeof input === 'object' ? input : {};
  const hidden = [...new Set((Array.isArray(value.hidden) ? value.hidden : []).map(k => clean(k, 32)).filter(k => KEY_RE.test(k)))].slice(0, MAX_HIDDEN);
  const labels = {};
  for (const [k, v] of Object.entries(value.labels && typeof value.labels === 'object' ? value.labels : {})) {
    const key = clean(k, 32); const label = clean(v, MAX_LABEL);
    if (KEY_RE.test(key) && label) labels[key] = label;
  }
  return { hidden, labels, align: value.align === 'left' ? 'left' : 'default' };
}

// Applies site-AI repair operations. Protected keys are refused, not silently skipped, so the
// caller can route them to the central AI.
export function applyLayoutOps(current = {}, ops = [], { actor = 'site_ai' } = {}) {
  const next = normalizeLayout(current);
  const refused = [];
  const applied = [];
  for (const raw of (Array.isArray(ops) ? ops : []).slice(0, MAX_OPS)) {
    const op = clean(raw?.op, 20);
    const key = clean(raw?.key, 32);
    if (op === 'align') { next.align = raw?.value === 'left' ? 'left' : 'default'; applied.push({ op, value: next.align }); continue; }
    if (!KEY_RE.test(key)) { refused.push({ op, key, reason: 'INVALID_KEY' }); continue; }
    if (actor === 'site_ai' && PROTECTED_MENU_KEYS.includes(key)) { refused.push({ op, key, reason: 'SENSITIVE_MENU_CENTRAL_REVIEW' }); continue; }
    if (op === 'hide') { if (!next.hidden.includes(key) && next.hidden.length < MAX_HIDDEN) next.hidden.push(key); applied.push({ op, key }); continue; }
    if (op === 'show') { next.hidden = next.hidden.filter(k => k !== key); applied.push({ op, key }); continue; }
    if (op === 'label') { const label = clean(raw?.label, MAX_LABEL); if (!label) { refused.push({ op, key, reason: 'EMPTY_LABEL' }); continue; } next.labels[key] = label; applied.push({ op, key, label }); continue; }
    refused.push({ op, key, reason: 'UNSUPPORTED_OP' });
  }
  return { layout: normalizeLayout(next), applied, refused };
}

export async function ensureLayoutSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS site_admin_layout(
    subject_key TEXT PRIMARY KEY, layout_json TEXT NOT NULL, version INTEGER NOT NULL,
    updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`).run();
  await db.prepare(`CREATE TABLE IF NOT EXISTS site_admin_layout_history(
    id INTEGER PRIMARY KEY AUTOINCREMENT, subject_key TEXT NOT NULL, version INTEGER NOT NULL,
    layout_json TEXT NOT NULL, actor TEXT NOT NULL, actor_role TEXT NOT NULL, reason TEXT NOT NULL, created_at TEXT NOT NULL)`).run();
}

export async function readLayout(db, subjectKey) {
  const row = await db.prepare('SELECT layout_json,version,updated_by,updated_at FROM site_admin_layout WHERE subject_key=?').bind(subjectKey).first();
  let layout = emptyLayout();
  try { if (row?.layout_json) layout = normalizeLayout(JSON.parse(row.layout_json)); } catch { layout = emptyLayout(); }
  return { subjectKey, layout, version: Number(row?.version || 0), updatedAt: row?.updated_at || null };
}

async function writeVersion(db, subjectKey, layout, actor, actorRole, reason) {
  const now = new Date().toISOString();
  const current = await readLayout(db, subjectKey);
  const version = current.version + 1;
  const body = JSON.stringify(normalizeLayout(layout));
  await db.prepare(`INSERT INTO site_admin_layout(subject_key,layout_json,version,updated_by,updated_at) VALUES(?,?,?,?,?)
    ON CONFLICT(subject_key) DO UPDATE SET layout_json=excluded.layout_json,version=excluded.version,updated_by=excluded.updated_by,updated_at=excluded.updated_at`)
    .bind(subjectKey, body, version, clean(actor, 240), now).run();
  await db.prepare('INSERT INTO site_admin_layout_history(subject_key,version,layout_json,actor,actor_role,reason,created_at) VALUES(?,?,?,?,?,?,?)')
    .bind(subjectKey, version, body, clean(actor, 240), clean(actorRole, 40), clean(reason, 300), now).run();
  return { subjectKey, layout: normalizeLayout(layout), version, previousVersion: current.version, updatedAt: now };
}

export async function repairLayout(db, subjectKey, { ops = [], reason = '', actor = '', actorRole = 'site_ai' } = {}) {
  await ensureLayoutSchema(db);
  if (actorRole === 'site_ai') {
    const today = new Date().toISOString().slice(0, 10);
    const used = await db.prepare("SELECT COUNT(*) AS n FROM site_admin_layout_history WHERE subject_key=? AND actor_role='site_ai' AND substr(created_at,1,10)=?").bind(subjectKey, today).first();
    if (Number(used?.n || 0) >= DAILY_SITE_AI_VERSIONS) return { ok: false, error: 'SITE_AI_DAILY_LIMIT' };
  }
  const current = await readLayout(db, subjectKey);
  const { layout, applied, refused } = applyLayoutOps(current.layout, ops, { actor: actorRole === 'site_ai' ? 'site_ai' : 'admin' });
  if (!applied.length) return { ok: true, changed: false, refused, version: current.version };
  if (JSON.stringify(layout) === JSON.stringify(current.layout)) return { ok: true, changed: false, applied, refused, version: current.version };
  const saved = await writeVersion(db, subjectKey, layout, actor, actorRole, reason || 'site-ai self repair');
  return { ok: true, changed: true, applied, refused, ...saved };
}

export async function rollbackLayout(db, subjectKey, { toVersion = null, actor = '', actorRole = 'site_ai', reason = '' } = {}) {
  await ensureLayoutSchema(db);
  const current = await readLayout(db, subjectKey);
  if (current.version < 1) return { ok: false, error: 'NOTHING_TO_ROLL_BACK' };
  const target = Number.isInteger(toVersion) && toVersion >= 0 && toVersion < current.version ? toVersion : current.version - 1;
  let layout = emptyLayout();
  if (target > 0) {
    const row = await db.prepare('SELECT layout_json FROM site_admin_layout_history WHERE subject_key=? AND version=? ORDER BY id DESC LIMIT 1').bind(subjectKey, target).first();
    if (!row) return { ok: false, error: 'VERSION_NOT_FOUND' };
    try { layout = normalizeLayout(JSON.parse(row.layout_json)); } catch { return { ok: false, error: 'VERSION_UNREADABLE' }; }
  }
  const saved = await writeVersion(db, subjectKey, layout, actor, actorRole, reason || `rollback to v${target}`);
  return { ok: true, rolledBackTo: target, ...saved };
}

// Turns structure-only inspection findings into site-local repair operations. Anything sensitive
// or engine-level is left to the central AI (returned as `central`).
export function planLayoutRepair(findings = []) {
  const ops = [];
  const central = [];
  const keyOf = where => (String(where || '').match(/\/admin\/([a-z][a-z0-9-]*)/) || [])[1] || '';
  for (const f of findings) {
    const key = keyOf(f.where);
    // Left alignment is site-wide and harmless, so it is repaired locally even when found on a sensitive screen.
    if (f.kind === 'centered_layout') { if (!ops.some(o => o.op === 'align')) ops.push({ op: 'align', value: 'left' }); continue; }
    if (f.repairClass === 'sensitive_central' || PROTECTED_MENU_KEYS.includes(key)) { central.push(f); continue; }
    if (f.kind === 'duplicate_menu' && f.key && !PROTECTED_MENU_KEYS.includes(f.key)) { ops.push({ op: 'hide', key: f.key, why: f.detail }); continue; }
    if (f.kind === 'error_marker' && key && !PROTECTED_MENU_KEYS.includes(key) && QUARANTINE_MARKERS.includes(f.marker)) { ops.push({ op: 'hide', key, why: f.detail }); central.push(f); continue; }
    central.push(f);
  }
  const seen = new Set();
  return { ops: ops.filter(o => { const id = `${o.op}:${o.key || o.value}`; if (seen.has(id)) return false; seen.add(id); return true; }).slice(0, MAX_OPS), central };
}

function json(data, status = 200, cache = 'no-store') {
  return new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, 'x-content-type-options': 'nosniff' } });
}

// Routes (mounted under /v1/site-chrome/admin-layout by site-chrome-runtime):
//   GET  ?subject_key=ekodichurch            public, menu keys/labels only (no personal data)
//   POST /repair   {ops,reason}              site AI system identity, site manager or super admin
//   POST /rollback {toVersion?,reason}       same actors
export async function handleSiteAdminLayout(request, env, { path, subjectKey, identity, canManage, isPlatformAdmin, recordActivity } = {}) {
  if (!LAYOUT_SITES.includes(subjectKey)) return json({ error: 'SITE_NOT_ENROLLED' }, 404);
  const db = env?.DB; if (!db) return json({ error: 'DATABASE_UNAVAILABLE' }, 503);
  if (path === '/v1/site-chrome/admin-layout' && request.method === 'GET') {
    await ensureLayoutSchema(db);
    const current = await readLayout(db, subjectKey);
    return json({ policyId: SITE_AI_LAYOUT_POLICY_ID, ...current }, 200, 'public, max-age=30');
  }
  if (request.method !== 'POST') return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
  if (String(env.ALLOW_MUTATIONS) !== 'true') return json({ error: 'MUTATIONS_DISABLED' }, 503);
  const who = await identity(request); if (!who) return json({ error: 'AUTH_REQUIRED' }, 401);
  const siteAi = who.email === SITE_AI_SYSTEM_IDENTITY && who.system === SITE_AI_SYSTEM_METADATA;
  const admin = !siteAi && (await isPlatformAdmin(who) || await canManage(who));
  if (!siteAi && !admin) return json({ error: 'SUBJECT_FORBIDDEN' }, 403);
  const actorRole = siteAi ? 'site_ai' : 'site_admin';
  const data = await request.json().catch(() => null); if (!data || typeof data !== 'object') return json({ error: 'INVALID_JSON' }, 400);
  let result;
  if (path === '/v1/site-chrome/admin-layout/repair') result = await repairLayout(db, subjectKey, { ops: data.ops, reason: clean(data.reason, 300), actor: who.email, actorRole });
  else if (path === '/v1/site-chrome/admin-layout/rollback') result = await rollbackLayout(db, subjectKey, { toVersion: Number.isInteger(data.toVersion) ? data.toVersion : null, actor: who.email, actorRole, reason: clean(data.reason, 300) });
  else return json({ error: 'NOT_FOUND' }, 404);
  if (result?.changed || result?.rolledBackTo !== undefined) {
    try { await recordActivity?.({ event: path.endsWith('rollback') ? 'layout_rolled_back' : 'layout_repaired', siteKey: subjectKey, actor: who.email, actorRole, refId: `layout-v${result.version}`, summary: path.endsWith('rollback') ? `관리자 화면 설정 되돌림 v${result.rolledBackTo}` : `관리자 화면 자율 수리 v${result.version}`, detail: { applied: result.applied || [], refused: result.refused || [] } }); } catch {}
  }
  return json({ policyId: SITE_AI_LAYOUT_POLICY_ID, actorRole, ...result }, result?.ok === false ? 409 : 200);
}
