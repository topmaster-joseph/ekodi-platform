// INS-CONTENT-001 · admin-editable notices/FAQ for ekodi.kr/insurance/support.
// Public:   GET /api/support/content            → published items only
// Internal: GET /api/internal/support/content   → all items + recent audit
//           PUT /api/internal/support/content/:id → create/update (always back to draft/review)
//           PUT /api/internal/support/content/:id/status → review|published|archived
// Rules: Korean and English are both required to publish. Items flagged
// `sensitive` (insurer procedure, legal or consent wording) need an explicit
// approval confirmation that is recorded with the approver. Every change is
// written to insurance_support_audit. No personal data is stored here.
const enc = new TextEncoder();
const KINDS = new Set(['notice', 'faq']);
const STATUSES = new Set(['review', 'published', 'archived']);
const clean = (value, max = 500) => String(value ?? '').replace(/\u0000/g, '').trim().slice(0, max);
function secureEqual(a, b) { const aa = enc.encode(String(a || '')), bb = enc.encode(String(b || '')); if (!aa.length || aa.length !== bb.length) return false; let d = 0; for (let i = 0; i < aa.length; i += 1) d |= aa[i] ^ bb[i]; return d === 0; }
const internal = (request, env) => secureEqual(request.headers.get('x-ekodi-insurance-internal-token'), env.INSURANCE_INTERNAL_TOKEN);
const actorOf = (request) => clean(request.headers.get('x-ekodi-actor'), 240).toLowerCase() || 'central-admin';
async function readBody(request) { try { return await request.json(); } catch { return null; } }
// Blocks the data the instruction forbids collecting from appearing in published copy.
const FORBIDDEN = [/\d{6}\s*-\s*[1-8]\d{6}/, /\b\d{4}[- ]?\d{4}[- ]?\d{4}[- ]?\d{4}\b/];
function row(r, { admin = false } = {}) {
  if (!r) return null;
  const item = { id: r.id, kind: r.kind, date: r.sort_date, title: { ko: r.title_ko, en: r.title_en }, body: { ko: r.body_ko, en: r.body_en } };
  if (admin) Object.assign(item, { status: r.status, sensitive: Boolean(r.sensitive), approvedBy: r.approved_by || '', approvedAt: r.approved_at || null, publishedAt: r.published_at || null, createdAt: r.created_at, updatedAt: r.updated_at });
  return item;
}
async function audit(env, contentId, action, actor, before, after) {
  await env.DB.prepare('INSERT INTO insurance_support_audit(content_id,action,actor,before_json,after_json,at) VALUES(?,?,?,?,?,?)')
    .bind(contentId, action, actor, JSON.stringify(before || {}), JSON.stringify(after || {}), new Date().toISOString()).run();
}
export async function supportContentReady(env) {
  try { await env.DB.prepare('SELECT 1 FROM insurance_support_content LIMIT 1').first(); return true; } catch { return false; }
}
async function publicList(env) {
  const { results } = await env.DB.prepare("SELECT * FROM insurance_support_content WHERE status='published' ORDER BY kind, sort_date DESC, id LIMIT 100").all();
  const items = (results || []).map((r) => row(r));
  return { notices: items.filter((i) => i.kind === 'notice'), faq: items.filter((i) => i.kind === 'faq') };
}
async function adminList(env) {
  const { results } = await env.DB.prepare('SELECT * FROM insurance_support_content ORDER BY updated_at DESC LIMIT 200').all();
  const log = await env.DB.prepare('SELECT content_id,action,actor,at FROM insurance_support_audit ORDER BY id DESC LIMIT 100').all();
  return { items: (results || []).map((r) => row(r, { admin: true })), audit: log.results || [] };
}
async function putContent(id, request, env) {
  const input = await readBody(request);
  if (!input) return { status: 400, body: { error: 'invalid_json' } };
  const kind = clean(input.kind, 10);
  if (!KINDS.has(kind)) return { status: 400, body: { error: 'kind_must_be_notice_or_faq' } };
  const next = {
    title_ko: clean(input.title?.ko ?? input.titleKo, 160), title_en: clean(input.title?.en ?? input.titleEn, 200),
    body_ko: clean(input.body?.ko ?? input.bodyKo, 2000), body_en: clean(input.body?.en ?? input.bodyEn, 2400),
    sort_date: /^\d{4}-\d{2}-\d{2}$/.test(clean(input.date, 10)) ? clean(input.date, 10) : new Date().toISOString().slice(0, 10),
    sensitive: input.sensitive ? 1 : 0
  };
  if (!next.title_ko || !next.body_ko) return { status: 400, body: { error: 'korean_title_and_body_required' } };
  if (FORBIDDEN.some((re) => re.test(`${next.title_ko} ${next.body_ko} ${next.title_en} ${next.body_en}`))) return { status: 400, body: { error: 'personal_identifier_not_allowed' } };
  const before = await env.DB.prepare('SELECT * FROM insurance_support_content WHERE id=?').bind(id).first();
  const now = new Date().toISOString(), actor = actorOf(request);
  // Any edit returns the item to draft (sensitive → review) and clears the approval: changed copy is re-reviewed.
  const status = next.sensitive ? 'review' : 'draft';
  if (before) {
    await env.DB.prepare('UPDATE insurance_support_content SET kind=?,status=?,sensitive=?,title_ko=?,title_en=?,body_ko=?,body_en=?,sort_date=?,approved_by=?,approved_at=NULL,updated_at=? WHERE id=?')
      .bind(kind, status, next.sensitive, next.title_ko, next.title_en, next.body_ko, next.body_en, next.sort_date, '', now, id).run();
  } else {
    await env.DB.prepare('INSERT INTO insurance_support_content(id,kind,status,sensitive,title_ko,title_en,body_ko,body_en,sort_date,approved_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .bind(id, kind, status, next.sensitive, next.title_ko, next.title_en, next.body_ko, next.body_en, next.sort_date, '', now, now).run();
  }
  const after = await env.DB.prepare('SELECT * FROM insurance_support_content WHERE id=?').bind(id).first();
  await audit(env, id, before ? 'update' : 'create', actor, before ? row(before, { admin: true }) : {}, row(after, { admin: true }));
  return { status: 200, body: { item: row(after, { admin: true }) } };
}
async function putStatus(id, request, env) {
  const input = await readBody(request) || {};
  const status = clean(input.status, 20);
  if (!STATUSES.has(status)) return { status: 400, body: { error: 'invalid_status' } };
  const before = await env.DB.prepare('SELECT * FROM insurance_support_content WHERE id=?').bind(id).first();
  if (!before) return { status: 404, body: { error: 'not_found' } };
  const actor = actorOf(request), now = new Date().toISOString();
  if (status === 'published') {
    if (!before.title_en || !before.body_en) return { status: 409, body: { error: 'english_required_before_publish' } };
    if (before.sensitive && input.approve !== true) return { status: 409, body: { error: 'sensitive_content_requires_approval', message: '보험업무 절차·법적 문구는 검토 확인(approve) 후 공개할 수 있습니다.' } };
  }
  const approvedBy = status === 'published' && before.sensitive ? actor : before.approved_by;
  await env.DB.prepare('UPDATE insurance_support_content SET status=?,approved_by=?,approved_at=CASE WHEN ?=1 THEN ? ELSE approved_at END,published_at=CASE WHEN ?=\'published\' THEN ? ELSE published_at END,updated_at=? WHERE id=?')
    .bind(status, approvedBy || '', status === 'published' && before.sensitive ? 1 : 0, now, status, now, now, id).run();
  const after = await env.DB.prepare('SELECT * FROM insurance_support_content WHERE id=?').bind(id).first();
  await audit(env, id, `status:${status}`, actor, { status: before.status }, { status, approvedBy: after.approved_by || '' });
  return { status: 200, body: { item: row(after, { admin: true }) } };
}
export async function handleSupportContent(request, env) {
  const url = new URL(request.url), path = url.pathname;
  if (request.method === 'GET' && path === '/api/support/content') {
    if (!(await supportContentReady(env))) return { status: 200, body: { notices: [], faq: [], ready: false } };
    return { status: 200, body: { ...(await publicList(env)), ready: true } };
  }
  if (!path.startsWith('/api/internal/support/')) return null;
  if (!internal(request, env)) return { status: 401, body: { error: 'Internal admin authorization required.' } };
  if (!(await supportContentReady(env))) return { status: 503, body: { error: 'support_content_migration_pending' } };
  if (request.method === 'GET' && path === '/api/internal/support/content') return { status: 200, body: await adminList(env) };
  const status = path.match(/^\/api\/internal\/support\/content\/(sc_[a-z0-9-]{3,60})\/status$/);
  if (request.method === 'PUT' && status) return putStatus(status[1], request, env);
  const item = path.match(/^\/api\/internal\/support\/content\/(sc_[a-z0-9-]{3,60})$/);
  if (request.method === 'PUT' && item) return putContent(item[1], request, env);
  return { status: 404, body: { error: 'not_found' } };
}
