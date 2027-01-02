import test from 'node:test';
import assert from 'node:assert/strict';
import { SHEET_LEDGERS, handleSheetLedgerAdmin, parseSheetLedgerRoute, validateLedgerRow } from '../sheet-ledger-admin.js';
import { ageBand, canManageCare, churchStatistics, defaultStatYear, normalizePhone, officeOf } from '../church-roster-care.js';
import { REPORT_COLUMNS, ledgerTotals } from '../church-statistics-report.js';
import { isLedgerRosterPath, publicAccountingNoticePage } from '../public-accounting-notice-page.js';
import { siteAdminHubMenu } from '../site-member-menu.js';

const church = SHEET_LEDGERS['roster/ekodichurch'];
const OLD_HEADER = ['이름', '구분', '상태', '등록일', '연락처', '생년월일', '주소', '직분·역할', '비고'];
const letters = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

// 여러 탭이 있는 구글시트 흉내
function fakeBook(rows, columnCount = 26) {
  const tabs = [{ sheetId: 0, title: '교인명부', index: 0, gridProperties: { columnCount }, values: rows.map(r => [...r]) }];
  const calls = [];
  const fetcher = async (url, init = {}) => {
    const u = new URL(url), method = init.method || 'GET';
    calls.push(`${method} ${decodeURIComponent(u.pathname)}`);
    const json = (d, status = 200) => new Response(JSON.stringify(d), { status });
    if (u.searchParams.get('fields')) return json({ sheets: tabs.map(({ values, ...properties }) => ({ properties })) });
    if (u.pathname.endsWith(':batchUpdate')) {
      const q = JSON.parse(init.body).requests[0];
      if (q.addSheet) tabs.push({ sheetId: 77, index: tabs.length, values: [], ...q.addSheet.properties });
      if (q.appendDimension) tabs.find(t => t.sheetId === q.appendDimension.sheetId).gridProperties.columnCount += q.appendDimension.length;
      if (q.deleteDimension) tabs.find(t => t.sheetId === q.deleteDimension.range.sheetId).values.splice(q.deleteDimension.range.startIndex, 1);
      return json({});
    }
    const [, title, range] = /'(.+)'!(.+)$/.exec(decodeURIComponent(u.pathname));
    const tab = tabs.find(t => t.title === title);
    if (method === 'PUT') {
      const [, c1, row, c2] = /^([A-Z]+)(\d+):([A-Z]+)\d+$/.exec(range);
      if (letters(c2) >= tab.gridProperties.columnCount) return json({ error: { message: 'exceeds grid limits' } }, 400);
      const line = tab.values[row - 1] ||= [];
      JSON.parse(init.body).values[0].forEach((v, i) => { line[letters(c1) + i] = v; });
      for (let i = 0; i < line.length; i += 1) line[i] ??= '';
      return json({});
    }
    return json({ values: tab.values });
  };
  return { tabs, calls, fetcher, tab: title => tabs.find(t => t.title === title) };
}
const BASE = '/sheet-ledger/roster/ekodichurch';
async function api(book, method, path = '', body, role = 'platform_admin') {
  const [sub] = path.split('?');
  const res = await handleSheetLedgerAdmin(new Request(`https://ekodi.kr/storage/api/control/storage/google${BASE}${path}`, { method, headers: { authorization: 'Bearer a.b.c' }, body: body ? JSON.stringify(body) : undefined }), BASE + sub, {
    fetch: book.fetcher, sheetsAccess: async () => 'token',
    supabaseJson: async p => (p.includes('/auth/') ? { email: 'pastor@example.com' } : [{ tenant: 'ekodi-church', authorization_role: role }]),
  });
  return { status: res.status, ...(await res.json()) };
}
const seed = () => [OLD_HEADER, ['가나다', '교인', '재적', '2026-12-25', '01000000001', '1977-10-19', '', '목사', ''], ['라마바', '교인', '재적', '2026-12-25', '', '', '', '', '']];

test('name and phone are the only required fields; phone accepts hyphens and statistics choices are strict', () => {
  assert.deepEqual(church.required, ['이름', '연락처']);
  assert.equal(validateLedgerRow(church, { 이름: '홍길동', 연락처: '010-0000-0002' }).row.연락처, '01000000002');
  assert.match(validateLedgerRow(church, { 이름: '홍길동' }).error, /연락처/);
  assert.match(validateLedgerRow(church, { 이름: '홍길동', 연락처: '900101-1234567' }).error, /주민등록번호/);
  assert.match(validateLedgerRow(church, { 이름: '홍길동', 연락처: '01000000002', 신급: '세례' }).error, /신급/);
  assert.match(validateLedgerRow(church, { 이름: '홍길동', 연락처: '01000000002', 비고: '계좌 351-1234-567890' }).error, /계좌번호/);
  assert.equal(normalizePhone('+84 912 345 678'), '+84912345678');
  assert.equal(normalizePhone('모름'), null);
});

test('the existing sheet reads without new columns and gains them on the first save, keeping old values', async () => {
  const book = fakeBook(seed(), 9);
  const first = await api(book, 'GET');
  assert.equal(first.status, 200);
  assert.equal(first.rows[0].values.신급, '');
  assert.deepEqual(first.care.records, []);
  assert.ok(!book.calls.some(c => !c.startsWith('GET')), 'reading never writes');
  const values = { ...first.rows[0].values, 성별: '남', 신급: '세례교인(입교인)', 시무구분: '시무' };
  const saved = await api(book, 'PUT', '/rows/2', { values, expect: first.rows[0].values });
  assert.equal(saved.status, 200, saved.error);
  const header = book.tab('교인명부').values[0];
  assert.deepEqual(header.slice(0, 9), OLD_HEADER);
  assert.ok(['성별', '신급', '신급일', '시무구분', '세대주', '교회학교', '교인번호'].every(c => header.includes(c)));
  assert.equal(saved.rows[0].values.생년월일, '1977-10-19');
  assert.match(saved.rows[0].values.교인번호, /^M\d{6}-[0-9a-f]{6}$/);
  assert.equal(saved.rows[1].values.이름, '라마바');
});

test('care history belongs to the member: register, complete, edit log, and roster delete guard', async () => {
  const book = fakeBook(seed());
  let d = await api(book, 'POST', '/care', { member: { row: 3, name: '라마바', id: '' }, values: { 유형: '심방', 내용: '가정 방문', '다음 행동': '안부 전화 010-0000-0003', 예정일: '2026-12-30' } });
  assert.equal(d.status, 200, d.error);
  const [rec] = d.care.records;
  assert.equal(rec.상태, '대기');
  assert.equal(rec.교인번호, d.rows[1].values.교인번호);
  assert.equal(book.tab('교인명부').values[2][0], '라마바');
  assert.equal(book.tab('돌봄이력').values.length, 2);
  const stale = await api(book, 'PUT', `/care/${rec.기록번호}`, { values: { 상태: '완료' }, expect: { ...rec, 내용: '다름' } });
  assert.equal(stale.status, 409);
  d = await api(book, 'PUT', `/care/${rec.기록번호}`, { values: { 상태: '완료' }, expect: rec });
  assert.equal(d.status, 200, d.error);
  assert.equal(d.care.records[0].내용, '가정 방문');
  assert.match(d.care.records[0].완료일, /^\d{4}-\d{2}-\d{2}$/);
  assert.match(d.care.records[0].변경이력, /등록\(대기\)\n.*상태: 대기 → 완료/);
  const blocked = await api(book, 'DELETE', '/rows/3', { expect: d.rows[1].values });
  assert.equal(blocked.code, 'ROSTER_HAS_CARE_HISTORY');
  d = await api(book, 'DELETE', `/care/${rec.기록번호}`, { expect: d.care.records[0] });
  assert.deepEqual(d.care.records, []);
  d = await api(book, 'DELETE', '/rows/3', { expect: d.rows[1].values });
  assert.equal(d.rows.length, 1);
  assert.equal((await api(book, 'POST', '/care', { member: { row: 2, name: '다른이름', id: '' }, values: { 유형: '연락' } })).status, 409);
});

test('care stays with care roles; care staff see only what identifies the member', async () => {
  const book = fakeBook(seed());
  assert.ok(canManageCare('pastor') && canManageCare('care_staff') && !canManageCare('manager') && !canManageCare('site_ai_auditor') && !canManageCare('church_finance'));
  const care = await api(book, 'GET', '', undefined, 'care_staff');
  assert.equal(care.status, 200);
  assert.deepEqual(Object.keys(care.rows[0].values), ['이름', '구분', '상태', '교인번호']);
  assert.equal((await api(book, 'GET', '/statistics', undefined, 'care_staff')).status, 403);
  assert.ok(care.ledger.readOnly && !care.ledger.sheetUrl);
  assert.equal((await api(book, 'POST', '/rows', { values: { 이름: 'x', 연락처: '01000000009' } }, 'care_staff')).status, 403);
  const manager = await api(book, 'GET', '', undefined, 'manager');
  assert.ok(manager.rows[0].values.연락처 && !manager.care);
  assert.equal((await api(book, 'POST', '/care', { member: { row: 2, name: '가나다', id: '' }, values: { 유형: '심방' } }, 'manager')).status, 403);
  assert.equal((await api(book, 'GET', '', undefined, 'church_finance')).status, 403);
  assert.equal(parseSheetLedgerRoute('/sheet-ledger/roster/ekodimission/care'), null);
});

test('statistics follow the denomination birth-year bands and exclude moved, deceased and later registrations', () => {
  // 총회 공표표(2025년 말): 6세=2019, 13세=2012, 18세=2007, 20대=2006~1997, 30대=1996~1987, 90대=1936 이하
  for (const [year, band] of [[2025, '영아·유아·유치(0~6)'], [2019, '영아·유아·유치(0~6)'], [2018, '아동(7~12)'], [2012, '중등(13~15)'], [2007, '고등(16~18)'], [2006, '20대'], [1997, '20대'], [1996, '30대'], [1937, '80대'], [1936, '90대 이상']]) assert.equal(ageBand(`${year}-05-01`, 2025), band, String(year));
  assert.equal(officeOf('안수집사'), '안수집사');
  assert.equal(officeOf('서리집사'), '집사');
  assert.equal(officeOf('은퇴장로'), '장로');
  assert.equal(defaultStatYear(new Date('2027-02-01T00:00:00Z')), 2026);
  const s = churchStatistics([
    { 상태: '재적', 성별: '남', 신급: '세례교인(입교인)', 생년월일: '1977-10-19', '직분·역할': '목사', 시무구분: '시무', 세대주: '가', 등록일: '2026-12-25' },
    { 상태: '재적', 성별: '여', 신급: '원입교인', 생년월일: '1978-01-01', 세대주: '가' },
    { 상태: '이명', 성별: '여' }, { 상태: '별세' }, { 상태: '휴면' }, { 상태: '재적', 등록일: '2027-01-03' }, { 상태: '재적' },
  ], 2026);
  assert.equal(s.total, 3); assert.equal(s.baptized, 1); assert.equal(s.households, 1); assert.equal(s.dormant, 1);
  assert.equal(s.ages['40대'].계, 1); assert.equal(s.ages['50대'].계, 1);
  assert.equal(s.offices.목사.시무, 1); assert.equal(s.missing.성별, 1);
});

test('statistics menu: automatic report, saved manual figures per year, and no overwrite', async () => {
  const book = fakeBook([[...OLD_HEADER, '성별', '신급', '신급일', '시무구분'],
    ['가나다', '교인', '재적', '2026-12-25', '01000000001', '1977-10-19', '', '목사', '', '남', '세례교인(입교인)', '2026-04-05', '시무'],
    ['라마바', '교인', '재적', '2026-12-25', '01000000002', '2010-01-01', '', '', '', '여', '원입교인', '', ''],
    ['사아자', '교인', '재적', '2026-12-25', '', '', '', '', '', '', '', '', '']]);
  const d = await api(book, 'GET', '/statistics?year=2026');
  assert.equal(d.status, 200, d.error);
  assert.ok(!book.calls.some(c => !c.startsWith('GET')), 'viewing never writes');
  const age = k => d.report.ages.find(r => r.key === k);
  assert.equal(d.report.ages.length, 27);
  assert.deepEqual([age('50대').세례.남, age('16세').원입.여, age('16세').born, age('20대').born, age('90대 이상').born], [1, 1, '2010', '2007~1998', '1937 이전']);
  assert.equal(d.report.offices.목사.시무.남, 1);
  assert.equal(d.report.newly['세례교인(입교인)'].남, 1);
  assert.deepEqual(d.report.incomplete, [{ 이름: '사아자', 항목: ['성별', '생년월일', '신급'] }]);
  assert.equal(d.input, null);
  const s1 = await api(book, 'PUT', '/statistics?year=2026', { values: { 교회명: '시험교회', 교회전화: '061-000-0000', 경상수입: '1,234,000' }, expect: null });
  assert.equal(s1.status, 200, s1.error);
  assert.equal(s1.input.경상수입, '1234000');
  assert.equal(s1.input.교회전화, '0610000000');
  assert.equal((await api(book, 'PUT', '/statistics?year=2026', { values: {}, expect: null })).status, 409);
  const s2 = await api(book, 'PUT', '/statistics?year=2026', { values: { ...s1.input, 경상지출: '1000' }, expect: s1.input });
  assert.equal(s2.input.경상지출, '1000');
  assert.equal(d.guide.closes, '2027-03-31');
  assert.equal((await api(book, 'GET', '/statistics?year=2025')).guide, null);
  assert.ok(REPORT_COLUMNS.length <= 26 && REPORT_COLUMNS.includes('수입 결산액'));
  assert.equal(book.tab('교세통계').values.length, 2);
  assert.equal((await api(book, 'GET', '/statistics?year=2027')).previous.교회명, '시험교회');
  assert.match((await api(book, 'PUT', '/statistics?year=2026', { values: { 인건비: '많음' }, expect: s2.input })).error, /숫자/);
});

test('ledger totals count only that year\'s transactions', () => {
  assert.deepEqual(ledgerTotals([{ 일자: '2026-01-04', 구분: '수입', 금액: '1,000', 유형: '거래' }, { 일자: '2026-02-01', 구분: '지출', 금액: '300', 유형: '거래' }, { 일자: '2026-12-31', 구분: '수입', 금액: '9999', 유형: '결산' }, { 일자: '2025-12-31', 구분: '수입', 금액: '5', 유형: '거래' }], 2026), { 수입: 1000, 지출: 300, 건수: 2 });
});

test('교세통계 page and menu belong to the church roster administrators', async () => {
  assert.ok(isLedgerRosterPath('/ekodichurch/roster/statistics') && !isLedgerRosterPath('/ekodimission/roster/statistics'));
  const html = await publicAccountingNoticePage('/ekodichurch/roster/statistics', '?embed=my').text();
  assert.ok(html.includes('<h1>교세통계</h1>') && html.includes('church-statistics-ui.js') && !html.includes('sheet-ledger-admin-ui.js'));
  const keys = role => siteAdminHubMenu('ekodi-church', { role }).groups.flatMap(g => g.items).map(i => i.key);
  assert.ok(keys('tenant_admin').includes('statistics') && !keys('care_staff').includes('statistics') && !keys('church_finance').includes('statistics'));
});

test('교인 이름을 누르면 교인정보만 열리고, 교세통계는 빈 안내를 글자로 찍지 않는다 (2027-01-03 소유자 지시)', async () => {
  const { readFileSync } = await import('node:fs');
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  const roster = read('sheet-ledger-admin-ui.js'), stats = read('church-statistics-ui.js');
  assert.match(roster, /class:'sla-detail'\},memberForm\(r\)/);
  assert.doesNotMatch(roster, /돌봄·후속 기록|careHistory|이력 등록|후속 있음/);
  assert.match(stats, /\]\.filter\(Boolean\)\);\n\}/);
  assert.match(stats, /wireParts\(form\)/);
});

test('embedded ledger pages open as body only: the shared shell is not layered inside the My page frame', async () => {
  const { isEmbeddedLedgerPage } = await import('../site-shell-worker.js');
  const page = headers => new Response('', { headers });
  assert.ok(isEmbeddedLedgerPage(page({ 'x-ekodi-route': 'ledger-roster', 'x-frame-options': 'SAMEORIGIN' })));
  assert.ok(!isEmbeddedLedgerPage(page({ 'x-ekodi-route': 'ledger-roster', 'x-frame-options': 'DENY' })));
  assert.ok(!isEmbeddedLedgerPage(page({ 'x-ekodi-route': 'other', 'x-frame-options': 'SAMEORIGIN' })));
});

test('총회 제출본: 그해 줄에 보관하고, 직접 입력값은 바꾸지 않으며, 다음 해에 지난해 값으로 나온다', async () => {
  const book = fakeBook([['이름', '구분', '상태', '등록일', '연락처', '생년월일', '주소', '직분·역할', '비고'], ['김하나', '교인', '재적', '', '', '', '', '', '']]);
  const submission = { year: 2025, submittedOn: '2026-01-02', values: { 지역구분: '농어촌', '재정.십일조 헌금': '2000', '재정.교육비': '500', '연령.40대.전체.남': '3', 이상한칸: '1' }, columns: { 교회명: '시험교회', '수입 결산액': '2000', '지출 결산액': '500' } };
  const manual = await api(book, 'PUT', '/statistics?year=2025', { values: { 교회명: '직접 쓴 이름' }, expect: null });
  assert.equal((await api(book, 'PUT', '/statistics?year=2025', { submission, expect: null })).status, 409);
  assert.equal((await api(book, 'PUT', '/statistics?year=2024', { submission, expect: null })).status, 422);
  const saved = await api(book, 'PUT', '/statistics?year=2025', { submission, expect: manual.input });
  assert.deepEqual([saved.input.교회명, saved.input['수입 결산액'], saved.input.경상수입, saved.input.교육비], ['직접 쓴 이름', '2000', '2000', '500']);
  assert.deepEqual(saved.submission, { 기준일: '2025-12-31', 제출일: '2026-01-02', 값: { 지역구분: '농어촌', '재정.십일조 헌금': '2000', '재정.교육비': '500', '연령.40대.전체.남': '3' } });
  assert.equal(saved.detail['연령.40대.전체.남'], undefined);
  const next = await api(book, 'GET', '/statistics?year=2026');
  assert.deepEqual([next.submission, next.previousSubmission.값['연령.40대.전체.남'], next.previousDetail.지역구분], [null, '3', '농어촌']);
  const edited = await api(book, 'PUT', '/statistics?year=2025', { values: { 교회명: '시험교회', 세부입력: '조작' }, detail: { '재정.예배비': '700' }, expect: saved.input });
  assert.deepEqual([edited.detail, edited.submission.값.지역구분, edited.input.경상지출], [{ '재정.예배비': '700' }, '농어촌', '700']);
  assert.equal((await api(book, 'PUT', '/statistics?year=2025', { values: {}, detail: { '재정.예배비': '많음' }, expect: edited.input })).status, 422);
});
