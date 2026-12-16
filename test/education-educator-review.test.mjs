import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleEducatorReview, isApprovedEducator, ensureEducatorSchema } from '../education-educator-review.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(new URL('../migrations/0081_learning_fabric.sql', import.meta.url), 'utf8'));
  db.exec(readFileSync(new URL('../migrations/202612161200_educator_applications.sql', import.meta.url), 'utf8'));
  const stmt = (sql) => ({
    _sql: sql, _args: [],
    bind(...args) { return { ...stmt(sql), _args: args, first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => { db.prepare(sql).run(...args); return { success: true }; } }; },
    first: async () => db.prepare(sql).get() ?? null, all: async () => ({ results: db.prepare(sql).all() }), run: async () => { db.exec(sql); return { success: true }; },
  });
  return { raw: db, prepare: stmt, batch: async (list) => { for (const s of list) { if (s._args.length) db.prepare(s._sql).run(...s._args); else db.exec(s._sql); } return []; } };
}

function harness() {
  const env = { DB: d1() };
  const users = { alice: { email: 'alice@example.test' }, bob: { email: 'bob@example.test' } };
  const call = async (who, method, path, body, { admin = false, origin } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (origin) headers.origin = origin;
    const request = new Request(`https://ekodi.kr/api/learning/educator/${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const res = await handleEducatorReview(request, new URL(request.url), env, {
      identify: async () => users[who] || null,
      subjectOf: (u) => `person:${u.email}`,
      respond: (b, s) => new Response(JSON.stringify(b), { status: s }),
      resolveReviewer: async () => (admin ? { name: 'joseph@ekodi.kr' } : null),
    });
    return { status: res.status, data: await res.json() };
  };
  return { env, call };
}
const GOOD = { track: 'sharing', intro: '청계면 이웃과 AI 활용 경험을 나누고 싶습니다. 소모임부터 시작하겠습니다.', portfolioUrl: 'https://ekodi.kr/learn/', consentPortfolio: true, consentLearning: true };

test('applying needs login, a real intro and explicit portfolio consent', async () => {
  const h = harness();
  assert.equal((await h.call(null, 'POST', 'apply', GOOD)).status, 401);
  assert.equal((await h.call('alice', 'POST', 'apply', { ...GOOD, consentPortfolio: false })).data.error, 'portfolio_consent_required');
  assert.equal((await h.call('alice', 'POST', 'apply', { ...GOOD, intro: '짧음' })).data.error, 'intro_too_short');
  assert.equal((await h.call('alice', 'POST', 'apply', { ...GOOD, track: 'superstar' })).data.error, 'invalid_track');
  assert.equal((await h.call('alice', 'POST', 'apply', { ...GOOD, portfolioUrl: 'javascript:alert(1)' })).data.error, 'invalid_portfolio_url');
  assert.equal((await h.call('alice', 'POST', 'apply', GOOD, { origin: 'https://evil.example' })).status, 403);
  const ok = await h.call('alice', 'POST', 'apply', GOOD);
  assert.equal(ok.status, 201);
  assert.equal((await h.call('alice', 'POST', 'apply', GOOD)).status, 409, 'one open application at a time');
});

test('learning records reach the reviewer only with consent, and completing lessons never approves anyone', async () => {
  const h = harness();
  h.env.DB.raw.prepare("INSERT INTO learning_progress(user_id,skill_id,status,score,minutes,evidence,created_at,updated_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .run('person:alice@example.test', 'ai-literacy', 'completed', 100, 10, '', 'x', 'x', '2026-12-01');
  h.env.DB.raw.prepare("INSERT INTO learning_progress(user_id,skill_id,status,score,minutes,evidence,created_at,updated_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .run('person:bob@example.test', 'ai-literacy', 'completed', 100, 10, '', 'x', 'x', '2026-12-01');
  await h.call('alice', 'POST', 'apply', GOOD);
  await h.call('bob', 'POST', 'apply', { ...GOOD, consentLearning: false });
  const list = await h.call(null, 'GET', 'review', null, { admin: true });
  const alice = list.data.applications.find((a) => a.applicantEmail === 'alice@example.test');
  const bob = list.data.applications.find((a) => a.applicantEmail === 'bob@example.test');
  assert.equal(alice.learningSnapshot.completedSkills, 1);
  assert.equal(bob.learningSnapshot, null, 'no consent → no learning data');
  assert.equal(await isApprovedEducator(h.env.DB, 'person:alice@example.test'), false, 'completion alone grants nothing');
  const me = await h.call('alice', 'GET', 'me');
  assert.equal(me.data.applications[0].applicantEmail, undefined, 'applicant view omits reviewer-only fields');
  assert.equal(me.data.paid, false);
});

test('only a super admin reviews; decisions are recorded and approval makes an educator', async () => {
  const h = harness();
  const { data: { id } } = await h.call('alice', 'POST', 'apply', GOOD);
  assert.equal((await h.call('alice', 'GET', 'review')).status, 403);
  assert.equal((await h.call('alice', 'POST', `review/${id}`, { decision: 'approved' })).status, 403, 'applicant cannot approve self');
  assert.equal((await h.call(null, 'POST', `review/${id}`, { decision: 'rejected' }, { admin: true })).data.error, 'note_required');
  assert.equal((await h.call(null, 'POST', `review/${id}`, { decision: 'needs_more', note: '강의 시연 영상을 추가해 주세요.' }, { admin: true })).status, 200);
  assert.equal((await h.call(null, 'POST', `review/${id}`, { decision: 'approved' }, { admin: true })).status, 200);
  assert.equal(await isApprovedEducator(h.env.DB, 'person:alice@example.test'), true);
  assert.equal((await h.call(null, 'POST', `review/${id}`, { decision: 'rejected', note: '재심' }, { admin: true })).status, 409, 'closed application cannot be re-decided');
  const events = h.env.DB.raw.prepare('SELECT action, actor FROM educator_application_events WHERE application_id=? ORDER BY created_at').all(id);
  assert.deepEqual(events.map((e) => e.action), ['submitted', 'decision:needs_more', 'decision:approved']);
  assert.equal(events[2].actor, 'joseph@ekodi.kr');
});

test('withdrawing consent erases shared data, revokes the educator status, and keeps learning records', async () => {
  const h = harness();
  h.env.DB.raw.prepare("INSERT INTO learning_progress(user_id,skill_id,status,score,minutes,evidence,created_at,updated_at,completed_at) VALUES(?,?,?,?,?,?,?,?,?)")
    .run('person:alice@example.test', 'ai-literacy', 'completed', 100, 10, '', 'x', 'x', '2026-12-01');
  const { data: { id } } = await h.call('alice', 'POST', 'apply', GOOD);
  await h.call(null, 'POST', `review/${id}`, { decision: 'approved' }, { admin: true });
  const w = await h.call('alice', 'POST', 'withdraw');
  assert.equal(w.status, 200);
  assert.equal(w.data.learningRecordsKept, true);
  const row = h.env.DB.raw.prepare('SELECT * FROM educator_applications WHERE id=?').get(id);
  assert.equal(row.status, 'withdrawn');
  assert.equal(row.learning_snapshot, '');
  assert.equal(row.portfolio_url, '');
  assert.equal(await isApprovedEducator(h.env.DB, 'person:alice@example.test'), false);
  assert.equal(h.env.DB.raw.prepare('SELECT COUNT(*) n FROM learning_progress WHERE user_id=?').get('person:alice@example.test').n, 1);
});

test('missing storage fails closed and runtime schema matches the migration', async () => {
  const request = new Request('https://ekodi.kr/api/learning/educator/me');
  const res = await handleEducatorReview(request, new URL(request.url), {}, { identify: async () => ({ email: 'a' }), subjectOf: () => 'x', respond: (b, s) => new Response(JSON.stringify(b), { status: s }) });
  assert.equal(res.status, 503);
  assert.equal(await isApprovedEducator(null, 'x'), false);
  const db = d1();
  await ensureEducatorSchema(db); // idempotent over the migrated schema
});

test('through the real learning API, review without an admin session is refused', async () => {
  const { handleLearningControl } = await import('../learning-control.js');
  const sqlite = d1();
  const res = await handleLearningControl(new Request('https://ekodi.kr/api/learning/educator/review'), { DB: sqlite });
  assert.equal(res.status, 403);
  const tracks = await handleLearningControl(new Request('https://ekodi.kr/api/learning/educator/tracks'), { DB: sqlite });
  assert.equal(tracks.status, 200);
  const anon = await handleLearningControl(new Request('https://ekodi.kr/api/learning/educator/apply', { method: 'POST', body: '{}' }), { DB: sqlite });
  assert.equal(anon.status, 401);
});

test('review page is admin-only noindex, scripts are external, and the router serves it before /learn', async () => {
  const { isEducatorReviewPath, educatorReviewPage, educatorReviewScript } = await import('../educator-review-page.js');
  assert.ok(isEducatorReviewPath('/learn/review/') && isEducatorReviewPath('/learn/review/app.js') && !isEducatorReviewPath('/learn/'));
  const page = educatorReviewPage();
  assert.equal(page.headers.get('x-robots-tag'), 'noindex, nofollow');
  const html = await page.text();
  assert.doesNotMatch(html, /<script>(?!<\/script>)/, 'no inline script');
  assert.match(html, /src="\/learn\/review\/app\.js"/);
  const app = await educatorReviewScript().text();
  assert.match(app, /credentials:'include'/);
  assert.doesNotMatch(app, /innerHTML/, 'review UI renders applicant text with textContent only');
  const router = readFileSync(new URL('../platform-router-entry-worker.js', import.meta.url), 'utf8');
  assert.ok(router.indexOf('isEducatorReviewPath(url.pathname)') < router.indexOf('isLearningPath(url.pathname)'));
  const learn = readFileSync(new URL('../learning-page.js', import.meta.url), 'utf8');
  assert.match(learn, /id="educatorTitle">교육자로 성장하기</);
  assert.match(learn, /\/api\/learning\/educator\/apply/);
  assert.match(learn, /유료 구독은 필요 없습니다/);
  assert.match(learn, /\.educator \[hidden\]\{display:none!important\}/, 'display:grid must not reveal the hidden form to logged-out visitors');
});
