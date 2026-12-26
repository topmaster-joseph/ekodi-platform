import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHEET_LEDGERS, parseSheetLedgerRoute, maskPersonName, validateLedgerRow, handleSheetLedgerAdmin, readLedger } from '../sheet-ledger-admin.js';
import { isPublicAccountingNoticePath, isLedgerRosterPath, publicAccountingNoticePage } from '../public-accounting-notice-page.js';

const mission = SHEET_LEDGERS['giving/ekodimission'];

// 구글시트 API 흉내: 탭 하나, 값 배열을 메모리에 둔다.
function fakeSheets(initial) {
  const sheet = { values: initial.map(r => [...r]) };
  const calls = [];
  const fetcher = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET' });
    const u = new URL(url);
    const json = d => new Response(JSON.stringify(d), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.searchParams.get('fields')) return json({ sheets: [{ properties: { sheetId: 0, title: 'Untitled', index: 0 } }] });
    if (u.pathname.endsWith(':batchUpdate')) {
      if (JSON.parse(init.body).requests[0].appendDimension) return json({});
      const req = JSON.parse(init.body).requests[0].deleteDimension.range;
      sheet.values.splice(req.startIndex, 1);
      return json({});
    }
    const range = decodeURIComponent(u.pathname.split('/values/')[1]);
    // 자동 열(증빙번호)을 머리줄 오른쪽에 더하는 쓰기
    const head = /!([B-Z])1:/.exec(range);
    if (init.method === 'PUT' && head) { JSON.parse(init.body).values[0].forEach((v, i) => { sheet.values[0][head[1].charCodeAt(0) - 65 + i] = v; }); return json({}); }
    if ((init.method || 'GET') === 'PUT') {
      const row = Number(/!A(\d+):/.exec(range)[1]);
      sheet.values[row - 1] = JSON.parse(init.body).values[0];
      return json({});
    }
    return json({ values: sheet.values });
  };
  return { sheet, fetcher, calls };
}
const HEADER = ['일자', '구분', '계정', '후원자·항목', '금액', '유형', '주기', '상태', '비고'];

test('routes are scoped per organization and ledger kind', () => {
  assert.equal(parseSheetLedgerRoute('/sheet-ledger/giving/ekodimission').key, 'giving/ekodimission');
  assert.equal(parseSheetLedgerRoute('/sheet-ledger/roster/ekodichurch/rows/7').row, 7);
  assert.equal(parseSheetLedgerRoute('/sheet-ledger/giving/cgma'), null);
  assert.notEqual(SHEET_LEDGERS['giving/ekodichurch'].sheetId, SHEET_LEDGERS['giving/ekodimission'].sheetId);
  assert.notEqual(SHEET_LEDGERS['roster/ekodichurch'].sheetId, SHEET_LEDGERS['roster/ekodimission'].sheetId);
  assert.equal(SHEET_LEDGERS['roster/ekodichurch'].visibility, 'private');
});

test('masks individual names but keeps team and church names', () => {
  assert.equal(maskPersonName('박은희'), '박○희');
  assert.equal(maskPersonName('로뎀교회 정순이'), '로뎀교회 정○이');
  assert.equal(maskPersonName('사랑의연탄봉사 팀'), '사랑의연탄봉사 팀');
  assert.equal(maskPersonName('동양교회'), '동양교회');
});

test('validation normalizes amounts and dates and refuses ID/account numbers', () => {
  const ok = validateLedgerRow(mission, { 일자: '2026.12.20', 구분: '수입', '후원자·항목': '사랑의연탄봉사 팀', 금액: '300,000원' });
  assert.equal(ok.row.금액, '300000');
  assert.equal(ok.row.일자, '2026-12-20');
  assert.equal(ok.row.유형, '거래');
  assert.match(validateLedgerRow(mission, { 구분: '수입', '후원자·항목': 'x', 금액: 'abc' }).error, /숫자/);
  assert.match(validateLedgerRow(mission, { 구분: '기타', '후원자·항목': 'x', 금액: '1' }).error, /수입·지출/);
  assert.match(validateLedgerRow(mission, { 구분: '수입', '후원자·항목': 'x', 금액: '1', 비고: '900101-1234567' }).error, /주민등록번호/);
  assert.match(validateLedgerRow(SHEET_LEDGERS['roster/ekodichurch'], { 이름: '' }).error, /이름/);
});

const deps = (fetcher, role = 'tenant_admin', tenant = 'ekodimission') => ({
  fetch: fetcher,
  sheetsAccess: async () => 'token',
  supabaseJson: async path => path.includes('/auth/') ? { email: 'joseph@ekodi.kr' } : [{ tenant, authorization_role: role }],
});
const jwt = 'a.b.c';
const req = (method, path, body) => new Request(`https://ekodi.kr/storage/api/control/storage/google${path}`, { method, headers: { authorization: `Bearer ${jwt}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });

test('create, update and delete write straight to the sheet (two-way sync)', async () => {
  const fake = fakeSheets([HEADER, ['2026-07-29', '수입', '지정후원금', '박○승', '100000', '거래', '', '확인필요', '']]);
  let res = await handleSheetLedgerAdmin(req('POST', '/sheet-ledger/giving/ekodimission/rows', { values: { 일자: '2026-12-20', 구분: '수입', 계정: '일반후원금', '후원자·항목': '사랑의연탄봉사 팀', 금액: '300000' }, maskName: true }), '/sheet-ledger/giving/ekodimission/rows', deps(fake.fetcher));
  let data = await res.json();
  assert.equal(res.status, 200, JSON.stringify(data));
  assert.equal(fake.sheet.values[2][3], '사랑의연탄봉사 팀');
  assert.equal(fake.sheet.values[2][4], '300000');
  assert.equal(data.rows.length, 2);

  // 시트에서 직접 고친 내용은 다음 조회에 그대로 보인다.
  fake.sheet.values[2][8] = '시트에서 직접 수정';
  const read = await readLedger('token', mission, fake.fetcher);
  assert.equal(read.rows[1].values.비고, '시트에서 직접 수정');

  // 화면이 오래된 값으로 저장하면 거절(덮어쓰기 방지)
  const stale = data.rows[1].values;
  res = await handleSheetLedgerAdmin(req('PUT', '/sheet-ledger/giving/ekodimission/rows/3', { values: { ...stale, 금액: '310000' }, expect: stale }), '/sheet-ledger/giving/ekodimission/rows/3', deps(fake.fetcher));
  assert.equal(res.status, 409);

  res = await handleSheetLedgerAdmin(req('PUT', '/sheet-ledger/giving/ekodimission/rows/3', { values: { ...read.rows[1].values, 금액: '310000' }, expect: read.rows[1].values }), '/sheet-ledger/giving/ekodimission/rows/3', deps(fake.fetcher));
  assert.equal(res.status, 200);
  assert.equal(fake.sheet.values[2][4], '310000');
  assert.equal(fake.sheet.values[2][8], '시트에서 직접 수정');

  const current = (await readLedger('token', mission, fake.fetcher)).rows[1].values;
  res = await handleSheetLedgerAdmin(req('DELETE', `/sheet-ledger/giving/ekodimission/rows/3?expect=${encodeURIComponent(JSON.stringify(current))}`), '/sheet-ledger/giving/ekodimission/rows/3', deps(fake.fetcher));
  assert.equal(res.status, 200);
  assert.equal(fake.sheet.values.length, 2);
});

test('only that organization\'s site admins may read or write', async () => {
  const fake = fakeSheets([HEADER]);
  let res = await handleSheetLedgerAdmin(new Request('https://ekodi.kr/x'), '/sheet-ledger/roster/ekodimission', deps(fake.fetcher));
  assert.equal(res.status, 401);
  res = await handleSheetLedgerAdmin(req('GET', '/sheet-ledger/roster/ekodimission'), '/sheet-ledger/roster/ekodimission', deps(fake.fetcher, 'member'));
  assert.equal(res.status, 403);
  // 교회 관리자는 선교회 원장에 접근하지 못한다(회계·명부 분리).
  res = await handleSheetLedgerAdmin(req('GET', '/sheet-ledger/roster/ekodimission'), '/sheet-ledger/roster/ekodimission', deps(fake.fetcher, 'tenant_admin', 'ekodi-church'));
  assert.equal(res.status, 403);
  assert.equal(fake.calls.length, 0);
});

test('roster pages are private, separate per organization and load the manager', async () => {
  for (const [path, title] of [['/ekodichurch/roster', '교인명부'], ['/ekodimission/roster', '회원명부']]) {
    assert.ok(isPublicAccountingNoticePath(path) && isLedgerRosterPath(path));
    const res = publicAccountingNoticePage(path);
    const html = await res.text();
    assert.ok(html.includes(title) && html.includes('sheet-ledger-admin-ui.js') && html.includes('noindex'));
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  // 수입지출 원장 관리는 공개 회계공지가 아니라 마이페이지 「사이트관리」(/{site}/ledger?embed=my)에 있다.
  const acc = await publicAccountingNoticePage('/ekodimission/accounting').text();
  assert.ok(!acc.includes('data-sheet-ledger-admin'));
  for (const site of ['ekodichurch', 'ekodimission']) {
    assert.ok(isLedgerRosterPath(`/${site}/ledger`));
    const embed = await publicAccountingNoticePage(`/${site}/ledger`, '?embed=my').text();
    assert.ok(embed.includes(`data-sheet-ledger-admin="giving/${site}"`) && embed.includes('data-ekodi-embed="my"') && !embed.includes('<header'));
    const rosterEmbed = await publicAccountingNoticePage(`/${site}/roster`, '?embed=my').text();
    assert.ok(rosterEmbed.includes(`data-sheet-ledger-admin="roster/${site}"`) && !rosterEmbed.includes('<footer'));
  }
  assert.ok(!isLedgerRosterPath('/ekodibiz/ledger'));
  assert.ok(!isLedgerRosterPath('/cgma/roster'));
  const build = readFileSync(new URL('../scripts/build.mjs', import.meta.url), 'utf8');
  assert.ok(build.includes("'sheet-ledger-admin-ui.js'"));
});

test('site admin hub lists ledger and roster as flat menus beside 소식', async () => {
  const { siteAdminHubMenu } = await import('../site-member-menu.js');
  for (const [subject, home, roster] of [['ekodi-church', '/ekodichurch', '교인명부'], ['ekodimission', '/ekodimission', '회원명부']]) {
    const items = siteAdminHubMenu(subject, { platformAdmin: true }).groups.flatMap(g => g.items);
    assert.ok(items.some(i => i.label === '수입지출 원장' && i.href === `${home}/ledger?embed=my`));
    assert.ok(items.some(i => i.label === roster && i.href === `${home}/roster?embed=my`));
  }
  // 회계 권한이 없는 역할(미디어 담당)에게는 원장 메뉴가 보이지 않는다.
  const media = siteAdminHubMenu('ekodi-church', { role: 'church_media' });
  assert.ok(!(media?.groups || []).flatMap(g => g.items).some(i => i.key === 'ledger' || i.key === 'roster'));
  const hub = readFileSync(new URL('../shell/site-admin-hub.js', import.meta.url), 'utf8');
  // SITE-ADMIN-HUB-CATEGORY-001 (2026-12-23): 분류명 → 세부 탭 → 아래 내용(FLAT-001 대체).
  assert.match(hub, /SITE-ADMIN-HUB-CATEGORY-001/);
  assert.match(hub, /itemBar\.hidden=true/);
});
