import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { renderPublicHistory, renderAdminHistory } from '../church-history-worker.js';

const sample = {
  id: 'sample',
  start_date: '2018-03-14',
  end_date: '',
  date_label: '2018년 3월 14일',
  era: '선교 공동체의 형성',
  organization: '한국외국인선교회 무안지부 · 에코디선교회',
  relation_type: 'organizational-predecessor',
  kind: 'organization',
  title: '한국외국인선교회 무안지부와 에코디선교회',
  summary: '문서로 확인된 선교조직의 이정표입니다.',
  body_text: '서로 다른 날짜의 의미를 합치지 않고 보존합니다.',
  place: '무안군 청계면',
  people_text: '내부 인물',
  source_title: '비공개 근거자료 제목',
  source_type: 'document',
  source_ref: 'secret-internal-reference',
  verification_status: 'documented',
  verification_note: '내부 검증 메모',
  visibility: 'public',
  featured: 1,
  sort_order: 50,
};

test('public history renders verified timeline without private source metadata', () => {
  const html = renderPublicHistory([sample]);
  assert.match(html, /지나온 길/);
  assert.match(html, /<time class="history-day">03\.14<\/time>/);
  assert.match(html, /id="history-2018"/);
  assert.doesNotMatch(html, /문서 확인|역사 아카이브|사역의 흐름/);
  assert.match(html, /한국외국인선교회 무안지부/);
  assert.doesNotMatch(html, /secret-internal-reference/);
  assert.doesNotMatch(html, /내부 검증 메모/);
  assert.doesNotMatch(html, /비공개 근거자료 제목/);
});

test('admin history defaults new records to private and distinguishes evidence states', () => {
  const html = renderAdminHistory();
  assert.match(html, /역사 아카이브/);
  assert.match(html, /value="private" selected/);
  assert.match(html, /value="documented"/);
  assert.match(html, /value="contextual"/);
  assert.match(html, /value="oral-history"/);
  assert.match(html, /value="needs-review" selected/);
  assert.match(html, /내부 자료참조/);
});

test('migration preserves distinct 2018 milestones and contextual early history', async () => {
  const sql = await readFile(new URL('../migrations/0093_church_history_archive.sql', import.meta.url), 'utf8');
  assert.match(sql, /2018-03-14/);
  assert.match(sql, /2018-08-13/);
  assert.match(sql, /needs-review/);
  assert.match(sql, /contextual/);
  assert.match(sql, /이 시점을 선교 시작일로 단정하지 않음/);
  assert.match(sql, /visibility TEXT NOT NULL DEFAULT 'private'/);
});

test('worker routes stay on canonical ekodi.kr path hierarchy', async () => {
  const config = await readFile(new URL('../wrangler.church-history.toml', import.meta.url), 'utf8');
  assert.match(config, /ekodi\.kr\/ekodichurch\/history\*/);
  assert.match(config, /ekodi\.kr\/ekodichurch\/admin\/history\*/);
  assert.match(config, /ekodi\.kr\/api\/church\/admin\/history\*/);
  assert.doesNotMatch(config, /history\.ekodi\.kr/);
});

test('public history lists months and days in descending order within a year', () => {
  const html = renderPublicHistory([
    { start_date: '2018-03-14', date_label: '2018년 3월 14일', title: '삼월' },
    { start_date: '2018-08-13', date_label: '2018년 8월 13일', title: '팔월' },
    { start_date: '2018-10-09', date_label: '2018년 10월 9일', title: '시월' },
  ]);
  assert.ok(html.indexOf('시월') < html.indexOf('팔월') && html.indexOf('팔월') < html.indexOf('삼월'));
});

test('weekly recurring schedules sit at the top of their year as "M월 ~ 현재"', () => {
  const html = renderPublicHistory([
    { start_date: '2024-10-05', date_label: '2024년 10월 5일', title: '가을행사' },
    { start_date: '2024-01-06', date_label: '2024년 1월부터 현재', kind: 'weekly', title: '토요모임' },
  ]);
  assert.match(html, /<li class="history-recurring"><time class="history-day">1월 ~ 현재<\/time><span>토요모임<\/span><\/li>/);
  assert.ok(html.indexOf('토요모임') < html.indexOf('가을행사'));
});

test('배포 번들러의 __name 도우미가 관리 화면 스크립트보다 먼저 정의된다', () => {
  assert.match(renderAdminHistory(), /<script>[^<]*?var __name=function\(f\)\{return f\};\(function adminClient/);
});
