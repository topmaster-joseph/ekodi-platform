// 청계면상인회 회의록 — 에코디 회의록 모듈(minutes-foundry, ekodi.minutes.workflow.v1)의 상인회 전용 서버 어댑터.
// 2026-12-23 회장 지시: 임원들은 회의록을 함께 작성·공유하고, 결정된 사항은 정회원 마이페이지 「회의록」 탭에 일자별로 공개한다.
//
// 흐름(공통 모듈과 같은 상태): draft(작성중) → review(검토요청) → approved(승인·공개)
//  - 임원(상인회 관리 역할)은 누구나 작성·수정한다(공동 작성). 수정할 때마다 revision 이 오르고 이전 본문은 이력으로 남는다.
//  - 승인은 회장(EKODI 최고관리자 세션) 또는 상인회 사이트 관리자(tenant_admin·owner·platform_admin)만 한다.
//    회장이 직접 쓴 회의록은 작성중에서 바로 승인·공개할 수 있고, 임원이 쓴 것은 검토요청 뒤 회장이 승인하면 공개된다.
//  - 승인 순간의 본문을 스냅숏으로 고정한다. 승인 뒤 고치려면 「정정」으로 다시 작성중이 되며,
//    새로 승인될 때까지 정회원에게는 직전 승인본이 그대로 보인다(공개본을 덮어쓰지 않는다).
//  - 정회원에게는 승인본의 일자·회의 구분·제목·공개 요약·'결정' 상태 항목만 보낸다.
//    회의 내용(본문)·참석자·검토 의견·미결/보류 안건·작성자 정보는 임원 화면에만 있다.
// API (BASE = /api/control/storage/google)
//   GET    {BASE}/cgma-minutes/published          정회원·임원: 승인된 회의록(일자 내림차순)
//   GET    {BASE}/cgma-minutes                     임원: 전체(작성중 포함)
//   POST   {BASE}/cgma-minutes                     임원: 새 회의록
//   PUT    {BASE}/cgma-minutes/{id}                임원: 수정(version 일치, 승인 상태가 아닐 때)
//   POST   {BASE}/cgma-minutes/{id}/review         임원: 검토요청
//   POST   {BASE}/cgma-minutes/{id}/approve        승인권자: 승인·공개
//   POST   {BASE}/cgma-minutes/{id}/amend          승인권자: 정정(다시 작성중, 공개본 유지)
//   DELETE {BASE}/cgma-minutes/{id}                임원: 한 번도 승인되지 않은 작성중 회의록만 삭제(첨부가 있으면 첨부부터 삭제)
// 첨부(CGMA-MINUTES-EVIDENCE-001, 2026-12-28 회장 지시): 회의마다 증빙 영수증과 회의 사진을 올리고 임원끼리 함께 본다.
//   GET    {BASE}/cgma-minutes/{id}/files                   임원: 첨부 목록 {receipt:[], photo:[]}
//   POST   {BASE}/cgma-minutes/{id}/files/{receipt|photo}   임원: 이미지 올리기(본문이 이미지, 종류별 10장)
//   GET    {BASE}/cgma-minutes/{id}/files/{종류}/{fileId}   임원: 이미지 보기
//   DELETE {BASE}/cgma-minutes/{id}/files/{종류}/{fileId}   임원: 삭제(공개된 적 있는 회의록은 승인권자만)
//   GET    {BASE}/cgma-minutes/{id}/photos/{fileId}         정회원: 「사진 공개」로 승인된 회의의 사진만
//  - 영수증은 어떤 경우에도 정회원 화면으로 보내지 않는다.
//  - 사진은 작성자가 「정회원에게 사진 공개」를 켠 회의록이 승인됐을 때, 승인 시각 이전에 올린 것만 공개한다.
// 안건 초안(CGMA-CHAIR-AGENDA-001, 2026-12-28 회장 지시): 회의 전에 회장만 보는 초안. 임원·정회원에게는 목록도 보내지 않는다.
//   GET·POST   {BASE}/cgma-minutes/agendas          회장(최고관리자): 목록 · 새 초안
//   PUT·DELETE {BASE}/cgma-minutes/agendas/{id}     회장(최고관리자): 고치기 · 삭제(version 일치)
// 기관별 제안서(CGMA-CHAIR-PROPOSAL-001, 2026-12-29 회장 지시): 회장이 검토하는 초안. 기관 이름과 본문은 이 저장소(공개 코드)에 두지 않고 DB 에만 둔다.
//   GET·POST   {BASE}/cgma-minutes/proposals        회장(최고관리자): 목록 · 새 제안서
//   PUT·DELETE {BASE}/cgma-minutes/proposals/{id}   회장(최고관리자): 고치기 · 삭제(version 일치)
import { MINUTES_CONTRACT } from './minutes-foundry/workflow.mjs';
import { addEvidence, evidenceImageResponse, listEvidence, listEvidenceForEntries, removeEvidence } from './ledger-evidence.js';

export const CGMA_MINUTES_PATH = '/cgma-minutes';
export const MINUTE_KINDS = Object.freeze(['임원회의', '운영위원회', '정기총회', '임시총회', '기타']);
// 공통 모듈의 결정 상태: agreed(결정) · proposed(논의) · deferred(보류) · disputed(이견). 정회원 공개는 agreed 만.
export const DECISION_STATUSES = Object.freeze(['agreed', 'proposed', 'deferred', 'disputed']);
export const MINUTES_FILE_SCOPES = Object.freeze({ receipt:'cgma-minutes-receipt', photo:'cgma-minutes-photo' });
const APPROVER_ROLES = new Set(['tenant_admin', 'owner', 'platform_admin', 'workspace_admin', 'super_admin']);
const ID_RE = /^[0-9a-f-]{36}$/;
const LIMITS = Object.freeze({ title:120, summary:2000, body:20000, attendees:500, decision:500, decisions:50 });

export class MinutesInputError extends Error { constructor(message) { super(message); this.code = 'CGMA_MINUTES_INVALID'; } }

const clean = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
const validDate = value => { if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false; const d = new Date(`${value}T00:00:00Z`); return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value; };

export function normalizeMinutesInput(input) {
  if (!input || typeof input !== 'object') throw new MinutesInputError('입력 내용을 확인해 주세요.');
  const meetingDate = String(input.meetingDate || '').trim();
  if (!validDate(meetingDate)) throw new MinutesInputError('회의 일자를 YYYY-MM-DD 형식으로 입력해 주세요.');
  const kind = MINUTE_KINDS.includes(input.kind) ? input.kind : '기타';
  const title = clean(input.title, LIMITS.title);
  if (!title) throw new MinutesInputError('회의 제목을 입력해 주세요.');
  const raw = Array.isArray(input.decisions) ? input.decisions : [];
  if (raw.length > LIMITS.decisions) throw new MinutesInputError(`안건은 ${LIMITS.decisions}개까지 적을 수 있습니다.`);
  const decisions = raw.map(item => ({ text:clean(item?.text, LIMITS.decision), status:DECISION_STATUSES.includes(item?.status) ? item.status : 'proposed' })).filter(item => item.text);
  return { meetingDate, kind, title, summary:clean(input.summary, LIMITS.summary), body:clean(input.body, LIMITS.body), attendees:clean(input.attendees, LIMITS.attendees), sharePhotos:input.sharePhotos === true, decisions };
}

// 정회원 공개본: 승인 스냅숏에서 결정 사항만(공통 모듈 approvedShareEnvelope 의 snapshot 과 같은 최소 범위).
export function memberProjection(row) {
  const snap = parseJson(row?.approved_json);
  if (!snap) return null;
  return {
    id:row.id, meetingDate:snap.meetingDate, kind:snap.kind, title:snap.title, summary:snap.summary || '',
    decisions:(snap.decisions || []).filter(item => item.status === 'agreed').map(item => item.text),
    revision:Number(row.approved_revision || 0), approvedAt:row.approved_at,
  };
}

// 승인본이 「사진 공개」이고 승인 시각 이전에 올린 사진만 정회원에게 보인다(승인 뒤 올린 사진은 다시 승인해야 공개).
export function memberPhotos(row, photos = []) {
  return parseJson(row?.approved_json)?.sharePhotos === true ? photos.filter(photo => photo.uploadedAt <= String(row.approved_at || '')) : [];
}

export function officerView(row) {
  const doc = parseJson(row.draft_json) || {};
  return {
    id:row.id, contract:MINUTES_CONTRACT, state:row.state, version:Number(row.version), revision:Number(row.revision),
    ...doc, published:Boolean(row.approved_json), approvedRevision:Number(row.approved_revision || 0), approvedAt:row.approved_at || '', approvedBy:row.approved_by || '',
    createdBy:row.created_by, createdAt:row.created_at, updatedBy:row.updated_by, updatedAt:row.updated_at,
  };
}

function parseJson(value) { try { return value ? JSON.parse(value) : null; } catch { return null; } }

const readySchemas = new WeakSet();
export async function ensureMinutesSchema(db) {
  if (readySchemas.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_minutes (id TEXT PRIMARY KEY, meeting_date TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'draft', version INTEGER NOT NULL DEFAULT 1, revision INTEGER NOT NULL DEFAULT 1, draft_json TEXT NOT NULL, approved_json TEXT, approved_revision INTEGER, approved_by TEXT, approved_at TEXT, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_by TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_minutes_date ON cgma_minutes(meeting_date DESC)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_minutes_revisions (minutes_id TEXT NOT NULL, revision INTEGER NOT NULL, draft_json TEXT NOT NULL, saved_by TEXT NOT NULL, saved_at TEXT NOT NULL, PRIMARY KEY(minutes_id, revision))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_agenda_drafts (id TEXT PRIMARY KEY, meeting_date TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_proposal_drafts (id TEXT PRIMARY KEY, agency TEXT NOT NULL, meeting_date TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, version INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_minutes_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, minutes_id TEXT NOT NULL, action TEXT NOT NULL, actor TEXT NOT NULL, version INTEGER NOT NULL, revision INTEGER NOT NULL, created_at TEXT NOT NULL)`),
  ]);
  readySchemas.add(db);
}

// 정회원·임원 판별은 수입·지출 열람과 같은 기준(상인회 공간 활동 맥락 + 관리 역할, 또는 최고관리자 세션)이다.
export async function minutesSession(request, env, deps) {
  const header = request.headers.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return { response:deps.json({ authenticated:false, error:'로그인이 필요합니다.', code:'CGMA_MINUTES_LOGIN_REQUIRED' }, 401) };
  if (token.split('.').length === 3) {
    try {
      const [user, raw] = await Promise.all([
        deps.supabaseJson('/auth/v1/user', token, env),
        deps.supabaseJson('/rest/v1/rpc/current_site_activity_contexts', token, env, { method:'POST', body:'{}' }),
      ]);
      const context = (Array.isArray(raw) ? raw : []).find(item => deps.workspaceSlugs.has(String(item?.tenant || '').trim().toLowerCase()));
      if (user?.id && user?.email && context?.tenant_id) {
        const workspaceRole = String(context.authorization_role || '').trim().toLowerCase();
        const admin = await deps.adminSession(request, env).catch(() => ({}));
        const superAdmin = Boolean(admin?.session);
        const officer = deps.adminRoles.has(workspaceRole) || superAdmin;
        return { session:{ email:String(user.email).toLowerCase(), officer, approver:superAdmin || APPROVER_ROLES.has(workspaceRole), chair:superAdmin || context.platform_admin_active === true, workspaceRole } };
      }
    } catch (error) {
      const status = Number(error?.status || 0);
      if (status === 401 || status === 403) return { response:deps.json({ authenticated:false, error:'로그인이 만료되었습니다.', code:'CGMA_MINUTES_AUTH_EXPIRED' }, 401) };
      console.error('CGMA minutes session failed', error);
      return { response:deps.json({ authenticated:false, error:'권한을 확인할 수 없습니다.', code:'CGMA_MINUTES_AUTH_UNAVAILABLE' }, 503) };
    }
  }
  const admin = await deps.adminSession(request, env);
  if (admin.session) return { session:{ email:String(admin.session.email || ''), officer:true, approver:true, chair:true, workspaceRole:String(admin.session.role || '') } };
  if ([401, 403].includes(Number(admin.response?.status))) return { response:deps.json({ authenticated:false, error:'청계면상인회 정회원 계정으로 로그인해 주세요.', code:'CGMA_MINUTES_MEMBER_REQUIRED' }, 403) };
  return admin;
}

export async function handleCgmaMinutes(request, env, deps) {
  const url = new URL(request.url);
  const root = `${deps.base}${CGMA_MINUTES_PATH}`;
  if (url.pathname !== root && !url.pathname.startsWith(`${root}/`)) return null;
  const reply = (data, status = 200) => { const response = deps.json(data, status); response.headers.set('cache-control', 'no-store'); return response; };
  const db = env.DB;
  if (!db) return reply({ error:'회의록 저장소를 사용할 수 없습니다.', code:'CGMA_MINUTES_DB_UNAVAILABLE' }, 503);
  const auth = await (deps.session || minutesSession)(request, env, deps);
  if (!auth.session) return auth.response;
  const { session } = auth;
  const sub = url.pathname.slice(root.length) || '/';
  const now = (deps.now || (() => new Date().toISOString()))();
  const officerOnly = () => reply({ error:'임원만 회의록을 작성·관리할 수 있습니다.', code:'CGMA_MINUTES_OFFICER_REQUIRED' }, 403);
  // 감사 기록은 같은 묶음의 변경이 실제로 일어났을 때만 남긴다(해당 id 의 version 이 기대값일 때).
  const audit = (id, action, version, revision) => db.prepare(`INSERT INTO cgma_minutes_audit(minutes_id,action,actor,version,revision,created_at) SELECT ?,?,?,?,?,? WHERE (SELECT version FROM cgma_minutes WHERE id=?)=?`).bind(id, action, session.email, version, revision, now, id, version);
  const files = { db, bucket:env.R2_BUCKET };
  try {
    await ensureMinutesSchema(db);
    if (sub === '/published' && request.method === 'GET') {
      const rows = await db.prepare(`SELECT id,approved_json,approved_revision,approved_at FROM cgma_minutes WHERE approved_json IS NOT NULL ORDER BY meeting_date DESC, approved_at DESC LIMIT 200`).all();
      const found = rows.results || [], shared = found.filter(r => parseJson(r.approved_json)?.sharePhotos === true).map(r => r.id);
      // 사진 목록을 못 읽어도 결정 사항은 보인다.
      const photos = shared.length && env.R2_BUCKET ? await listEvidenceForEntries(files, MINUTES_FILE_SCOPES.photo, shared).catch(error => { console.error('CGMA minutes photos unavailable', error?.message || error); return {}; }) : {};
      const items = found.map(r => { const item = memberProjection(r); return item && { ...item, photos:memberPhotos(r, photos[r.id]) }; }).filter(Boolean).sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
      return reply({ ok:true, items, officer:session.officer });
    }
    const shown = sub.match(/^\/([0-9a-f-]{36})\/photos\/([0-9a-f-]{36})$/);
    if (shown && request.method === 'GET') {
      const target = await row(db, shown[1]), list = target ? (await listEvidence(files, MINUTES_FILE_SCOPES.photo, shown[1]))[shown[1]] : [];
      if (!memberPhotos(target, list).some(photo => photo.id === shown[2])) return reply({ error:'공개된 사진이 아닙니다.', code:'CGMA_MINUTES_NOT_FOUND' }, 404);
      return await evidenceImageResponse(files, { scope:MINUTES_FILE_SCOPES.photo, id:shown[2], entryId:shown[1] });
    }
    if (sub === '/agendas' || sub.startsWith('/agendas/')) return await agendaDrafts(request, { reply, db, session, now, id:sub.slice('/agendas/'.length), version:url.searchParams.get('version') });
    if (sub === '/proposals' || sub.startsWith('/proposals/')) return await proposalDrafts(request, { reply, db, session, now, id:sub.slice('/proposals/'.length), version:url.searchParams.get('version') });
    if (!session.officer) return officerOnly();
    const attached = sub.match(/^\/([0-9a-f-]{36})\/files(?:\/(receipt|photo)(?:\/([0-9a-f-]{36}))?)?$/);
    if (attached) return await minutesFiles(request, { reply, db, files, session, entryId:attached[1], kind:attached[2], fileId:attached[3] });
    if (sub === '/' && request.method === 'GET') {
      const rows = await db.prepare(`SELECT * FROM cgma_minutes ORDER BY meeting_date DESC, created_at DESC LIMIT 300`).all();
      return reply({ ok:true, items:(rows.results || []).map(officerView), approver:session.approver, chair:session.chair === true, kinds:MINUTE_KINDS, statuses:DECISION_STATUSES });
    }
    if (sub === '/' && request.method === 'POST') {
      const doc = normalizeMinutesInput(await request.json().catch(() => null));
      const id = crypto.randomUUID();
      await db.batch([
        db.prepare(`INSERT INTO cgma_minutes(id,meeting_date,state,version,revision,draft_json,created_by,created_at,updated_by,updated_at) VALUES(?,?,'draft',1,1,?,?,?,?,?)`).bind(id, doc.meetingDate, JSON.stringify(doc), session.email, now, session.email, now),
        audit(id, 'created', 1, 1),
      ]);
      return reply({ ok:true, item:officerView(await row(db, id)) }, 201);
    }
    const match = sub.match(/^\/([0-9a-f-]{36})(?:\/(review|approve|amend))?$/);
    if (!match || !ID_RE.test(match[1])) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_MINUTES_NOT_FOUND' }, 404);
    const [, id, action] = match;
    const current = await row(db, id);
    if (!current) return reply({ error:'대상을 찾을 수 없습니다.', code:'CGMA_MINUTES_NOT_FOUND' }, 404);
    const body = request.method === 'DELETE' ? {} : await request.json().catch(() => ({}));
    const version = Number(current.version);
    if (Number(body?.version ?? url.searchParams.get('version')) !== version) return reply({ error:'다른 임원이 먼저 고쳤습니다. 새로 불러온 뒤 다시 시도해 주세요.', code:'CGMA_MINUTES_STALE', item:officerView(current) }, 409);
    const next = version + 1;
    const update = (sql, ...values) => db.prepare(`UPDATE cgma_minutes SET ${sql}, version=?, updated_by=?, updated_at=? WHERE id=? AND version=?`).bind(...values, next, session.email, now, id, version);
    let statements;
    if (!action && request.method === 'PUT') {
      if (current.state === 'approved') return reply({ error:'승인된 회의록은 「정정」을 누른 뒤 고칠 수 있습니다.', code:'CGMA_MINUTES_FROZEN' }, 409);
      const doc = normalizeMinutesInput(body);
      const revision = Number(current.revision) + 1;
      statements = [
        update(`meeting_date=?, draft_json=?, revision=?, state='draft'`, doc.meetingDate, JSON.stringify(doc), revision),
        db.prepare(`INSERT OR IGNORE INTO cgma_minutes_revisions(minutes_id,revision,draft_json,saved_by,saved_at) SELECT ?,?,?,?,? WHERE (SELECT version FROM cgma_minutes WHERE id=?)=?`).bind(id, Number(current.revision), current.draft_json, current.updated_by, current.updated_at, id, next),
        audit(id, 'edited', next, revision),
      ];
    } else if (action === 'review' && request.method === 'POST') {
      if (current.state !== 'draft') return reply({ error:'작성중인 회의록만 검토요청할 수 있습니다.', code:'CGMA_MINUTES_STATE' }, 409);
      const doc = parseJson(current.draft_json) || {};
      if (!doc.summary && !doc.body && !(doc.decisions || []).length) return reply({ error:'내용이 비어 있습니다.', code:'CGMA_MINUTES_EMPTY' }, 400);
      statements = [update(`state='review'`), audit(id, 'review_requested', next, Number(current.revision))];
    } else if (action === 'approve' && request.method === 'POST') {
      if (!session.approver) return reply({ error:'승인은 회장(사이트 관리자)만 할 수 있습니다.', code:'CGMA_MINUTES_APPROVER_REQUIRED' }, 403);
      // 2026-12-23 회장 지시: 최고관리자(회장)가 쓴 회의록은 검토요청 없이 바로 승인·공개한다. 임원이 쓴 것은 검토요청 뒤 회장 승인.
      if (!['draft', 'review'].includes(current.state)) return reply({ error:'승인할 수 있는 상태가 아닙니다.', code:'CGMA_MINUTES_STATE' }, 409);
      if (current.state === 'draft' && !session.approver) return reply({ error:'검토요청된 회의록만 승인할 수 있습니다.', code:'CGMA_MINUTES_STATE' }, 409);
      const draftDoc = parseJson(current.draft_json) || {};
      if (!draftDoc.summary && !draftDoc.body && !(draftDoc.decisions || []).length) return reply({ error:'내용이 비어 있습니다.', code:'CGMA_MINUTES_EMPTY' }, 400);
      if (Number(body?.revision) !== Number(current.revision)) return reply({ error:'검토한 뒤 내용이 바뀌었습니다. 새로 불러와 확인해 주세요.', code:'CGMA_MINUTES_STALE_REVISION' }, 409);
      statements = [update(`state='approved', approved_json=draft_json, approved_revision=revision, approved_by=?, approved_at=?`, session.email, now), audit(id, 'approved', next, Number(current.revision))];
    } else if (action === 'amend' && request.method === 'POST') {
      if (!session.approver) return reply({ error:'정정은 회장(사이트 관리자)만 열 수 있습니다.', code:'CGMA_MINUTES_APPROVER_REQUIRED' }, 403);
      if (current.state !== 'approved') return reply({ error:'승인된 회의록만 정정할 수 있습니다.', code:'CGMA_MINUTES_STATE' }, 409);
      statements = [update(`state='draft'`), audit(id, 'amendment_opened', next, Number(current.revision))];
    } else if (!action && request.method === 'DELETE') {
      if (current.approved_json || current.state === 'approved') return reply({ error:'공개된 적 있는 회의록은 삭제하지 않습니다(기록 보존).', code:'CGMA_MINUTES_KEEP' }, 409);
      if (env.R2_BUCKET) {
        const left = await Promise.all(Object.values(MINUTES_FILE_SCOPES).map(scope => listEvidence(files, scope, id)));
        if (left.some(list => list[id]?.length)) return reply({ error:'영수증·사진이 첨부된 회의록입니다. 첨부를 먼저 삭제해 주세요.', code:'CGMA_MINUTES_HAS_FILES' }, 409);
      }
      // 삭제: 감사 기록을 먼저(현재 version 일 때만) 남기고, 같은 version 일 때만 지운다.
      statements = [db.prepare(`DELETE FROM cgma_minutes WHERE id=? AND version=? AND approved_json IS NULL`).bind(id, version), db.prepare(`DELETE FROM cgma_minutes_revisions WHERE minutes_id=? AND NOT EXISTS (SELECT 1 FROM cgma_minutes WHERE id=?)`).bind(id, id)];
      statements.unshift(audit(id, 'deleted', version, Number(current.revision)));
    } else {
      return reply({ error:'지원하지 않는 요청입니다.', code:'CGMA_MINUTES_METHOD' }, 405);
    }
    const results = await db.batch(statements);
    // 실제 변경 여부는 회의록 행을 바꾼 문장(수정·상태 변경은 첫 문장, 삭제는 두 번째)으로 판단한다.
    const changed = Number(results[request.method === 'DELETE' ? 1 : 0]?.meta?.changes || 0) > 0;
    if (!changed) return reply({ error:'다른 임원이 먼저 고쳤습니다. 새로 불러온 뒤 다시 시도해 주세요.', code:'CGMA_MINUTES_STALE' }, 409);
    const after = request.method === 'DELETE' ? null : await row(db, id);
    return reply({ ok:true, item:after ? officerView(after) : null, deleted:request.method === 'DELETE' });
  } catch (error) {
    if (error instanceof MinutesInputError) return reply({ error:error.message, code:error.code }, 400);
    if (/^EVIDENCE_/.test(error?.code || '')) return reply({ error:error.message, code:error.code }, error.status);
    console.error('CGMA minutes failed', error);
    return reply({ error:'회의록을 처리하지 못했습니다.', code:'CGMA_MINUTES_FAILED' }, 500);
  }
}

const agendaView = r => ({ id:r.id, meetingDate:r.meeting_date, title:r.title, body:r.body, version:Number(r.version), updatedAt:r.updated_at });
async function agendaDrafts(request, { reply, db, session, now, id, version }) {
  if (session.chair !== true) return reply({ error:'안건 초안은 회장만 볼 수 있습니다.', code:'CGMA_AGENDA_CHAIR_REQUIRED' }, 403);
  const find = key => db.prepare(`SELECT * FROM cgma_agenda_drafts WHERE id=?`).bind(key).first();
  const method = request.method;
  if (!id && method === 'GET') {
    const rows = await db.prepare(`SELECT * FROM cgma_agenda_drafts ORDER BY meeting_date DESC, updated_at DESC LIMIT 200`).all();
    return reply({ ok:true, items:(rows.results || []).map(agendaView) });
  }
  if ((!id && method === 'POST') || (ID_RE.test(id) && method === 'PUT')) {
    const body = await request.json().catch(() => null);
    const doc = normalizeMinutesInput({ meetingDate:body?.meetingDate, title:body?.title, body:body?.body });
    if (!doc.body) throw new MinutesInputError('안건 내용을 입력해 주세요.');
    if (!id) {
      const key = crypto.randomUUID();
      await db.prepare(`INSERT INTO cgma_agenda_drafts(id,meeting_date,title,body,version,created_by,created_at,updated_at) VALUES(?,?,?,?,1,?,?,?)`).bind(key, doc.meetingDate, doc.title, doc.body, session.email, now, now).run();
      return reply({ ok:true, item:agendaView(await find(key)) }, 201);
    }
    const done = await db.prepare(`UPDATE cgma_agenda_drafts SET meeting_date=?, title=?, body=?, version=version+1, updated_at=? WHERE id=? AND version=?`).bind(doc.meetingDate, doc.title, doc.body, now, id, Number(body?.version)).run();
    if (!Number(done?.meta?.changes)) return reply({ error:'초안이 바뀌었거나 없습니다. 새로 불러온 뒤 다시 시도해 주세요.', code:'CGMA_AGENDA_STALE' }, 409);
    return reply({ ok:true, item:agendaView(await find(id)) });
  }
  if (ID_RE.test(id) && method === 'DELETE') {
    const done = await db.prepare(`DELETE FROM cgma_agenda_drafts WHERE id=? AND version=?`).bind(id, Number(version)).run();
    if (!Number(done?.meta?.changes)) return reply({ error:'초안이 바뀌었거나 없습니다. 새로 불러온 뒤 다시 시도해 주세요.', code:'CGMA_AGENDA_STALE' }, 409);
    return reply({ ok:true, deleted:true });
  }
  return reply({ error:'지원하지 않는 요청입니다.', code:'CGMA_MINUTES_METHOD' }, 405);
}

const proposalView = r => ({ ...agendaView(r), agency:r.agency });
async function proposalDrafts(request, { reply, db, session, now, id, version }) {
  if (session.chair !== true) return reply({ error:'제안서는 회장만 볼 수 있습니다.', code:'CGMA_PROPOSAL_CHAIR_REQUIRED' }, 403);
  const find = key => db.prepare(`SELECT * FROM cgma_proposal_drafts WHERE id=?`).bind(key).first();
  const stale = () => reply({ error:'제안서가 바뀌었거나 없습니다. 새로 불러온 뒤 다시 시도해 주세요.', code:'CGMA_PROPOSAL_STALE' }, 409);
  const method = request.method;
  if (!id && method === 'GET') {
    // 기관 탭 순서가 흔들리지 않게 등록한 순서대로 보낸다.
    const rows = await db.prepare(`SELECT * FROM cgma_proposal_drafts ORDER BY created_at, rowid LIMIT 200`).all();
    return reply({ ok:true, items:(rows.results || []).map(proposalView) });
  }
  if ((!id && method === 'POST') || (ID_RE.test(id) && method === 'PUT')) {
    const body = await request.json().catch(() => null);
    const agency = clean(body?.agency, 40).replace(/\s+/g, ' ');
    if (!agency) throw new MinutesInputError('기관 이름을 입력해 주세요.');
    const doc = normalizeMinutesInput({ meetingDate:body?.meetingDate, title:body?.title, body:body?.body });
    if (!doc.body) throw new MinutesInputError('제안 내용을 입력해 주세요.');
    if (!id) {
      const key = crypto.randomUUID();
      await db.prepare(`INSERT INTO cgma_proposal_drafts(id,agency,meeting_date,title,body,version,created_by,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?,?)`).bind(key, agency, doc.meetingDate, doc.title, doc.body, session.email, now, now).run();
      return reply({ ok:true, item:proposalView(await find(key)) }, 201);
    }
    const done = await db.prepare(`UPDATE cgma_proposal_drafts SET agency=?, meeting_date=?, title=?, body=?, version=version+1, updated_at=? WHERE id=? AND version=?`).bind(agency, doc.meetingDate, doc.title, doc.body, now, id, Number(body?.version)).run();
    return Number(done?.meta?.changes) ? reply({ ok:true, item:proposalView(await find(id)) }) : stale();
  }
  if (ID_RE.test(id) && method === 'DELETE') {
    const done = await db.prepare(`DELETE FROM cgma_proposal_drafts WHERE id=? AND version=?`).bind(id, Number(version)).run();
    return Number(done?.meta?.changes) ? reply({ ok:true, deleted:true }) : stale();
  }
  return reply({ error:'지원하지 않는 요청입니다.', code:'CGMA_MINUTES_METHOD' }, 405);
}

async function minutesFiles(request, { reply, db, files, session, entryId, kind, fileId }) {
  const minutes = await row(db, entryId);
  if (!minutes) return reply({ error:'회의록을 찾을 수 없습니다.', code:'CGMA_MINUTES_NOT_FOUND' }, 404);
  const method = request.method, scope = MINUTES_FILE_SCOPES[kind];
  const list = async key => (await listEvidence(files, key, entryId))[entryId] || [];
  if (!kind && method === 'GET') return reply({ ok:true, files:{ receipt:await list(MINUTES_FILE_SCOPES.receipt), photo:await list(MINUTES_FILE_SCOPES.photo) } });
  if (kind && !fileId && method === 'POST') {
    await addEvidence(files, { scope, entryId, bytes:await request.arrayBuffer(), actor:session.email });
    return reply({ ok:true, items:await list(scope) }, 201);
  }
  if (fileId && method === 'GET') return evidenceImageResponse(files, { scope, id:fileId, entryId });
  if (fileId && method === 'DELETE') {
    if (minutes.approved_json && !session.approver) return reply({ error:'공개된 회의록의 첨부는 회장(사이트 관리자)만 삭제할 수 있습니다.', code:'CGMA_MINUTES_APPROVER_REQUIRED' }, 403);
    await removeEvidence(files, { scope, id:fileId, entryId, actor:session.email });
    return reply({ ok:true, items:await list(scope) });
  }
  return reply({ error:'지원하지 않는 요청입니다.', code:'CGMA_MINUTES_METHOD' }, 405);
}

async function row(db, id) { return db.prepare(`SELECT * FROM cgma_minutes WHERE id=?`).bind(id).first(); }
