// EKODI-USER-ASSIST-001 / EKODI-USER-FEEDBACK-001 (2026-12-10)
// 「도움」 탭: 쉬운 화면 · 불편 신고 · 내 에코디, 그리고 /my 「내 기록 한눈에」.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { handleSiteAiDesk, maskFeedbackText, feedbackSiteKey, USER_FEEDBACK_CATEGORIES } from '../site-ai-desk.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

function d1() {
  const db = new DatabaseSync(':memory:');
  const stmt = (sql, args = []) => ({
    bind:(...next) => stmt(sql, next),
    first:async () => db.prepare(sql).get(...args) ?? null,
    all:async () => ({ results:db.prepare(sql).all(...args) }),
    run:async () => { const r = db.prepare(sql).run(...args); return { meta:{ changes:Number(r.changes) } }; },
  });
  return { raw:db, prepare:sql => stmt(sql), batch:async list => { for (const s of list) await s.run(); return []; } };
}

function harness({ admin = true } = {}) {
  const pushes = [];
  const deps = {
    resolveIdentity:async request => (request.headers.get('authorization') ? { email:'admin@ekodi.kr' } : null),
    readChrome:async (_env, key) => (key === 'ekodi-church' ? { header:{}, footer:{} } : null),
    canManage:async (_env, who, key) => admin && key === 'ekodi-church' && who.email === 'admin@ekodi.kr',
    notifyOwner:async (_env, message) => { pushes.push(message); return { ok:true }; },
  };
  const env = { DB:d1(), ALLOWED_ORIGINS:'https://ekodi.kr' };
  const send = (path, { method = 'POST', body, auth = false, origin = 'https://ekodi.kr' } = {}) => {
    const headers = { 'content-type':'application/json' };
    if (auth) headers.authorization = 'Bearer t';
    if (origin) headers.origin = origin;
    return handleSiteAiDesk(new Request(`https://ekodi.kr${path}`, { method, headers, body:body ? JSON.stringify(body) : undefined }), env, deps);
  };
  return { env, send, pushes };
}

test('anonymous visitor feedback is accepted, masked, logged and pushed once per hour', async () => {
  const { env, send, pushes } = harness();
  const first = await send('/api/site-ai/feedback', { body:{ category:'display', message:'글씨가 작아요 010-1234-5678 a@b.kr', path:'/ekodichurch/news?x=1' } });
  assert.equal(first.status, 201);
  const row = env.DB.raw.prepare('SELECT * FROM site_user_feedback').get();
  assert.equal(row.site_key, 'ekodi-church');
  assert.equal(row.path, '/ekodichurch/news');
  assert.doesNotMatch(row.message, /010-1234-5678|a@b\.kr/);
  const log = env.DB.raw.prepare("SELECT * FROM site_ai_activity_log WHERE event='user_feedback'").all();
  assert.equal(log.length, 1);
  assert.equal(pushes.length, 1);
  const second = await send('/api/site-ai/feedback', { body:{ category:'broken', message:'신청 버튼이 눌리지 않아요', path:'/ekodichurch/' } });
  assert.equal(second.status, 201);
  assert.equal(pushes.length, 1, 'second report within the hour must not push again');
  const dup = await send('/api/site-ai/feedback', { body:{ category:'broken', message:'신청 버튼이 눌리지 않아요', path:'/ekodichurch/' } });
  assert.equal(dup.status, 200);
  assert.equal((await dup.json()).duplicate, true);
});

test('feedback rejects bad input and cross-origin or origin-less posts', async () => {
  const { send } = harness();
  assert.equal((await send('/api/site-ai/feedback', { body:{ category:'hack', message:'abcdef' } })).status, 400);
  assert.equal((await send('/api/site-ai/feedback', { body:{ category:'other', message:'ab' } })).status, 400);
  assert.equal((await send('/api/site-ai/feedback', { body:{ category:'other', message:'abcdef' }, origin:'https://evil.example' })).status, 403);
  assert.equal((await send('/api/site-ai/feedback', { body:{ category:'other', message:'abcdef' }, origin:'' })).status, 403);
});

test('only the site admin can read the feedback list', async () => {
  const { send } = harness();
  await send('/api/site-ai/feedback', { body:{ category:'find', message:'예배 시간을 찾기 어려워요', path:'/ekodichurch/' } });
  assert.equal((await send('/api/site-ai/feedback?site=ekodi-church', { method:'GET' })).status, 401);
  const ok = await send('/api/site-ai/feedback?site=ekodi-church', { method:'GET', auth:true });
  assert.equal(ok.status, 200);
  const data = await ok.json();
  assert.equal(data.items.length, 1);
  assert.equal(data.items[0].category_label, USER_FEEDBACK_CATEGORIES.find);
});

test('masking and site key helpers', () => {
  assert.equal(maskFeedbackText('카드 1234-5678-9012-3456'), '카드 [가림]');
  assert.equal(feedbackSiteKey('/'), 'ekodi');
  assert.equal(feedbackSiteKey('/%%%/'), 'ekodi');
});

test('shared footer loads the assist tab once; assist stays off private surfaces and uses no inline style', async () => {
  const [footer, assist, css] = await Promise.all([read('shell/user-ui-footer.js'), read('shell/user-assist.js'), read('shell/user-assist.css')]);
  assert.match(footer, /https:\/\/ekodi\.kr\/shell\/user-assist\.js\?v=3/);
  assert.match(footer, /loadUserAssist\(\);\}/);
  for (const segment of ['admin', 'auth', 'my', 'pay', 'sign']) assert.match(assist, new RegExp(`'${segment}'`));
  assert.match(assist, /data-ekodi-user-assist/);
  assert.doesNotMatch(assist, /\.style\.|cssText|innerHTML/);
  assert.match(assist, /api\/site-ai\/feedback/);
  assert.match(css, /html\[data-ekodi-easy\]/);
  assert.match(css, /max\(1em,19px\)/);
});

test('/my shows 내 기록 한눈에 with real destinations', async () => {
  const html = await read('my/index.html');
  assert.match(html, /data-ekodi-my-records="v1"/);
  for (const href of ['/my/points/', '/notifications/', '/print/designs/', '/print/status/', '/my/approvals/']) assert.ok(html.includes(`href="${href}"`), href);
});

test('help tab can be dragged up/down (pointer + Alt+arrows), remembered per device, without inline style', async () => {
  const [assist, css] = await Promise.all([read('shell/user-assist.js'), read('shell/user-assist.css')]);
  assert.match(assist, /pointerdown/); assert.match(assist, /pointermove/); assert.match(assist, /ArrowUp/);
  assert.match(assist, /ekodi\.userAssist\.pos/); assert.match(assist, /data-ekodi-assist-pos/);
  assert.doesNotMatch(assist, /\.style\.|cssText|innerHTML/);
  for (const n of [8, 50, 90]) assert.match(css, new RegExp(`data-ekodi-assist-pos="${n}"\\]\\{top:${n}vh\\}`));
  assert.match(css, /touch-action:none/);
  assert.match(assist, /\['idea','개선 아이디어'\]/);
});

test('idea feedback falls back to "other" when the server does not know the idea category yet', async () => {
  const assist = await read('shell/user-assist.js');
  assert.match(assist, /FEEDBACK_CATEGORY_REQUIRED'&&select\.value==='idea'/);
  assert.match(assist, /post\('other','\[개선 아이디어\] '\+message\)/);
});
