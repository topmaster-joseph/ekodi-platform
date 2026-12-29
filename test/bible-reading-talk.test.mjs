import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { anchorFrom, isRead, loadTalk, markRead, saveTalk, todaySelection, PLAN_STORE_KEY } from '../bible/reading-talk.js';

if (typeof globalThis.HTMLRewriter === 'undefined') globalThis.HTMLRewriter = class { on() { return this; } transform(response) { return response; } };
const { default: worker, buildBiblePrompt, scriptureWindow } = await import('../bible-worker.js');

const file = path => fs.readFileSync(new URL(`../bible/${path}`, import.meta.url), 'utf8');
const plan = JSON.parse(file('data/plans/mccheyne.json'));
const paceData = JSON.parse(file('data/plans/whole-bible.json'));
function memory(initial = {}) {
  const map = new Map(Object.entries(initial));
  return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
}
const now = new Date('2026-12-29T03:00:00Z');

test('home shows the readings of the plan chosen on the reading table', () => {
  const mccheyne = todaySelection({ plan, paceData, storage: memory(), now });
  assert.deepEqual(mccheyne.readings.map(r => r.label), ['역대하 34', '요한계시록 20', '말라기 2', '요한복음 19']);
  assert.equal(mccheyne.readings[0].key, '2026-12-29|family-1');
  const storage = memory({ [PLAN_STORE_KEY]: JSON.stringify({ tz: 'Asia/Seoul', paceId: 'whole-6m', paces: { 'whole-6m': { start: '2026-12-29', done: ['1|ot'] } } }) });
  const pace = todaySelection({ plan, paceData, storage, now });
  assert.equal(pace.title, '성경 6개월 1독 · 1일째');
  assert.deepEqual(pace.readings.map(r => r.key), ['1|ot', '1|nt']);
  assert.ok(pace.done.has('1|ot'));
});

test('marking read from the conversation writes the same record the reading table uses', () => {
  const storage = memory({ [PLAN_STORE_KEY]: JSON.stringify({ font: 1.2, done: ['2026-12-28|family-1'], paces: { 'whole-6m': { start: '2026-12-29', run: 'r', done: [] } } }) });
  assert.equal(markRead(storage, { keys: ['2026-12-29|family-1'] }), true);
  assert.equal(markRead(storage, { keys: ['1|ot'], paceId: 'whole-6m' }), true);
  assert.equal(markRead(storage, { keys: ['1|ot'], paceId: 'whole-3m' }), false);
  const saved = JSON.parse(storage.getItem(PLAN_STORE_KEY));
  assert.deepEqual(saved.done, ['2026-12-28|family-1', '2026-12-29|family-1']);
  assert.deepEqual(saved.paces['whole-6m'], { start: '2026-12-29', run: 'r', done: ['1|ot'] });
  assert.equal(saved.font, 1.2);
  assert.equal(isRead(storage, { keys: ['1|ot'], paceId: 'whole-6m' }), true);
  assert.equal(isRead(storage, { keys: ['1|ot', '1|nt'], paceId: 'whole-6m' }), false);
});

test('the anchor carries the passage and what comes next, and survives a round trip', () => {
  const { readings } = todaySelection({ plan, paceData, storage: memory(), now });
  const storage = memory();
  const anchor = anchorFrom([readings[0]], { next: readings.slice(1) });
  saveTalk(storage, { anchor, history: [] });
  assert.equal(loadTalk(storage).anchor.next[0].label, '요한계시록 20');
  assert.equal(loadTalk(memory({ 'ekodi.bible.talk.v1': '{"anchor":{}}' })), null);
  assert.equal(loadTalk(memory({ 'ekodi.bible.talk.v1': 'broken' })), null);
});

test('the prompt keeps the picked verse and the current message even with a long history', () => {
  const chapter = JSON.parse(file('data/krv/PSA.json')).chapters.find(c => c.chapter === 119);
  const window = scriptureWindow(chapter.verses, 105);
  assert.match(window, /^105 /m);
  assert.ok(window.length <= 1500);
  const history = Array.from({ length: 8 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `${i}번 ${'말'.repeat(900)}` }));
  const prompt = buildBiblePrompt({ topic: '성경읽기', scriptureRef: '시편 119:105', scriptureText: window, history, message: `지금 질문 ${'가'.repeat(1100)} 끝`, reading: true });
  assert.ok(prompt.length <= 3900);
  assert.match(prompt, /현재 사용자 이야기: 지금 질문/);
  assert.ok(prompt.endsWith('끝'));
  const short = buildBiblePrompt({ topic: '성경읽기', scriptureRef: '시편 1', scriptureText: '', history: [{ role: 'user', content: '앞선 말' }], message: '네' });
  assert.match(short, /사용자: 앞선 말/);
});

test('assist answers about the passage being read, using only server-read scripture', async t => {
  const realFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = realFetch; });
  let prompt = '';
  globalThis.fetch = async (url, init) => {
    if (String(url).endsWith('/auth/v1/user')) return Response.json({ id: 'u1' });
    prompt = JSON.parse(init.body).message;
    return Response.json({ mode: 'ai', text: '함께 읽어요.' });
  };
  const env = {
    SUPABASE_URL: 'https://db.test', SUPABASE_PUBLISHABLE_KEY: 'k', DATA_ENABLED: 'true',
    ASSETS: { fetch: async request => new Response(file(new URL(request.url).pathname.slice(1))) },
  };
  const ask = async passage => (await worker.fetch(new Request('https://ekodi.kr/bible/api/assist', {
    method: 'POST', headers: { authorization: 'Bearer t', 'content-type': 'application/json' },
    body: JSON.stringify({ message: '무슨 뜻인가요?', topic: '성경읽기', passage }),
  }), env)).json();
  const picked = await ask({ book: 'JHN', chapter: 19, verse: 30, text: '꾸며낸 본문', reading: true });
  assert.equal(picked.scriptureRef, '요한복음 19:30');
  assert.match(prompt, /다 이루었다/);
  assert.doesNotMatch(prompt, /꾸며낸 본문/);
  const invalid = await ask({ book: '없는책', chapter: 1 });
  assert.equal(invalid.scriptureRef, '요한복음 1:14');
});
