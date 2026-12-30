import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { BIBLE_TALK_LIMITS, cleanTalkReply, freeBibleReply, hasProtectedInfo } from '../bible-free-ai.js';

if (typeof globalThis.HTMLRewriter === 'undefined') globalThis.HTMLRewriter = class { on() { return this; } transform(response) { return response; } };
const { default: worker } = await import('../bible-worker.js');
const file = path => fs.readFileSync(new URL(`../bible/${path}`, import.meta.url), 'utf8');
const REPLY = '염려가 키를 자라게 하지 못한다는 말씀은, 애쓰는 마음을 나무라기보다 내려놓아도 된다고 일러 줍니다. 요즘 무엇을 가장 오래 붙들고 계신가요?';

function database() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(fs.readFileSync(new URL('../migrations/0094_ai_provider_daily_budget.sql', import.meta.url), 'utf8'));
  const prepare = sql => ({ bind: (...v) => ({ run: async () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...v).changes) } }), first: async () => sqlite.prepare(sql).get(...v) || null }) });
  const used = id => sqlite.prepare('SELECT call_count n FROM ai_provider_daily_budget WHERE provider_id LIKE ?').get(id)?.n ?? 0;
  return { DB: { prepare }, used, rows: () => sqlite.prepare('SELECT * FROM ai_provider_daily_budget').all() };
}
const ai = (response = REPLY) => { const calls = []; return { calls, run: async (model, input) => { calls.push({ model, input }); if (response instanceof Error) throw response; return { response, usage: { prompt_tokens: 1500, completion_tokens: 200 } }; } }; };

test('answers from the free allocation and settles to the real usage', async () => {
  const db = database(); const AI = ai();
  const result = await freeBibleReply({ DB: db.DB, AI }, { userId: 'member-1', prompt: '지침'.repeat(900) });
  assert.equal(result.state, 'ok');
  assert.equal(result.remaining, BIBLE_TALK_LIMITS.perMember - 1);
  assert.equal(db.used('bible-talk:neurons'), 81);
  assert.equal(db.used('cloudflare-workers-ai:neurons'), 81);
  assert.ok(!JSON.stringify(db.rows()).includes('member-1'), 'the ledger holds no member id');
});

test('stops at the member limit and at the shared free budget without calling AI', async () => {
  const db = database(); const AI = ai();
  const env = { DB: db.DB, AI };
  for (let i = 0; i < BIBLE_TALK_LIMITS.perMember; i += 1) assert.equal((await freeBibleReply(env, { userId: 'a', prompt: '짧은 말' })).state, 'ok');
  assert.equal((await freeBibleReply(env, { userId: 'a', prompt: '짧은 말' })).state, 'member_limit');
  assert.equal(AI.calls.length, BIBLE_TALK_LIMITS.perMember);
  const day = new Date().toISOString().slice(0, 10);
  await db.DB.prepare('UPDATE ai_provider_daily_budget SET call_count=? WHERE provider_id=? AND usage_date=?').bind(7990, 'cloudflare-workers-ai:neurons', day).run();
  const before = db.used('bible-talk:neurons');
  assert.equal((await freeBibleReply(env, { userId: 'b', prompt: '짧은 말' })).state, 'service_limit');
  assert.equal(db.used('bible-talk:neurons'), before, 'a refused request gives its reservation back');
  assert.equal(AI.calls.length, BIBLE_TALK_LIMITS.perMember);
});

test('never calls AI without a ledger, and returns the reservation when AI fails', async () => {
  const AI = ai();
  assert.equal((await freeBibleReply({ AI }, { userId: 'a', prompt: '말' })).state, 'unavailable');
  assert.equal(AI.calls.length, 0);
  const db = database();
  assert.equal((await freeBibleReply({ DB: db.DB, AI: ai(new Error('capacity')) }, { userId: 'a', prompt: '말' })).state, 'unavailable');
  assert.ok(db.rows().every(row => row.call_count === 0));
});

test('only clean Korean answers pass', () => {
  assert.equal(cleanTalkReply(`**말씀대화:** ${REPLY}`), REPLY);
  assert.equal(cleanTalkReply('This passage teaches us not to worry about tomorrow.'), '');
  assert.equal(cleanTalkReply(`${REPLY} 信仰`), '');
  assert.equal(hasProtectedInfo('주민번호는 900101-1234567 입니다'), true);
  assert.equal(hasProtectedInfo('요즘 병원에 다니며 마음이 무겁습니다. 010-1234-5678'), false);
});

test('conversation uses free AI first and explains why it falls back', async t => {
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  globalThis.fetch = async url => (String(url).endsWith('/auth/v1/user') ? Response.json({ id: 'u1' }) : Response.json({ mode: 'core-only', text: '기본' }));
  const db = database(); const AI = ai();
  const env = { DB: db.DB, AI, SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'k', DATA_ENABLED: 'true', ASSETS: { fetch: async request => new Response(file(new URL(request.url).pathname.slice(1))) } };
  const ask = async body => (await worker.fetch(new Request('https://ekodi.kr/bible/api/assist', { method: 'POST', headers: { authorization: 'Bearer t', 'content-type': 'application/json' }, body: JSON.stringify({ topic: '돈', passage: { book: 'MAT', chapter: 6, verse: 27 }, ...body }) }), env, { waitUntil() {} })).json();
  const answer = await ask({ message: '쉽게 풀어 주세요' });
  assert.equal(answer.mode, 'ai');
  assert.equal(answer.funding, 'ekodi-free');
  assert.match(AI.calls[0].input.messages[1].content, /너희 중에 누가 염려함으로/);
  assert.match(AI.calls[0].input.messages[1].content, /희년: /);
  assert.ok(AI.calls[0].input.messages[1].content.length <= 5000);
  assert.equal(answer.grounds.length, 2);
  for (const ground of answer.grounds) assert.ok(ground.text && AI.calls[0].input.messages[1].content.includes(ground.text), ground.ref);
  assert.equal(answer.invitation, null);
  assert.match(AI.calls[0].input.messages[1].content, /먼저 권하지 않는다/);
  const off = await ask({ message: '쉽게 풀어 주세요', ai: false });
  assert.deepEqual([off.mode, off.reason], ['free_assist', 'off']);
  assert.match(off.reply, /마태복음 6:27/);
  assert.notEqual(off.reply, (await ask({ message: '이 말씀으로 기도하고 싶어요', ai: false })).reply, 'each starter gets its own guidance');
  assert.equal((await ask({ message: '모임에 참여하고 싶어요', ai: false })).invitation.contact.phone, '010-3501-8542');
  assert.equal((await ask({ message: '내 비밀번호는 1234' })).reason, 'protected');
  assert.equal(AI.calls.length, 1);
});
