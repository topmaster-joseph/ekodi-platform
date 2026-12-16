// JOURNAL-ESSAY-MARKUP-20261206: '**제목**'·'**한 문장 요약**'·'---' 같은 AI 머리말이 화면에 그대로 나오지 않는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { toEssayPost, normalizeEssay } from '../journal-books.js';
import { parseEssay } from '../publishing-journal-essays.js';

const stored = {
  slug: 'ekodian-20261130-ai-work', category: 'ai', published_at: '2026-12-01T00:00:00Z',
  title: '제목', summary: 'AI와 함께 살아가는 일상: 사람의 판단과 책임을 지키는 방법',
  body: '**한 문장 요약**\nAI는 우리 일의 효율을 높여 주지만, 최종 판단과 책임은 여전히 인간이 가져야 한다는 점을 기억하며, 작은 실천으로 시작해 보자.\n\n---\n\n## **1. 일의 속도와 판단**\nAI는 빠르다. 그러나 **결정**은 사람이 한다.\n\n***\n\n마지막 문단입니다.',
};

test('이미 저장된 11/30 에세이: 제목·요약·본문이 바로잡힌다', () => {
  const post = toEssayPost(stored);
  assert.equal(post.title, 'AI와 함께 살아가는 일상: 사람의 판단과 책임을 지키는 방법');
  assert.match(post.excerpt, /^AI는 우리 일의 효율을/);
  const text = JSON.stringify(post.body);
  assert.doesNotMatch(text, /\*\*|---|\*\*\*|한 문장 요약/);
  assert.equal(post.body[0].type, 'heading');
  assert.equal(post.body[0].text, '1. 일의 속도와 판단');
  assert.equal(post.body.find((b) => b.type === 'lead').text, 'AI는 빠르다. 그러나 결정은 사람이 한다.');
  assert.equal(post.slug, stored.slug, '주소는 그대로');
});

test('정상 에세이는 바뀌지 않는다', () => {
  const ok = { ...stored, title: '정상 제목', summary: '정상 요약', body: '첫 문단입니다.\n\n둘째 문단입니다.' };
  const n = normalizeEssay(ok);
  assert.equal(n.title, '정상 제목'); assert.equal(n.summary, '정상 요약'); assert.equal(n.body, ok.body);
  assert.equal(toEssayPost(ok).body[0].type, 'lead');
});

test('새 원고 파싱: 머리말만 있는 줄과 구분선을 건너뛴다', () => {
  const draft = `**제목**\nAI와 함께 살아가는 일상\n\n**한 문장 요약**\nAI는 돕고 사람은 책임진다.\n\n---\n\n${'본문 문장입니다. '.repeat(120)}`;
  const e = parseEssay(draft, ['ai-work', 'ai']);
  assert.ok(e);
  assert.equal(e.title, 'AI와 함께 살아가는 일상');
  assert.equal(e.summary, 'AI는 돕고 사람은 책임진다.');
});
