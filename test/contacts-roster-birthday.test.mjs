import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SHEET_LEDGERS, parseSheetLedgerRoute, handleSheetLedgerAdmin, checkBirthDate } from '../sheet-ledger-admin.js';
import { birthdayInfo, arrange } from '../my/contacts/roster.js';
import { parseQuick, kstWhen } from '../my/contacts/command.js';
import { inboxKind, findPeople } from '../my/contacts/card.js';

const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const OLD_HEADER = ['이름', '구분', '상태', '가입일', '연락처', '이메일', '소속', '역할', '비고'];
function sheets(values) {
  const calls = [];
  const fetcher = async (url, init = {}) => {
    const u = new URL(url), method = init.method || 'GET'; calls.push(method);
    const json = d => new Response(JSON.stringify(d));
    if (u.searchParams.get('fields')) return json({ sheets: [{ properties: { sheetId: 0, title: 'Untitled', index: 0, gridProperties: { columnCount: 26 } } }] });
    const range = decodeURIComponent(u.pathname.split('/values/')[1] || '');
    if (method === 'PUT') {
      const [, col, row] = /!([A-Z])(\d+):/.exec(range);
      const target = values[row - 1] ||= [];
      JSON.parse(init.body).values[0].forEach((v, i) => { target[col.charCodeAt(0) - 65 + i] = v; });
      return json({});
    }
    return json({ values });
  };
  return { values, calls, fetcher };
}
const call = (fake, method, path, body, role = 'tenant_admin', tenant = 'ekodimission') => handleSheetLedgerAdmin(
  new Request(`https://ekodi.kr/x${path}`, { method, headers: { authorization: 'Bearer a.b.c' }, body: body && JSON.stringify(body) }), path,
  { fetch: fake.fetcher, sheetsAccess: async () => 't', supabaseJson: async p => p.includes('/auth/') ? { email: 'admin@example.test' } : [{ tenant, authorization_role: role }] });
const PATH = '/sheet-ledger/roster/ekodimission/birthdays';

test('birthday view sends only the needed columns and only to that organization\'s admins', async () => {
  assert.equal(parseSheetLedgerRoute('/sheet-ledger/giving/ekodimission/birthdays'), null);
  const fake = sheets([OLD_HEADER, ['갑', '정회원', '활동', '2026-01-01', '01000001111', 'a@example.test', '소속', '역할', '비공개 메모']]);
  assert.equal((await call(fake, 'GET', PATH, null, 'member')).status, 403);
  assert.equal((await call(fake, 'GET', PATH, null, 'tenant_admin', 'ekodi-church')).status, 403);
  assert.equal(fake.calls.length, 0);
  const d = await (await call(fake, 'GET', PATH)).json();
  assert.deepEqual(d.rows, [{ row: 2, values: { 이름: '갑', 구분: '정회원', 상태: '활동', 연락처: '01000001111', 생년월일: '' } }]);
});

test('saving a birthday adds the missing column and changes nothing else', async () => {
  const fake = sheets([[...OLD_HEADER], ['갑', '정회원', '활동', '2026-01-01', '01000001111', '', '소속', '', '메모'], ['을', '정회원', '활동']]);
  const expect = { 이름: '갑', 생년월일: '' };
  assert.equal((await call(fake, 'PUT', `${PATH}/2`, { birth: '2090-01-01', expect })).status, 422);
  assert.equal((await call(fake, 'PUT', `${PATH}/2`, { birth: '1977-02-30', expect })).status, 422);
  assert.equal((await call(fake, 'PUT', `${PATH}/3`, { birth: '1977-10-19', expect })).status, 409);
  assert.equal(fake.calls.includes('PUT'), false);
  const res = await call(fake, 'PUT', `${PATH}/2`, { birth: '1977-10-19', expect });
  assert.equal(res.status, 200);
  assert.deepEqual(fake.values[0], [...OLD_HEADER, '생년월일']);
  assert.deepEqual(fake.values[1], ['갑', '정회원', '활동', '2026-01-01', '01000001111', '', '소속', '', '메모', '1977-10-19']);
  assert.deepEqual(fake.values[2], ['을', '정회원', '활동']);
  assert.equal((await call(fake, 'PUT', `${PATH}/2`, { birth: '', expect })).status, 409, 'stale screen cannot overwrite');
  assert.equal(checkBirthDate(''), '');
  assert.ok(SHEET_LEDGERS['roster/ekodimission'].columns.includes('생년월일'));
});

test('next birthday, leap day, ordering and departed members', () => {
  assert.deepEqual(birthdayInfo('1977-01-03', '2027-01-03'), { daysLeft: 0, turns: 50, month: 1 });
  assert.equal(birthdayInfo('1977-01-02', '2027-01-03').daysLeft, 364);
  assert.equal(birthdayInfo('2000-02-29', '2027-02-27').daysLeft, 1);
  assert.equal(birthdayInfo('', '2027-01-03'), null);
  const rows = [['가', '1990-12-01', '재적'], ['나', '', '재적'], ['다', '1990-01-05', '재적'], ['라', '1990-01-04', '별세']].map(([이름, 생년월일, 상태], i) => ({ row: i + 2, values: { 이름, 생년월일, 상태, 구분: '', 연락처: '' } }));
  assert.deepEqual(arrange(rows, { today: '2027-01-03' }).map(r => r.values.이름), ['다', '가', '나', '라']);
  assert.deepEqual(arrange(rows, { view: 'empty', today: '2027-01-03' }).map(r => r.values.이름), ['나']);
});

test('tabs: Google settings live inside 구글주소록, rosters sit right beside it, old #google links still work', () => {
  const html = read('my/contacts/index.html'), app = read('my/contacts/app.js');
  const tabs = [...html.match(/<nav id="tabs"[\s\S]*?<\/nav>/)[0].matchAll(/data-tab="(\w+)"/g)].map(m => m[1]);
  assert.deepEqual(tabs, ['upcoming', 'list', 'church', 'mission', 'card', 'command']);
  assert.match(html, /data-tab="list"[^>]*>구글주소록 <span id="countBadge">/);
  const list = html.match(/<section id="list"[\s\S]*?<\/section>/)[0];
  for (const id of ['google', 'gSetup', 'linkList', 'googleAccount', 'syncGoogle', 'autoSync', 'googleStatus', 'unlinkGoogle']) assert.ok(list.includes(`id="${id}"`), id);
  assert.match(app, /if\(name==='google'\)\{name='list';openGoogle\(true\)\}/);
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'no duplicate ids');
  for (const f of ['app', 'card', 'command']) for (const [, id] of read(`my/contacts/${f}.js`).matchAll(/\$\('([A-Za-z]+)'\)\.(?!dataset)/g)) assert.ok(ids.includes(id) || id.startsWith('care'), `${f}.js → #${id}`);
  assert.doesNotMatch(read('my/contacts/roster.js'), /localStorage|\/api\/contacts/);
});

test('pasted business card text fills the right fields without guessing', () => {
  const a = parseQuick('가나세무회계\n대표 홍길동\nM. 010-1234-5678  T. 061-450-0000\nF. 061-450-0001\nhong@example.test\n전남 무안군 청계면 백련동1길 1');
  assert.deepEqual(a.fields, { org: '가나세무회계', title: '대표', name: '홍길동', phone: '010-1234-5678', fax: '061-450-0001', email: 'hong@example.test', businessAddress: '전남 무안군 청계면 백련동1길 1' });
  assert.deepEqual(a.morePhones, ['061-450-0000']);
  const b = parseQuick('이름: 김하나\n소속: 가나교회\n직책: 집사\n휴대폰: 010 1111 2222');
  assert.deepEqual(b.fields, { name: '김하나', org: '가나교회', title: '집사', phone: '010 1111 2222' });
  const c = parseQuick('(주)다라건설 박둘 부장 010-3333-4444');
  assert.deepEqual([c.fields.org, c.fields.name, c.fields.title, c.fields.phone], ['(주)다라건설', '박둘', '부장', '010-3333-4444']);
  assert.deepEqual(parseQuick('내일 뵙겠습니다').fields, {});
  assert.equal(kstWhen('2026-12-15T03:54:00Z'), '2026.12.15 12:54');
});

test('received cards are sorted into mine, registered and new; people search offers reachable contacts only', () => {
  const entries = [{ name: '교회.김하나.집사', phones: [{ value: '061-000-0000' }, { value: '010-1111-2222' }], emails: [] }, { name: '교회.김하나둘', phones: [], emails: [] }];
  assert.equal(inboxKind({ email: 'ME@example.test' }, entries, 'me@example.test'), 'mine');
  assert.equal(inboxKind({ phone: '01011112222' }, entries, 'me@example.test'), 'done');
  assert.equal(inboxKind({ phone: '01099998888' }, entries, ''), 'new');
  assert.deepEqual(findPeople(entries, '김하나'), [{ name: '교회.김하나.집사', to: '010-1111-2222' }]);
  assert.deepEqual(findPeople(entries, '김'), []);
});

test('roster rows show the phone and offer edit and delete against the full, unchanged row', () => {
  const src = read('my/contacts/roster.js');
  assert.match(src, /class="ct-phone"/); assert.match(src, /data-full=/); assert.match(src, /data-del=/);
  assert.match(src, /method:'DELETE',body:JSON\.stringify\(\{expect:now\.values\}\)/);
  assert.match(src, /method:'PUT',body:JSON\.stringify\(\{values,expect:full\.values\}\)/);
  assert.match(src, /confirm\(/);
});
