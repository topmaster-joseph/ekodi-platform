import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { essayTick, writeEssayDraft, essayContinuePrompt, ESSAY_CONTINUE_LIMIT, ESSAY_POLICY, nextTopic } from '../publishing-journal-essays.js';

function createD1(sqlite) {
  const prepare = (query) => {
    let params = [];
    const statement = {
      bind(...values) { params = values; return statement; },
      async run() { sqlite.prepare(query).run(...params); return { success: true }; },
      async all() { return { results: sqlite.prepare(query).all(...params) }; },
      async first() { return sqlite.prepare(query).get(...params) ?? null; },
    };
    return statement;
  };
  return { prepare, async batch(list) { return Promise.all(list.map((s) => s.run())); } };
}
// 11/15~11/22 운영 기록: Workers AI가 한 번에 350~520자만 써서 매일 draft_unusable 로 버려졌다.
const shortOpening = `쉼을 배우는 한 주\n바쁜 날들 사이에서 안식을 회복하는 길을 나눕니다.\n\n## 멈춤의 자리\n${'하루를 멈추고 숨을 고르는 시간이 우리에게 필요합니다. '.repeat(10)}`;
const section = (n) => `제목: 다시 쓴 제목\n## 이어지는 생각 ${n}\n${'작은 멈춤이 쌓이면 삶의 결이 달라집니다. '.repeat(14)}`;

test('short free-AI drafts are continued in sections until the essay reaches the minimum length', async () => {
  const prompts = [];
  let n = 0;
  const writer = async (_s, prompt) => { prompts.push(prompt); n += 1; return n === 1 ? shortOpening : section(n); };
  const text = await writeEssayDraft(writer, nextTopic(0));
  assert.ok(n >= 2 && n <= 1 + ESSAY_CONTINUE_LIMIT, `calls=${n}`);
  assert.match(prompts[1], /이어지는 본문만/);
  assert.doesNotMatch(text, /제목: 다시 쓴 제목/);
  const db = createD1(new DatabaseSync(':memory:'));
  let m = 0;
  const r = await essayTick(db, async () => { m += 1; return m === 1 ? shortOpening : section(m); }, { now: Date.parse('2026-11-23T00:40:00Z') });
  assert.equal(r.skipped, '');
  assert.match(r.submitted, /^ekodian-20261123-/);
  const row = await db.prepare('SELECT title, body FROM publishing_journal_essays').first();
  assert.equal(row.title, '쉼을 배우는 한 주');
  assert.ok(row.body.replace(/\s/g, '').length >= ESSAY_POLICY.minChars);
});

test('continuation stops when the AI returns nothing, and the last section asks for a closing practice', async () => {
  let calls = 0;
  const text = await writeEssayDraft(async () => { calls += 1; return calls === 1 ? shortOpening : null; }, nextTopic(0));
  assert.equal(calls, 2);
  assert.equal(text, shortOpening.trim());
  assert.match(essayContinuePrompt(nextTopic(0), 'x', true), /작은 실천 하나로/);
  assert.doesNotMatch(essayContinuePrompt(nextTopic(0), 'x', false), /마지막 부분/);
});

test('an essay submitted mid-run (09:46) is published by the next morning run that starts at 09:40', async () => {
  const db = createD1(new DatabaseSync(':memory:'));
  const long = `쉼을 배우는 한 주\n요약입니다.\n\n${'## 소제목\n' + '하루를 멈추고 숨을 고르는 시간이 우리에게 필요합니다. '.repeat(60)}`;
  const submittedAt = Date.parse('2026-11-23T00:46:32Z');
  const { submitted } = await essayTick(db, async () => long, { now: submittedAt });
  const early = await essayTick(db, async () => null, { now: Date.parse('2026-11-23T23:00:00Z') });
  assert.deepEqual(early.published, [], 'not before the review window');
  const next = await essayTick(db, async () => null, { now: Date.parse('2026-11-24T00:40:50Z') });
  assert.deepEqual(next.published, [submitted]);
});

test('label-only lines (**제목**, **한 문장 요약**, ---) never become the title; stored rows are repaired (11/30 「제목」)', async () => {
  const { parseEssay, repairLabelTitles } = await import('../publishing-journal-essays.js');
  const para = 'AI가 제공하는 분석과 자동화는 일의 속도를 높이지만 해석과 책임은 사람의 몫입니다. '.repeat(30);
  const raw = `**제목**\nAI와 함께 살아가는 일상: 사람의 판단과 책임을 지키는 방법\n**한 문장 요약**\nAI는 효율을 높이지만 판단과 책임은 사람이 진다.\n---\n## 1. AI는 도구, 사람은 주인\n${para}`;
  const parsed = parseEssay(raw, nextTopic(1));
  assert.equal(parsed.title, 'AI와 함께 살아가는 일상: 사람의 판단과 책임을 지키는 방법');
  assert.equal(parsed.summary, 'AI는 효율을 높이지만 판단과 책임은 사람이 진다.');
  assert.doesNotMatch(parsed.body, /한 문장 요약|^---/m);

  const db = createD1(new DatabaseSync(':memory:'));
  await essayTick(db, async () => null, { now: Date.parse('2026-11-01T00:00:00Z') });
  await db.prepare(`INSERT INTO publishing_journal_essays (id,slug,topic_key,category,title,summary,body,status,created_at,publish_at,published_at)
    VALUES ('x','ekodian-20261130-ai-work','ai-work','ai','제목','AI와 함께 살아가는 일상: 사람의 판단과 책임을 지키는 방법',?, 'published','2026-11-30T00:40:00Z','2026-12-01T00:40:00Z','2026-12-01T00:40:42Z')`)
    .bind(`**한 문장 요약**\nAI는 효율을 높이지만 판단과 책임은 사람이 진다.\n---\n## 1. AI는 도구, 사람은 주인\n${para}`).run();
  assert.deepEqual(await repairLabelTitles(db), ['ekodian-20261130-ai-work']);
  const row = await db.prepare("SELECT title, summary, body, status FROM publishing_journal_essays WHERE id='x'").first();
  assert.equal(row.title, 'AI와 함께 살아가는 일상: 사람의 판단과 책임을 지키는 방법');
  assert.equal(row.summary, 'AI는 효율을 높이지만 판단과 책임은 사람이 진다.');
  assert.equal(row.status, 'published');
  assert.match(row.body, /^## 1\./);
  assert.deepEqual(await repairLabelTitles(db), [], 'idempotent');
});

test('hanja fixes restore the space after a particle (11/29 "방법을소개하는")', async () => {
  const { toJournalPost } = await import('../journal-books.js');
  const post = toJournalPost({ slug: 's', title: 't', summary: '기술을 활용하는 방법을介绍하는 책', body: '자기介绍와 方法을 다룹니다. 둘째 문장. 셋째 문장.', published_at: '2026-11-29T00:00:00Z' }, {});
  assert.equal(post.excerpt, '기술을 활용하는 방법을 소개하는 책');
  assert.match(JSON.stringify(post), /자기소개와 방법을/);
});
