// Builds bible/data/plans/whole-bible.json: whole-Bible-once plans (3, 6 and 12 months).
// Every chapter of the 66 books is read exactly once. Old and New Testament run side by side,
// and chapters are grouped so the daily amount of KRV1961 text is as even as possible.
import { readFileSync, writeFileSync } from 'node:fs';
import { BOOKS } from '../bible/books.js';

const root = new URL('../', import.meta.url);
const PACES = [
  { id: 'whole-3m', nameKo: '3개월 1독', days: 90 },
  { id: 'whole-6m', nameKo: '6개월 1독', days: 180 },
  { id: 'whole-12m', nameKo: '1년 1독', days: 365 },
];

function chapterWeights(books) {
  return books.flatMap(book => JSON.parse(readFileSync(new URL(`bible/data/krv/${book.id}.json`, root), 'utf8'))
    .chapters.map(chapter => chapter.verses.reduce((sum, v) => sum + v.text.length, 0)));
}

// Contiguous split of the chapters into `days` non-empty groups with the least squared deviation.
// Returns the running chapter count at the end of each day.
export function splitEvenly(weights, days) {
  const n = weights.length;
  if (n < days) return Array.from({ length: days }, (_, i) => Math.round(((i + 1) * n) / days));
  const sum = [0];
  for (const w of weights) sum.push(sum.at(-1) + w);
  const target = sum[n] / days;
  let cost = new Float64Array(n + 1).fill(Infinity);
  cost[0] = 0;
  const from = [];
  for (let d = 1; d <= days; d += 1) {
    const next = new Float64Array(n + 1).fill(Infinity);
    const back = new Int32Array(n + 1);
    for (let end = d; end <= n - (days - d); end += 1) {
      for (let start = end - 1; start >= d - 1; start -= 1) {
        const gap = sum[end] - sum[start] - target;
        const total = cost[start] + gap * gap;
        if (total < next[end]) { next[end] = total; back[end] = start; }
        if (gap > target * 3) break;
      }
    }
    from.push(back);
    cost = next;
  }
  const ends = [];
  for (let d = days - 1, end = n; d >= 0; d -= 1) { ends.unshift(end); end = from[d][end]; }
  return ends;
}

export function renderPacePlan() {
  const ntStart = BOOKS.findIndex(book => book.id === 'MAT');
  const groups = { ot: BOOKS.slice(0, ntStart), nt: BOOKS.slice(ntStart) };
  const weights = { ot: chapterWeights(groups.ot), nt: chapterWeights(groups.nt) };
  const chapters = book => JSON.parse(readFileSync(new URL(`bible/data/krv/${book.id}.json`, root), 'utf8')).chapters.length;
  return `${JSON.stringify({
    schema: 'ekodi.pace-plan.v1',
    id: 'whole-bible',
    nameKo: '성경 전체 1독 읽기표',
    columns: [{ id: 'ot', ko: '구약' }, { id: 'nt', ko: '신약' }],
    books: { ot: groups.ot.map(b => [b.id, b.ko, chapters(b)]), nt: groups.nt.map(b => [b.id, b.ko, chapters(b)]) },
    paces: PACES.map(pace => ({ ...pace, ends: { ot: splitEvenly(weights.ot, pace.days), nt: splitEvenly(weights.nt, pace.days) } })),
    provenance: { source: 'EKODI 자체 편성', basis: '성경전서 개역한글판(1961) 장별 글자 수' },
  })}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  writeFileSync(new URL('bible/data/plans/whole-bible.json', root), renderPacePlan());
  console.log('bible/data/plans/whole-bible.json written');
}
