// 학습자 → 교육자 성장: 신청·동의·심사 (과제 #12480 4단계)
//
// 원칙
// - 학습 완료·자기 점수·구독 기간으로 교육자 자격을 자동 부여하지 않는다. 사람(최고관리자)이 심사한다.
// - 학습기록은 학습자가 동의할 때만 신청서에 요약해 붙인다. 동의를 철회하면 요약·포트폴리오를 지우고,
//   학습기록 원본(learning_progress)은 그대로 둔다.
// - 유료 구독을 교육자 활동의 조건으로 삼지 않는다. 결제와 연결되지 않는다.
// - 승인된 신청만 교육자 이용권(강의용·편집)의 근거가 된다.
import authWorker from './auth-worker.js';
import { isSuperAdminRole } from './ekodi-site-ai-roster.js';

export const EDUCATOR_TRACKS = Object.freeze([
  { id: 'sharing', ko: '지식나눔 교육자', note: '삶과 경험 나눔, 무료 강의·소모임' },
  { id: 'registered', ko: '등록 강사', note: '교육과정 설계, 온라인 강의 개설·운영' },
  { id: 'professional', ko: '전문강사', note: '기관 출강·위탁교육·유료 전문교육' },
]);
export const DECISIONS = Object.freeze(['approved', 'needs_more', 'rejected']);
const OPEN = new Set(['submitted', 'needs_more']);
const TRACK_IDS = new Set(EDUCATOR_TRACKS.map((t) => t.id));

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const now = () => new Date().toISOString();
const newId = () => `edapp_${crypto.randomUUID()}`;

export async function ensureEducatorSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS educator_applications (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, applicant_email TEXT NOT NULL DEFAULT '',
      track TEXT NOT NULL, intro TEXT NOT NULL, experience TEXT NOT NULL DEFAULT '', portfolio_url TEXT NOT NULL DEFAULT '',
      consent_portfolio INTEGER NOT NULL DEFAULT 0, consent_learning INTEGER NOT NULL DEFAULT 0, learning_snapshot TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'submitted', review_note TEXT NOT NULL DEFAULT '', reviewer TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL, updated_at TEXT NOT NULL, decided_at TEXT, consent_withdrawn_at TEXT)`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_educator_applications_user ON educator_applications(user_id, created_at DESC)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_educator_applications_status ON educator_applications(status, created_at DESC)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS educator_application_events (
      id TEXT PRIMARY KEY, application_id TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_educator_application_events_app ON educator_application_events(application_id, created_at)'),
  ]);
}

export function validateApplication(body) {
  const track = clean(body?.track, 40);
  const intro = clean(body?.intro, 2000);
  const experience = clean(body?.experience, 3000);
  const portfolioUrl = clean(body?.portfolioUrl, 500);
  if (!TRACK_IDS.has(track)) return { error: 'invalid_track' };
  if (intro.length < 20) return { error: 'intro_too_short' };
  if (portfolioUrl && !/^https:\/\/[^\s<>"']+$/i.test(portfolioUrl)) return { error: 'invalid_portfolio_url' };
  if (body?.consentPortfolio !== true) return { error: 'portfolio_consent_required' };
  return { track, intro, experience, portfolioUrl, consentLearning: body?.consentLearning === true };
}

async function learningSnapshot(db, userId) {
  const rows = await db.prepare("SELECT skill_id, completed_at FROM learning_progress WHERE user_id=? AND status='completed' ORDER BY completed_at DESC LIMIT 50").bind(userId).all().catch(() => ({ results: [] }));
  const completed = (rows.results || []).map((r) => ({ skill: r.skill_id, completedAt: r.completed_at || null }));
  return JSON.stringify({ completedSkills: completed.length, items: completed, note: '학습 완료 기록은 심사 참고자료이며 자격의 근거가 아닙니다.' });
}

function view(row, { forReviewer = false } = {}) {
  const base = {
    id: row.id, track: row.track, status: row.status, intro: row.intro, experience: row.experience,
    portfolioUrl: row.portfolio_url, consentLearning: Boolean(row.consent_learning), consentPortfolio: Boolean(row.consent_portfolio),
    reviewNote: row.review_note, createdAt: row.created_at, decidedAt: row.decided_at, consentWithdrawnAt: row.consent_withdrawn_at,
  };
  if (forReviewer) {
    let snapshot = null;
    try { snapshot = row.learning_snapshot ? JSON.parse(row.learning_snapshot) : null; } catch { snapshot = null; }
    return { ...base, applicantEmail: row.applicant_email, learningSnapshot: snapshot, reviewer: row.reviewer };
  }
  return base;
}

async function logEvent(db, applicationId, actor, action, detail = '') {
  await db.prepare('INSERT INTO educator_application_events(id,application_id,actor,action,detail,created_at) VALUES(?,?,?,?,?,?)')
    .bind(`edevt_${crypto.randomUUID()}`, applicationId, clean(actor, 200), action, clean(detail, 500), now()).run();
}

export async function isApprovedEducator(db, userId) {
  if (!db || !userId) return false;
  try {
    await ensureEducatorSchema(db);
    const row = await db.prepare("SELECT id FROM educator_applications WHERE user_id=? AND status='approved' LIMIT 1").bind(userId).first();
    return Boolean(row);
  } catch { return false; }
}

async function sessionSuperAdmin(request, env) {
  const url = new URL(request.url);
  url.pathname = '/api/session';
  url.search = '';
  let session = null;
  try {
    const response = await authWorker.fetch(new Request(url.toString(), { method: 'GET', headers: request.headers }), env);
    if (!response.ok) return null;
    session = await response.json().catch(() => null);
  } catch { return null; }
  if (session?.authenticated !== true || !isSuperAdminRole(session.role)) return null;
  return { name: clean(session.email, 180) || clean(session.role, 80) };
}

function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try { return origin === new URL(request.url).origin; } catch { return false; }
}

// /api/learning/educator/me | apply | withdraw         — 로그인한 학습자 본인
// /api/learning/educator/review | review/<id>           — 최고관리자 세션
export async function handleEducatorReview(request, url, env, { identify, subjectOf, respond, resolveReviewer = sessionSuperAdmin }) {
  const db = env?.DB;
  const rest = url.pathname.slice('/api/learning/educator/'.length).replace(/\/+$/, '');
  if (!db) return respond({ error: 'educator_storage_unavailable' }, 503);
  if (request.method === 'POST' && !sameOrigin(request)) return respond({ error: 'origin_forbidden' }, 403);

  if (rest === 'tracks' && request.method === 'GET') return respond({ tracks: EDUCATOR_TRACKS, paid: false }, 200);

  if (rest === 'review' || rest.startsWith('review/')) {
    const reviewer = await resolveReviewer(request, env);
    if (!reviewer) return respond({ error: 'super_admin_required' }, 403);
    await ensureEducatorSchema(db);
    if (rest === 'review' && request.method === 'GET') {
      const status = clean(url.searchParams.get('status'), 20);
      const rows = status
        ? await db.prepare('SELECT * FROM educator_applications WHERE status=? ORDER BY created_at DESC LIMIT 100').bind(status).all()
        : await db.prepare('SELECT * FROM educator_applications ORDER BY created_at DESC LIMIT 100').all();
      return respond({ applications: (rows.results || []).map((r) => view(r, { forReviewer: true })), tracks: EDUCATOR_TRACKS }, 200);
    }
    if (request.method === 'POST' && rest.startsWith('review/')) {
      const id = clean(decodeURIComponent(rest.slice('review/'.length)), 80);
      const body = await request.json().catch(() => ({}));
      const decision = clean(body?.decision, 20);
      const note = clean(body?.note, 1000);
      if (!DECISIONS.includes(decision)) return respond({ error: 'invalid_decision' }, 400);
      if (decision !== 'approved' && note.length < 2) return respond({ error: 'note_required' }, 400);
      const row = await db.prepare('SELECT * FROM educator_applications WHERE id=?').bind(id).first();
      if (!row) return respond({ error: 'application_not_found' }, 404);
      if (!OPEN.has(row.status)) return respond({ error: 'application_not_open', status: row.status }, 409);
      const at = now();
      await db.prepare('UPDATE educator_applications SET status=?, review_note=?, reviewer=?, decided_at=?, updated_at=? WHERE id=?')
        .bind(decision, note, reviewer.name, at, at, id).run();
      await logEvent(db, id, reviewer.name, `decision:${decision}`, note);
      return respond({ ok: true, id, status: decision }, 200);
    }
    return respond({ error: 'method_not_allowed' }, 405);
  }

  const who = await identify();
  if (!who) return respond({ error: 'learning_auth_required' }, 401);
  const userId = subjectOf(who);
  await ensureEducatorSchema(db);

  if (rest === 'me' && request.method === 'GET') {
    const rows = await db.prepare('SELECT * FROM educator_applications WHERE user_id=? ORDER BY created_at DESC LIMIT 20').bind(userId).all();
    const apps = (rows.results || []).map((r) => view(r));
    return respond({ applications: apps, approved: apps.some((a) => a.status === 'approved'), paid: false }, 200);
  }

  if (rest === 'apply' && request.method === 'POST') {
    const body = await request.json().catch(() => null);
    const input = validateApplication(body);
    if (input.error) return respond({ error: input.error }, 400);
    const open = await db.prepare("SELECT id FROM educator_applications WHERE user_id=? AND status IN ('submitted','needs_more') LIMIT 1").bind(userId).first();
    if (open) return respond({ error: 'application_already_open', id: open.id }, 409);
    const id = newId();
    const at = now();
    const snapshot = input.consentLearning ? await learningSnapshot(db, userId) : '';
    await db.prepare(`INSERT INTO educator_applications(id,user_id,applicant_email,track,intro,experience,portfolio_url,consent_portfolio,consent_learning,learning_snapshot,status,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,'submitted',?,?)`)
      .bind(id, userId, clean(who.email, 200), input.track, input.intro, input.experience, input.portfolioUrl, 1, input.consentLearning ? 1 : 0, snapshot, at, at).run();
    await logEvent(db, id, userId, 'submitted', input.consentLearning ? 'learning_shared' : 'learning_not_shared');
    return respond({ ok: true, id, status: 'submitted' }, 201);
  }

  if (rest === 'withdraw' && request.method === 'POST') {
    const rows = await db.prepare("SELECT id FROM educator_applications WHERE user_id=? AND status<>'withdrawn'").bind(userId).all();
    const at = now();
    for (const r of rows.results || []) {
      await db.prepare("UPDATE educator_applications SET status='withdrawn', learning_snapshot='', portfolio_url='', experience='', consent_learning=0, consent_portfolio=0, consent_withdrawn_at=?, updated_at=? WHERE id=?")
        .bind(at, at, r.id).run();
      await logEvent(db, r.id, userId, 'consent_withdrawn', 'learning_progress_kept');
    }
    return respond({ ok: true, withdrawn: (rows.results || []).length, learningRecordsKept: true }, 200);
  }

  return respond({ error: 'learning_endpoint_not_found' }, 404);
}
