import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DISCOVERY_SERVICE_SITEMAPS, renderRobotsTxt } from '../discovery-layer.js';

// SEARCH-EXPOSURE-FIX-20261128: 서점 사이트맵은 루트 robots.txt 에 선언되고, 공개 도서 상세를 빠짐없이 담는다.
test('bookstore sitemap is declared at the host root and covers every catalog book', async () => {
  assert.ok(DISCOVERY_SERVICE_SITEMAPS.includes('/books/sitemap.xml'));
  assert.match(renderRobotsTxt(), /Sitemap: https:\/\/ekodi\.kr\/books\/sitemap\.xml/);
  const xml = await readFile(new URL('../books/sitemap.xml', import.meta.url), 'utf8');
  const { books } = JSON.parse(await readFile(new URL('../books/books.json', import.meta.url), 'utf8'));
  for (const book of books) {
    const detail = String(book.detailUrl || `/book/?id=${book.id}`);
    assert.ok(xml.includes(`<loc>https://ekodi.kr/books${detail}</loc>`), `${book.id} missing from books sitemap`);
  }
  assert.doesNotMatch(xml, /&(?!amp;|lt;|gt;|quot;|apos;)/, 'sitemap must be XML-escaped');
});
