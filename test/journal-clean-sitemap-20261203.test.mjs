import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { cleanJournalPost, journalCleanupTick, publicReleases } from '../publishing-ai-release.js';
import { AI_NOTICE } from '../publishing-ai-epub.js';
import { dynamicSitemap } from '../books-worker.js';

const LIVE = { // 2026-11-29 공개 저널 글에서 실제로 보인 섞임
  title: '『AI 활용 시작하기』 — 일상 속 지능형 기술 활용법, 궁금증 해소',
  summary: '관련된 궁금증을 해소하는 책입니다.',
  body: '일상 속에서 지능형 기술을 활용하는 방법을介绍하는 책입니다. AI란 인간의 지능을模倣한 기계적 지능을 말합니다. 인간의思維와 학습 능력을 구현합니다.  이 책을 통해 배울 수 있습니다.  AI 협업 초안 · 저자 감수 도서',
};

test('journal posts lose Hanja/Kana leaks and the old AI notice; new notice once; idempotent', () => {
  const c = cleanJournalPost(LIVE);
  assert.doesNotMatch(c.title + c.summary + c.body, /[぀-ヿ㐀-鿿]/);
  assert.match(c.body, /방법을 소개하는/); assert.match(c.body, /지능을 모방한/); assert.match(c.body, /인간의 사고와/);
  assert.doesNotMatch(c.body, /AI 협업 초안/);
  assert.equal(c.body.split(AI_NOTICE).length - 1, 1);
  assert.deepEqual(cleanJournalPost(c), c);
});

function memory() {
  const sql = new DatabaseSync(':memory:');
  const wrap = (q, args = []) => ({ bind: (...a) => wrap(q, a), run: async () => sql.prepare(q).run(...args), first: async () => sql.prepare(q).get(...args) ?? null, all: async () => ({ results: sql.prepare(q).all(...args) }) });
  return { sql, api: { prepare: q => wrap(q), batch: async list => { for (const s of list) await s.run(); } } };
}

test('already-published journal posts are fixed in place once; public feed is clean even before', async () => {
  const db = memory();
  await journalCleanupTick(db.api); // 표 만들기
  db.sql.prepare("INSERT INTO publishing_book_journal (id,book_id,catalog_id,slug,title,summary,body,theme,published_at) VALUES ('j1','b','BOOK-EKODI-AI-X','book-x-1',?,?,?,'question','2026-11-29T00:40:48.700Z')").run(LIVE.title, LIVE.summary, LIVE.body);
  const feed = await publicReleases(db.api);
  assert.doesNotMatch(feed.journal[0].body, /介绍|模倣|思維|AI 협업 초안/, 'read-time clean');
  assert.deepEqual(await journalCleanupTick(db.api), ['j1']);
  assert.doesNotMatch(db.sql.prepare('SELECT body FROM publishing_book_journal').get().body, /介绍|AI 협업 초안/);
  assert.deepEqual(await journalCleanupTick(db.api), [], 'once');
});

test('bookstore sitemap automatically lists every book on sale (AI releases included), no duplicates', async () => {
  const base = readFileSync(new URL('../books/sitemap.xml', import.meta.url), 'utf8');
  const catalog = { books: [
    { id: 'BOOK-EKODI-000003', directSale: { enabled: true } },
    { id: 'BOOK-EKODI-AI-A2950CFC', directSale: { enabled: true }, editionApproval: { approvedAt: '2026-11-07' } },
    { id: 'BOOK-EKODI-AI-NOTSALE', directSale: { enabled: false } },
    { id: 'bad id<script>', directSale: { enabled: true } },
  ] };
  const out = await dynamicSitemap(base, catalog, '2026-12-03');
  assert.match(out, /<loc>https:\/\/ekodi\.kr\/books\/book\/\?id=BOOK-EKODI-AI-A2950CFC<\/loc><lastmod>2026-11-07<\/lastmod>/);
  assert.equal(out.split('?id=BOOK-EKODI-000003<').length - 1, 1);
  assert.doesNotMatch(out, /NOTSALE|script/);
  assert.ok(out.trim().endsWith('</urlset>'));
  assert.equal(await dynamicSitemap(base, { books: [] }), base);
});

test('book page recommends other books on sale', () => {
  const js = readFileSync(new URL('../books/book/book.js', import.meta.url), 'utf8');
  assert.match(js, /함께 보면 좋은 책/); assert.match(js, /directSale\?\.enabled/);
});
