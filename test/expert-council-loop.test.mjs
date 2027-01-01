// EKODI-EXPERT-COUNCIL-001
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { failureClass, runExpertCouncil, decideCouncil, readCouncil, handleCouncilHeartbeat, diagnose, judge, parseOpinion, freeProviders, expertScores, COUNCIL_LIMITS } from '../expert-council-loop.js';
import { HOMEPAGE_CHOICES, approvedHomepagePost } from '../expert-council-catalog.js';
import { directContent } from '../mall-promotion-automation.js';
import { HOMEPAGE_PRICING } from '../ekodibiz-homepage-service-page.js';
import { sanitizeProjectionText } from '../secure-projection.js';

const T0 = Date.parse('2027-01-01T14:00:00Z'), DAY = 86400_000, at8 = d => Date.parse('2027-01-02T00:00:00Z') + d * DAY;
function d1() {
  const sql = new DatabaseSync(':memory:');
  const stmt = (q, args = []) => ({ bind: (...a) => stmt(q, a), run: async () => ({ meta: { changes: Number(sql.prepare(q).run(...args).changes) } }),
    first: async () => sql.prepare(q).get(...args) ?? null, all: async () => ({ results: sql.prepare(q).all(...args) }) });
  const db = { sql, prepare: q => stmt(q), batch: async list => { for (const s of list) await s.run(); } };
  sql.exec('CREATE TABLE traffic_human_sessions(day TEXT,site_id TEXT); CREATE TABLE mall_direct_promotion_runs(share_code TEXT,provider TEXT,run_date TEXT,status TEXT,published_at TEXT)');
  return db;
}
const visit = (db, day, count) => { for (let i = 0; i < count; i += 1) db.sql.prepare('INSERT INTO traffic_human_sessions VALUES(?,?)').run(day, 'homepage'); };
const transport = async url => new Response(JSON.stringify(/insights/.test(url) ? { requests: 1, consult: 1, published_total: 3, waiting_publish: 0 } : []));
const env = db => ({ DB: db, MY_SUPABASE_URL: 'https://x.supabase.co', MY_SUPABASE_PUBLISHABLE_KEY: 'pk' });
const isReview = prompt => /veto/.test(prompt);
const fake = (id, pick, review = { veto: false, reason: '표본이 적습니다' }) => ({ id, calls: 0, async invoke({ prompt }) { this.calls += 1; return { text: JSON.stringify(isReview(prompt) ? review : { choice: pick, reason: '가까운 매장이 많습니다' }) }; } });
const notices = [], notify = async (_e, notice) => { notices.push(notice); return { ok: true }; };
const run = (db, now, providers, extra = {}) => runExpertCouncil(env(db), { now, transport, notify, providers, ...extra });

test('low traffic opens the first council at once, then asks the owner and never acts alone', async () => {
  notices.length = 0; const db = d1(); visit(db, '2027-01-01', 16);
  const a = fake('a', 'social:store'), b = fake('b', 'social:church'), c = fake('c', 'social:store');
  const r = await run(db, T0, [a, b, c]);
  assert.deepEqual([r.phase, r.choice, r.calls], ['proposed', 'social:store', 4]);
  assert.equal(await approvedHomepagePost(env(db)), null, 'nothing is published before approval');
  assert.match(notices[0].subject, /승인 요청/);
  assert.equal((await run(db, T0 + 600_000, [a])).skipped, 'already-held');
  const view = await readCouncil(env(db));
  assert.equal(view.votes.length, 4); assert.equal(view.proposal.title, HOMEPAGE_CHOICES[0].title);
  // 승인 대기 중에는 AI 를 더 부르지 않는다.
  const before = a.calls + b.calls + c.calls; await run(db, at8(0), [a, b, c]);
  assert.equal(a.calls + b.calls + c.calls, before);
  assert.equal((await run(db, at8(0) + 60_000, [a])).skipped, 'already-held');
});

test('approval starts measurement and real results feed the next vote weight', async () => {
  const db = d1(); visit(db, '2027-01-01', 20); const p = ['a', 'b', 'c'].map(id => fake(id, 'social:church'));
  await run(db, T0, p); const { meetingId } = await readCouncil(env(db));
  assert.equal((await decideCouncil(env(db), { action: 'approve', meetingId: 'homepage:old' }, 'o', T0)).code, 'COUNCIL_PROPOSAL_CHANGED');
  assert.equal((await decideCouncil(env(db), { action: 'approve', meetingId }, 'owner', T0)).phase, 'running');
  assert.equal((await decideCouncil(env(db), { action: 'approve', meetingId }, 'owner', T0)).ok, false, 'double tap');
  assert.equal((await approvedHomepagePost(env(db))).shareCode, 'homepage-church');
  db.sql.prepare('INSERT INTO mall_direct_promotion_runs VALUES(?,?,?,?,?)').run('homepage-church', 'facebook', '2027-01-03', 'published', '2027-01-03T03:00:00Z');
  visit(db, '2027-01-10', 40);
  const r = await run(db, at8(14), p); assert.equal(r.evaluated, 'improved');
  assert.equal(await approvedHomepagePost(env(db)), null);
  assert.equal((await expertScores(db)).every(s => s.weight === 1.25 && s.improved === 1), true);
});

test('an approved post that never went out is not scored', async () => {
  const db = d1(); const p = ['a', 'b', 'c'].map(id => fake(id, 'social:group'));
  await run(db, T0, p); await decideCouncil(env(db), { action: 'approve', meetingId: (await readCouncil(env(db))).meetingId }, 'o', T0);
  assert.equal((await run(db, at8(14), p)).evaluated, 'not_executed');
  assert.equal((await expertScores(db))[0].weight, 1);
});

test('veto, missing review, no quorum and AI outage all stop safely', async () => {
  let db = d1(); assert.equal((await run(db, T0, ['a', 'b', 'c'].map(id => fake(id, 'social:store', { veto: true, reason: '과장' })))).code, 'vetoed');
  assert.equal((await readCouncil(env(db))).phase, 'idle');
  db = d1(); const mute = { id: 'm', async invoke({ prompt }) { if (isReview(prompt)) throw new Error('down'); return { text: '{"choice":"social:store","reason":"이유"}' }; } };
  assert.equal((await run(db, T0, [mute])).code, 'no_review');
  db = d1(); let calls = 0; const bad = { id: 'x', async invoke() { calls += 1; return { text: '{"choice":"social:hack","reason":"x"}' }; } };
  const r = await run(db, T0, [bad, bad, bad, bad]); assert.equal(r.code, 'no_quorum'); assert.ok(calls <= COUNCIL_LIMITS.maxAiCalls && r.calls === calls);
  db = d1(); assert.equal((await run(db, T0, [])).code, 'no_free_provider');
  db = d1(); assert.equal((await run(db, T0, [], { transport: async () => new Response('', { status: 500 }) })).code, 'OBSERVE_FAILED');
  assert.equal((await readCouncil(env(db))).phase, 'idle');
});

test('declined choices rest, pause holds, and off switch works', async () => {
  const db = d1(), p = ['a', 'b', 'c'].map(id => fake(id, 'social:store'));
  await run(db, T0, p); await decideCouncil(env(db), { action: 'decline', meetingId: (await readCouncil(env(db))).meetingId }, 'o', T0);
  assert.notEqual((await run(db, at8(0), p)).choice, 'social:store');
  await decideCouncil(env(db), { action: 'pause' }, 'o', T0); assert.equal((await run(db, at8(1), p)).skipped, 'paused');
  assert.equal((await runExpertCouncil({ EXPERT_COUNCIL_ENABLED: 'false' })).skipped, 'disabled');
});

test('diagnosis, judging and opinion parsing are strict', () => {
  assert.equal(diagnose({ visits14: 16, visits30: 53, requests30: 1 }), 'exposure');
  assert.equal(diagnose({ visits14: 200, visits30: 400, requests30: 1 }), 'message');
  assert.equal(diagnose({ visits14: 200, visits30: 400, requests30: 20 }), 'healthy');
  assert.equal(judge(16, 20), 'not_improved'); assert.equal(judge(16, 30), 'improved'); assert.equal(judge(100, 112), 'not_improved');
  assert.equal(parseOpinion('{"choice":"social:store","reason":"010-1234-5678로 연락"}', ['social:store']), null);
  assert.deepEqual(parseOpinion('{"veto":"false","reason":"x"}', null), { veto: false, reason: 'x' });
  assert.equal(parseOpinion('{"veto":"maybe","reason":"x"}', null), null); assert.equal(parseOpinion('{"reason":"x"}', null), null);
  assert.equal(parseOpinion('{"choice":"- social:store: 매장 대상","reason":"x"}', ['social:store', 'social:church']).choice, 'social:store');
  assert.equal(parseOpinion('{"choice":"social:store 또는 social:church","reason":"x"}', ['social:store', 'social:church']), null);
});

test('only zero-cost providers can sit in the council', () => {
  const p = (id, costClass) => ({ id, costClass, available: true, invoke() {} });
  const ids = freeProviders({}, () => [p('anthropic', 'paid-opt-in'), p('openai', 'paid-opt-in'), p('groq-free', 'free-preferred'), p('gemini', 'free-preferred'), p('gemini-x', 'free-preferred')]).map(x => x.id);
  assert.deepEqual(ids, ['gemini', 'groq-free']);
});

test('posts state only current price facts, keep the approved words, and survive the AI projection', () => {
  const price = HOMEPAGE_PRICING.plans.S1;
  for (const c of HOMEPAGE_CHOICES.filter(x => x.kind === 'social')) {
    assert.ok(c.caption.includes(`월 ${price.monthly.toLocaleString('ko-KR')}원부터`)); assert.equal(price.setup, 0);
    const out = directContent({ ...c, kind: 'homepage' }, 'instagram', '2027-01-03');
    assert.ok(out.caption.includes(c.caption) && out.caption.includes(c.title)); assert.match(out.linkUrl, /ekodi\.kr\/homepage\?utm_source=instagram/);
    assert.match(out.imageUrl, /\.jpg$/); assert.equal(sanitizeProjectionText(c.caption, { strict: true }), c.caption);
  }
  assert.ok(existsSync(new URL('../shell/assets/og/sites/homepage.jpg', import.meta.url)));
});

test('heartbeat is public but carries no numbers, wording or opinions', async () => {
  const db = d1(); await run(db, T0, ['a', 'b', 'c'].map(id => fake(id, 'social:store')));
  const body = await (await handleCouncilHeartbeat(new Request('https://ekodi.kr/api/expert-council/heartbeat'), env(db))).json();
  assert.deepEqual(body, { ok: true, lastMeetingOn: '2027-01-01', outcome: 'proposed', aiCalls: 4, opinions: 4, aiDown: 0, aiDownWhy: [], aiUnusable: 0 });
  assert.deepEqual(await (await handleCouncilHeartbeat(new Request('https://ekodi.kr/x'), { DB: d1() })).json(), { ok: true, lastMeetingOn: null });
});

test('council is wired to the schedule, the super-admin gate and every deployment lane', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('mission-control-entry-worker.js'), /runExpertCouncil\(env, \{ now: followupTick\.getTime\(\), notify: sendOperatorNotice \}\)/);
  const route = read('ai-command-control.js').split('`${PREFIX}/council`')[1].slice(0, 900);
  assert.match(route, /requirePlatformSuperAdmin/); assert.match(route, /isSameOriginAdminMutation/);
  assert.equal(read('.github/workflows/deploy-control-api.yml').split("- 'expert-council-loop.js'").length - 1, 2);
  assert.match(read('.github/workflows/deploy-marketing-growth.yml'), /expert-council-catalog\.js/);
  assert.match(read('scripts/build.mjs'), /expert-council-admin\.js/);
});

test('a dead provider is asked once and never blocks the review (2027-01-01 first production meeting)', async () => {
  const db = d1(); const dead = id => ({ id, calls: 0, async invoke() { this.calls += 1; throw new Error('down_429'); } });
  const g = dead('gemini'), o = dead('openrouter-free'), q = fake('groq-free', 'social:store'), w = { id: 'cf', async invoke() { return { text: '모르겠습니다' }; } };
  const r = await run(db, T0, [g, q, o, w]);
  assert.equal(r.phase, 'proposed'); assert.ok(g.calls <= 2 && o.calls <= 2, 'parallel first calls only'); assert.ok(r.calls <= COUNCIL_LIMITS.maxAiCalls);
  const view = await readCouncil(env(db)); assert.equal(view.meetings[0].providers.gemini.down, 'down_429');
});

test('an unfinished day retries after 30 minutes, at most three times, and a finished day does not', async () => {
  const S = T0 - 6 * 3_600_000, db = d1(), up = ['a', 'b', 'c'].map(id => fake(id, 'social:store'));
  assert.equal((await run(db, S, [])).code, 'no_free_provider');
  assert.equal((await run(db, S + 600_000, up)).skipped, 'already-held');
  assert.equal((await run(db, S + 1_800_000, [])).code, 'no_free_provider');
  const r = await run(db, S + 3_600_000, up); assert.equal(r.phase, 'proposed');
  assert.equal((await run(db, S + 3_600_000 + 2_000_000, up)).skipped, 'already-held');
  const db2 = d1(); for (let i = 0; i < 3; i += 1) await run(db2, S + i * 1_800_000, []);
  assert.equal((await run(db2, S + 3 * 3_600_000, up)).skipped, 'already-held');
  assert.equal((await run(db2, S + 12 * 3_600_000, up)).skipped, 'not-meeting-hour');
});

test('public failure reasons are fixed words, never raw provider text', () => {
  assert.deepEqual(['AI_TIMEOUT', 'groq_429_rate', 'WORKERS_AI_DAILY_NEURON_BUDGET', 'GEMINI_PROVIDER_400 User location is not supported', 'openrouter_502', 'GROQ key gsk_abc', 'FREE_QUOTA_DB_UNAVAILABLE'].map(failureClass),
    ['timeout', 'quota', 'quota', 'region', 'http_502', 'other', 'quota']);
});

test('the daily meeting opens right after the free AI allowance resets at 00:00 UTC', async () => {
  const db = d1(), up = ['a', 'b', 'c'].map(id => fake(id, 'social:store')); await run(db, T0, []);
  assert.equal((await run(db, Date.parse('2027-01-01T23:50:00Z'), up)).skipped, 'not-meeting-hour');
  assert.equal((await run(db, Date.parse('2027-01-02T00:00:00Z'), up)).phase, 'proposed');
});

test('the admin card says when nothing awaits approval, with the real meeting hour', () => {
  const ui = readFileSync(new URL('../expert-council-admin.js', import.meta.url), 'utf8');
  assert.match(ui, /if\(data\.phase!=='proposed'\)/); assert.match(ui, /지금 승인할 안이 없습니다/);
  assert.ok(ui.includes(`다음 회의 오전 ${COUNCIL_LIMITS.meetingHourKst}시`));
});
