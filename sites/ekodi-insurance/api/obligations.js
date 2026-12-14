// INS-OBLIGATION-001: 매장 법정 의무사항·의무보험 관리 API (internal, central-admin only).
// 원칙: 확인되지 않은 사실은 상태로 올리지 않는다. '가입완료'·'증빙확인'은 증빙 참조가 있어야 한다.
const TYPES = new Set(['disaster_liability','fire','business_liability','product_liability','business_report','hygiene_education','health_certificate','fire_safety','gas_safety','other']);
const CLASSES = new Set(['mandatory','conditional','optional','unverified']);
const STATUSES = new Set(['needs_check','checking','existing_found','quote_ready','approval_required','enrolled','evidence_verified','not_applicable']);
const DONE = new Set(['enrolled','evidence_verified','not_applicable']);
const CHECK_STATES = new Set(['unverified','confirmed','not_available','blocked']);
const HEALTH = new Set(['available','auth_required','authenticated','session_expired','query_ready','permission_denied','failure']);
export const REMINDER_DAYS = [30, 14, 7, 3, 1];

function clean(v, max = 500) { return String(v ?? '').trim().slice(0, max); }
async function body(request) { try { return await request.json(); } catch { return null; } }
function isDate(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00+09:00`)); }

// D-day in Korea time (UTC+9): due date counts as the last valid day.
export function daysUntil(due, now = new Date()) {
  if (!isDate(due)) return null;
  const kst = new Date(now.getTime() + 9 * 3600000);
  const today = Date.UTC(kst.getUTCFullYear(), kst.getUTCMonth(), kst.getUTCDate());
  const [y, m, d] = due.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - today) / 86400000);
}
export function reminderStage(due, status, now = new Date()) {
  if (DONE.has(status)) return null;
  const left = daysUntil(due, now);
  if (left === null) return null;
  if (left < 0) return 'overdue';
  const hit = REMINDER_DAYS.filter((d) => left <= d);
  return hit.length ? `d${hit[hit.length - 1]}` : null;
}
function shape(row, now) {
  let checklist = [];
  try { checklist = JSON.parse(row.checklist_json || '[]'); } catch {}
  const left = daysUntil(row.due_date, now);
  return {
    id: row.id, siteKey: row.site_key, siteName: row.site_name, siteAddress: row.site_address,
    obligationType: row.obligation_type, legalClass: row.legal_class, legalBasis: row.legal_basis,
    authorityName: row.authority_name, authorityPhone: row.authority_phone, facilityRef: row.facility_ref,
    dueDate: row.due_date, daysLeft: left, reminder: reminderStage(row.due_date, row.status, now),
    status: row.status, carrierKey: row.carrier_key, evidenceRef: row.evidence_ref, checklist,
    verifiedCount: checklist.filter((c) => c.s === 'confirmed').length, note: row.note, updatedAt: row.updated_at
  };
}

export async function obligationsReady(env) {
  try {
    const r = await env.DB.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN ('insurance_site_obligations','insurance_obligation_events','insurance_connector_health')").all();
    return (r.results || []).length === 3;
  } catch { return false; }
}

async function list(env, now) {
  const rows = await env.DB.prepare('SELECT * FROM insurance_site_obligations ORDER BY CASE WHEN due_date=\'\' THEN 1 ELSE 0 END, due_date, site_name').all();
  const items = (rows.results || []).map((r) => shape(r, now));
  const open = items.filter((x) => !DONE.has(x.status));
  return {
    obligations: items,
    summary: {
      total: items.length, open: open.length,
      urgent: open.filter((x) => x.daysLeft !== null && x.daysLeft <= 7).length,
      overdue: open.filter((x) => x.daysLeft !== null && x.daysLeft < 0).length,
      unverifiedClass: items.filter((x) => x.legalClass === 'unverified').length
    }
  };
}

async function logEvent(env, id, action, actor, detail) {
  await env.DB.prepare('INSERT OR IGNORE INTO insurance_obligation_events(obligation_id,action,actor,detail,created_at) VALUES(?,?,?,?,?)')
    .bind(id, action, clean(actor, 120), clean(detail, 600), new Date().toISOString()).run();
}

async function put(id, request, env, actor) {
  if (!/^obl_[a-z0-9-]{3,80}$/.test(id)) return { status: 400, body: { error: 'invalid_obligation_id' } };
  const input = await body(request); if (!input) return { status: 400, body: { error: 'obligation_payload_required' } };
  const existing = await env.DB.prepare('SELECT * FROM insurance_site_obligations WHERE id=?').bind(id).first();
  const pick = (k, col, max) => clean(input[k] ?? existing?.[col], max);
  const v = {
    siteKey: pick('siteKey', 'site_key', 80).toLowerCase().replace(/[^a-z0-9-]/g, ''),
    siteName: pick('siteName', 'site_name', 120), siteAddress: pick('siteAddress', 'site_address', 200),
    type: pick('obligationType', 'obligation_type', 40), legalClass: pick('legalClass', 'legal_class', 20) || 'unverified',
    legalBasis: pick('legalBasis', 'legal_basis', 300), authorityName: pick('authorityName', 'authority_name', 120),
    authorityPhone: pick('authorityPhone', 'authority_phone', 40), facilityRef: pick('facilityRef', 'facility_ref', 60),
    dueDate: pick('dueDate', 'due_date', 10), status: pick('status', 'status', 30) || 'needs_check',
    carrierKey: pick('carrierKey', 'carrier_key', 40).toLowerCase().replace(/[^a-z0-9-]/g, ''),
    evidenceRef: pick('evidenceRef', 'evidence_ref', 200), note: pick('note', 'note', 800)
  };
  if (!v.siteKey || !v.siteName || !TYPES.has(v.type) || !CLASSES.has(v.legalClass) || !STATUSES.has(v.status)) return { status: 400, body: { error: 'invalid_obligation_state' } };
  if (v.dueDate && !isDate(v.dueDate)) return { status: 400, body: { error: 'invalid_due_date' } };
  if (['enrolled', 'evidence_verified'].includes(v.status) && !v.evidenceRef) return { status: 409, body: { error: 'completion_requires_evidence' } };
  let checklist = existing ? existing.checklist_json : '[]';
  if (Array.isArray(input.checklist)) {
    const items = input.checklist.slice(0, 20).map((c) => ({ k: clean(c.k, 40), q: clean(c.q, 160), s: CHECK_STATES.has(c.s) ? c.s : 'unverified', n: clean(c.n, 300) })).filter((c) => c.k && c.q);
    checklist = JSON.stringify(items);
  }
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO insurance_site_obligations(id,site_key,site_name,site_address,obligation_type,legal_class,legal_basis,authority_name,authority_phone,facility_ref,due_date,status,carrier_key,evidence_ref,checklist_json,note,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET site_key=excluded.site_key,site_name=excluded.site_name,site_address=excluded.site_address,obligation_type=excluded.obligation_type,legal_class=excluded.legal_class,legal_basis=excluded.legal_basis,authority_name=excluded.authority_name,authority_phone=excluded.authority_phone,facility_ref=excluded.facility_ref,due_date=excluded.due_date,status=excluded.status,carrier_key=excluded.carrier_key,evidence_ref=excluded.evidence_ref,checklist_json=excluded.checklist_json,note=excluded.note,updated_at=excluded.updated_at`)
    .bind(id, v.siteKey, v.siteName, v.siteAddress, v.type, v.legalClass, v.legalBasis, v.authorityName, v.authorityPhone, v.facilityRef, v.dueDate, v.status, v.carrierKey, v.evidenceRef, checklist, v.note, existing?.created_at || now, now).run();
  await logEvent(env, id, existing ? `update:${existing.status}->${v.status}` : 'create', actor, v.note.slice(0, 200));
  const row = await env.DB.prepare('SELECT * FROM insurance_site_obligations WHERE id=?').bind(id).first();
  return { status: 200, body: { obligation: shape(row, new Date()) } };
}

async function events(id, env) {
  const r = await env.DB.prepare('SELECT action,actor,detail,created_at AS createdAt FROM insurance_obligation_events WHERE obligation_id=? ORDER BY id DESC LIMIT 50').bind(id).all();
  return { events: r.results || [] };
}

async function connectorHealth(env) {
  const r = await env.DB.prepare(`SELECT c.id,c.label,c.mode,c.official_url AS officialUrl,a.carrier_name AS carrierName,COALESCE(h.state,'available') AS state,COALESCE(h.detail,'') AS detail,h.checked_at AS checkedAt
    FROM insurance_provider_connectors c JOIN insurance_affiliations a ON a.id=c.affiliation_id LEFT JOIN insurance_connector_health h ON h.connector_id=c.id ORDER BY a.carrier_name,c.label`).all();
  return { connectors: r.results || [] };
}
async function putHealth(id, request, env) {
  const input = await body(request); const state = clean(input?.state, 30);
  if (!/^cnx_[a-z0-9-]+$/i.test(id) || !HEALTH.has(state)) return { status: 400, body: { error: 'invalid_connector_health' } };
  const c = await env.DB.prepare('SELECT id FROM insurance_provider_connectors WHERE id=?').bind(id).first();
  if (!c) return { status: 404, body: { error: 'connector_not_found' } };
  // 'query_ready' means a real lookup succeeded; require a proof note so a link is never reported as an integration.
  const detail = clean(input.detail, 400);
  if (state === 'query_ready' && detail.length < 10) return { status: 409, body: { error: 'query_ready_requires_proof_note' } };
  await env.DB.prepare('INSERT INTO insurance_connector_health(connector_id,state,detail,checked_at) VALUES(?,?,?,?) ON CONFLICT(connector_id) DO UPDATE SET state=excluded.state,detail=excluded.detail,checked_at=excluded.checked_at')
    .bind(id, state, detail, new Date().toISOString()).run();
  return { status: 200, body: { connectorId: id, state } };
}

// Scheduled: record each reminder threshold once (D-30/14/7/3/1, overdue). Delivery channel reads these events.
export async function recordDueReminders(env, now = new Date()) {
  if (!env.DB || !(await obligationsReady(env))) return [];
  const rows = await env.DB.prepare("SELECT * FROM insurance_site_obligations WHERE due_date<>''").all();
  const fired = [];
  for (const row of rows.results || []) {
    const stage = reminderStage(row.due_date, row.status, now);
    if (!stage) continue;
    const action = stage === 'overdue' ? 'reminder_doverdue' : `reminder_${stage}`;
    const res = await env.DB.prepare('INSERT OR IGNORE INTO insurance_obligation_events(obligation_id,action,actor,detail,created_at) VALUES(?,?,?,?,?)')
      .bind(row.id, action, 'scheduler', `${row.site_name} · ${row.obligation_type} · 기한 ${row.due_date}`, now.toISOString()).run();
    if (res?.meta?.changes || res?.changes) fired.push({ id: row.id, stage });
  }
  return fired;
}

export async function handleObligations(request, env) {
  const url = new URL(request.url), path = url.pathname, now = new Date();
  if (!path.startsWith('/api/internal/obligations') && !path.startsWith('/api/internal/connector-health')) return null;
  if (!(await obligationsReady(env))) return { status: 503, body: { error: 'obligations_schema_not_ready' } };
  const actor = clean(request.headers.get('x-ekodi-actor'), 120) || 'central-admin';
  if (path === '/api/internal/obligations' && request.method === 'GET') return { status: 200, body: await list(env, now) };
  const item = path.match(/^\/api\/internal\/obligations\/(obl_[a-z0-9-]+)$/);
  if (item && request.method === 'PUT') return put(item[1], request, env, actor);
  const ev = path.match(/^\/api\/internal\/obligations\/(obl_[a-z0-9-]+)\/events$/);
  if (ev && request.method === 'GET') return { status: 200, body: await events(ev[1], env) };
  if (path === '/api/internal/connector-health' && request.method === 'GET') return { status: 200, body: await connectorHealth(env) };
  const h = path.match(/^\/api\/internal\/connector-health\/(cnx_[a-z0-9-]+)$/i);
  if (h && request.method === 'PUT') return putHealth(h[1], request, env);
  return { status: 404, body: { error: 'not_found' } };
}
