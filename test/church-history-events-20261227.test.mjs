// CHURCH-HISTORY-EVENTS-001 (2026-12-27 소유자 지시): 등록된 교회 행사는 항상 교회 연혁에 넣는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { renderPublicHistory } from '../church-history-worker.js';
import { churchEventsFrom, mergeChurchHistory } from '../church-history-events.js';

const post = (id, title, date, extra = {}) => ({ id, board_id: 'site:ekodichurch:main', category_id: 'schedule', title, body: JSON.stringify({ date, time: '12:30', venue: '예배실', description: '내부 메모' }), ...extra });
const sources = {
  posts: [post(21, '2026년 에코디교회 제3회 공동의회', '2026-12-27'), post(30, '신년예배', '2027-01-01'), post(5, '선교 일정', '2026-12-01', { board_id: 'site:ekodimission:main', category_id: 'mission-schedule' })],
  christmas: { ok: true, activities: [
    { activity_key: '261225-christmas-worship', title: '성탄기념예배', venue: '에코디교회', starts_at: '2026-12-25T02:00:00+00:00' },
    { activity_key: '261225-christmas-open-table', title: '성탄 식탁나눔', venue: '에코디교회', starts_at: '2026-12-25T06:00:00+00:00' }] },
  photos: { photos: [1, 2].map(() => ({ org: 'church', date: '2026-12-05', title: 'KPMC 성탄찬양팀 방문' })).concat({ org: 'mission', date: '2026-12-12', title: '카드 준비모임' }) },
};
const titles = (events) => events.map((e) => e.start_date + ' ' + e.title).sort();

test('교회 행사만, 날짜가 된 것만, 한 번씩 들어간다', () => {
  assert.deepEqual(titles(churchEventsFrom(sources, '2026-12-27')), [
    '2026-11-15 공동의회', '2026-12-05 KPMC 성탄찬양팀 방문', '2026-12-25 성탄축하예배 (언약교회 연합)', '2026-12-27 제3회 공동의회']);
  assert.ok(titles(churchEventsFrom(sources, '2027-01-01')).includes('2027-01-01 신년예배'));
});

test('기록관리에 쓴 같은 날 같은 행사가 우선하고, 「현재」 기록은 맨 위에 남는다', () => {
  const entries = [{ start_date: '2026-12-27', date_label: '2026년 12월 27일', title: '제3회 공동의회(결산·예산 심의)' }, { start_date: '2026-09-01', date_label: '현재', title: '선교적 공동체' }];
  const merged = mergeChurchHistory(entries, churchEventsFrom(sources, '2026-12-27'));
  assert.equal(merged.filter((e) => e.start_date === '2026-12-27').length, 1);
  const html = renderPublicHistory(merged);
  const order = ['>현재<', '>12.27<', '>12.25<', '>12.05<', '>11.15<'].map((value) => html.indexOf(value));
  assert.ok(order.every((value) => value > 0));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
});

test('제목은 안전하게 표시되고 게시글의 다른 내용은 나오지 않는다', () => {
  const html = renderPublicHistory(churchEventsFrom({ posts: [post(9, '<img src=x>', '2026-12-01')], keyEvents: [] }, '2026-12-27'));
  assert.match(html, /&lt;img src=x&gt;/);
  assert.doesNotMatch(html, /내부 메모/);
});

test('행사 원본을 하나도 읽지 못해도 적어 둔 연혁은 보인다', async () => {
  const realFetch = globalThis.fetch, realError = console.error;
  globalThis.fetch = async () => { throw new Error('down'); }; console.error = () => {};
  try {
    const env = { DB: { prepare: (sql) => ({ all: async () => { if (/ekodi_board/.test(sql)) throw new Error('no table'); return { results: [{ start_date: '2018-10-09', date_label: '2018년 10월 9일', title: '글로벌비전센터 설립예배' }] }; }, bind() { return this; }, first: async () => null, run: async () => ({}) }) } };
    const response = await worker.fetch(new Request('https://ekodi.kr/ekodichurch/history'), env, { waitUntil() {} });
    assert.equal(response.status, 200);
    assert.match(await response.text(), /글로벌비전센터 설립예배/);
  } finally { globalThis.fetch = realFetch; console.error = realError; }
});
