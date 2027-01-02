import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { handleMemberConsent, consentResult, closesAt, memberPhone, maskPhone, validSignature, validateConsentDraft, votersFromRoster } from '../member-consent.js';
import { publicAccountingNoticePage, isLedgerRosterPath } from '../public-accounting-notice-page.js';

export function d1() {
  const db = new DatabaseSync(':memory:');
  const prepare = (sql, args = []) => ({ bind: (...v) => prepare(sql, v), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }), _run: () => db.prepare(sql).run(...args) });
  return { prepare, raw: db, batch: async list => { db.exec('BEGIN'); try { const r = list.map(s => s._run()); db.exec('COMMIT'); return r; } catch (e) { db.exec('ROLLBACK'); throw e; } } };
}
const CHURCH = ['이름', '구분', '상태', '등록일', '연락처', '생년월일', '주소', '직분·역할', '비고', '성별', '신급', '신급일', '시무구분', '세대주', '교회학교', '교인번호', '직접 더한 칸'];
const person = (name, phone, id, extra = {}) => CHURCH.map(c => ({ 이름: name, 구분: '교인', 상태: '재적', 연락처: phone, 신급: '세례교인(입교인)', 교인번호: id, '직접 더한 칸': '보존', ...extra })[c] ?? '');
export function sheets(values) {
  const sheet = values.map(r => [...r]);
  const fetcher = async (url, init = {}) => {
    const u = new URL(url), json = d => new Response(JSON.stringify(d), { status: 200 });
    if (u.searchParams.get('fields')) return json({ sheets: [{ properties: { sheetId: 0, title: 'Untitled', index: 0 } }] });
    const range = decodeURIComponent(u.pathname.split('/values/')[1]);
    if (init.method === 'PUT') {
      const [, col, row] = /!([A-Z])(\d+):/.exec(range), line = sheet[row - 1] ||= [];
      JSON.parse(init.body).values[0].forEach((v, i) => { line[col.charCodeAt(0) - 65 + i] = v; });
      for (let i = 0; i < line.length; i += 1) line[i] ??= '';
      return json({});
    }
    return json({ values: sheet });
  };
  return { sheet, fetcher };
}
const SIGN = [[[100, 100], [140, 120], [180, 150], [220, 130], [260, 110], [300, 160], [340, 180], [380, 150], [420, 120]]];
const NOW = new Date('2027-02-10T03:00:00Z');
function setup(rows, { now = NOW, role = 'tenant_admin', org = 'ekodichurch', email = 'admin@example.com' } = {}) {
  const db = d1(), fake = sheets(rows), state = { now, role, email };
  const call = async (method, path, { body, token, login } = {}) => {
    const headers = { 'content-type': 'application/json' };
    if (token) headers['x-ekodi-consent-token'] = token;
    if (login) headers.authorization = 'Bearer a.b.c';
    const res = await handleMemberConsent(new Request(`https://ekodi.kr/x${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined }), path, {
      db, fetch: fake.fetcher, now: state.now, sheetsAccess: async () => 't',
      supabaseJson: async p => p.includes('/auth/') ? { email: state.email, email_confirmed_at: '2026-01-01' } : [{ tenant: org, authorization_role: state.role }] });
    return { status: res.status, data: await res.json() };
  };
  return { db, sheet: fake.sheet, call, state, admin: `/member-consent/admin/${org}` };
}
const DRAFT = { title: '음향장비 교체', content: '스피커 2개를 바꿉니다.', reason: '고장', budget: '50만원, 일반재정', interest: '없음', resolved_on: '2027-02-09', days: 7, allowed: true };
const four = () => [CHURCH, person('가나다', '01011112222', 'M1'), person('라마바', '01035018542', 'M2', { 비고: '연락처는 정찬균 목사 번호' }), person('사아자', '01035018542', 'M3'), person('차카타', '01044445555', 'M4')];
const links = data => Object.fromEntries(data.consents[0].people.map(p => [p.name, p.link.split('#')[1]]));

test('signing needs both the registered phone number and a handwritten signature', async () => {
  const t = setup(four());
  const made = await t.call('POST', t.admin, { body: DRAFT, login: true });
  assert.equal(made.status, 201, JSON.stringify(made.data));
  const token = links(made.data)['가나다'];
  const view = (await t.call('GET', '/member-consent/sign', { token })).data;
  assert.equal(view.me.phone_masked, '010-****-2222');
  assert.ok(!JSON.stringify(view).includes('01011112222'));
  const body = { answer: 'yes', phone: '010-1111-2222', signature: SIGN, confirmed: true, content_sha256: view.consent.content_sha256 };
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, signature: [] } })).data.code, 'SIGNATURE_REQUIRED');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, signature: [Array(20).fill([5, 5])] } })).data.code, 'SIGNATURE_REQUIRED');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, phone: '' } })).data.code, 'PHONE_INVALID');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, phone: '010-9999-2222' } })).data.code, 'PHONE_MISMATCH');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, confirmed: false } })).data.code, 'CONFIRM_REQUIRED');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, content_sha256: 'x' } })).data.code, 'CONFIRM_REQUIRED');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body })).status, 201);
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { ...body, answer: 'no' } })).data.code, 'ALREADY_ANSWERED');
  assert.equal((await t.call('POST', '/member-consent/sign', { token: 'A'.repeat(43), body })).status, 404);
});

test('a member changes only their own roster phone, at once, and then signs with it', async () => {
  const t = setup(four());
  const token = links((await t.call('POST', t.admin, { body: DRAFT, login: true })).data)['라마바'];
  assert.equal((await t.call('GET', '/member-consent/sign', { token })).data.me.phone_shared, true);
  const before = structuredClone(t.sheet);
  assert.equal((await t.call('POST', '/member-consent/sign/phone', { token, body: { phone: '061-123-4567' } })).data.code, 'PHONE_INVALID');
  const saved = await t.call('POST', '/member-consent/sign/phone', { token, body: { phone: '010-7777-8888', 이름: '다른 이름', key: 'id:M1' } });
  assert.equal(saved.data.phone_masked, '010-****-8888');
  const phone = CHURCH.indexOf('연락처'), note = CHURCH.indexOf('비고');
  assert.equal(t.sheet[2][phone], '01077778888');
  assert.equal(t.sheet[2][note], '');
  t.sheet.forEach((row, i) => row.forEach((v, c) => { if (!(i === 2 && [phone, note].includes(c))) assert.equal(v, before[i][c]); }));
  const view = (await t.call('GET', '/member-consent/sign', { token })).data;
  assert.equal(view.me.phone_shared, false);
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body: { answer: 'no', phone: '01077778888', signature: SIGN, confirmed: true, content_sha256: view.consent.content_sha256 } })).status, 201);
  const log = t.db.raw.prepare("SELECT detail FROM member_consent_events WHERE action='phone_changed'").get().detail;
  assert.equal(log, '010-****-8542 → 010-****-8888');
});

test('answers stay hidden from the administrator until the vote closes, then show with signatures', async () => {
  const t = setup(four());
  const opened = (await t.call('POST', t.admin, { body: DRAFT, login: true })).data, token = links(opened);
  const phones = { 가나다: '01011112222', 라마바: '01035018542', 사아자: '01035018542', 차카타: '01044445555' };
  const answer = async (name, value, meeting = false) => t.call('POST', '/member-consent/sign', { token: token[name], body: { answer: value, wants_meeting: meeting, phone: phones[name], signature: SIGN, confirmed: true, content_sha256: opened.consents[0].content_sha256 } });
  await answer('가나다', 'yes');
  const mid = (await t.call('GET', t.admin, { login: true })).data.consents[0];
  assert.equal(mid.answered, 1);
  assert.ok(!/"answer"|"signature"|"result"/.test(JSON.stringify(mid)));
  await answer('라마바', 'yes'); await answer('사아자', 'yes', true); await answer('차카타', 'no');
  const end = (await t.call('GET', t.admin, { login: true })).data.consents[0];
  assert.equal(end.phase, 'closed');
  assert.deepEqual([end.result.yes, end.result.no, end.result.meeting, end.result.passed], [3, 1, 1, true]);
  assert.equal(end.people[0].signature.length, 1);
  assert.equal(end.people[1].phone_shared, true);
});

test('pass rule: half of all members, more yes than no, fewer than one third asking for a meeting', () => {
  assert.equal(consentResult({ total: 8, yes: 4, no: 3, meeting: 0 }).passed, true);
  assert.equal(consentResult({ total: 8, yes: 4, no: 4, meeting: 0 }).passed, false);
  assert.equal(consentResult({ total: 8, yes: 3, no: 0, meeting: 0 }).passed, false);
  assert.equal(consentResult({ total: 23, yes: 11, no: 0, meeting: 0 }).passed, false);
  assert.equal(consentResult({ total: 23, yes: 12, no: 0, meeting: 7 }).passed, true);
  assert.equal(consentResult({ total: 23, yes: 12, no: 0, meeting: 8 }).toMeeting, true);
  assert.equal(consentResult({ total: 8, yes: 8, no: 0, meeting: 3 }).passed, false);
});

test('the period is seven full days after the notice day in Korean time', () => {
  assert.equal(closesAt(new Date('2027-02-10T03:00:00Z'), 7), '2027-02-17T15:00:00.000Z');
  assert.equal(closesAt(new Date('2027-02-10T15:30:00Z'), 7), '2027-02-18T15:00:00.000Z');
  assert.match(validateConsentDraft({ ...DRAFT, days: 6 }, NOW).error, /7일/);
  assert.match(validateConsentDraft({ ...DRAFT, allowed: false }, NOW).error, /회의/);
  assert.match(validateConsentDraft({ ...DRAFT, resolved_on: '2027-02-11' }, NOW).error, /결의한 날/);
});

test('late, cancelled and reissued links are refused', async () => {
  const t = setup(four());
  const first = (await t.call('POST', t.admin, { body: DRAFT, login: true })).data, old = links(first)['가나다'], c = first.consents[0];
  const again = (await t.call('POST', `${t.admin}/${c.id}/reissue`, { body: { person: c.people[0].id }, login: true })).data;
  assert.equal((await t.call('GET', '/member-consent/sign', { token: old })).status, 404);
  const token = links(again)['가나다'], body = { answer: 'yes', phone: '01011112222', signature: SIGN, confirmed: true, content_sha256: c.content_sha256 };
  t.state.now = new Date('2027-02-17T15:00:00Z');
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body })).status, 410);
  assert.equal((await t.call('POST', '/member-consent/sign/phone', { token, body: { phone: '01099998888' } })).status, 410);
  assert.equal((await t.call('GET', '/member-consent/sign', { token })).data.consent.phase, 'closed');
  t.state.now = NOW;
  await t.call('POST', `${t.admin}/${c.id}/cancel`, { body: { reason: '안건 수정' }, login: true });
  assert.equal((await t.call('POST', '/member-consent/sign', { token, body })).data.code, 'CONSENT_CLOSED');
});

test('an account linked through the personal link edits only its own contact; others are not linked', async () => {
  const t = setup(four()), me = '/member-consent/me/ekodichurch';
  const made = (await t.call('POST', `${t.admin}/contact-link`, { body: { key: 'id:M3' }, login: true })).data, token = made.link.split('#')[1];
  t.state.email = 'member@example.com';
  assert.equal((await t.call('GET', me, { login: true })).data.linked, false);
  assert.equal((await t.call('POST', `${me}/phone`, { login: true, body: { phone: '01012121212' } })).data.linked, false);
  assert.equal(t.sheet[3][4], '01035018542');
  assert.equal((await t.call('POST', '/member-consent/sign/account', { token, login: true, body: {} })).status, 200);
  assert.equal((await t.call('GET', me, { login: true })).data.me.name, '사아자');
  await t.call('POST', `${me}/phone`, { login: true, body: { phone: '01012121212' } });
  assert.deepEqual(t.sheet.slice(1).map(r => r[4]), ['01011112222', '01035018542', '01012121212', '01044445555']);
  const other = (await t.call('POST', `${t.admin}/contact-link`, { body: { key: 'id:M1' }, login: true })).data.link.split('#')[1];
  assert.equal((await t.call('POST', '/member-consent/sign/account', { token: other, login: true, body: {} })).data.code, 'ACCOUNT_IN_USE');
  assert.equal((await t.call('GET', me)).status, 401);
});

test('only site administrators manage consents, and the mission needs five members', async () => {
  const t = setup(four(), { role: 'member' });
  assert.equal((await t.call('GET', t.admin, { login: true })).status, 403);
  assert.equal((await t.call('GET', t.admin)).status, 401);
  const H = ['이름', '구분', '상태', '가입일', '연락처', '이메일', '소속', '역할', '비고'], row = (n, mail = '') => [n, '정회원', '활동', '2027-01-03', '', mail, '', '', ''];
  const m = setup([H, row('가', 'a@example.com'), row('나'), row('다'), row('라')], { org: 'ekodimission' });
  assert.equal((await m.call('POST', m.admin, { body: DRAFT, login: true })).data.code, 'NOT_ENOUGH_MEMBERS');
  m.sheet.push(row('마'), row('가'));
  assert.equal((await m.call('POST', m.admin, { body: DRAFT, login: true })).data.code, 'DUPLICATE_MEMBERS');
  m.sheet.pop();
  const token = links((await m.call('POST', m.admin, { body: DRAFT, login: true })).data)['나'];
  const view = (await m.call('GET', '/member-consent/sign', { token })).data;
  assert.equal((await m.call('POST', '/member-consent/sign', { token, body: { answer: 'yes', phone: '01012345678', signature: SIGN, confirmed: true, content_sha256: view.consent.content_sha256 } })).data.code, 'PHONE_NOT_REGISTERED');
  await m.call('POST', '/member-consent/sign/phone', { token, body: { phone: '01012345678' } });
  assert.deepEqual(m.sheet[2].slice(0, 9), ['나', '정회원', '활동', '2027-01-03', '01012345678', '', '', '', '']);
  assert.equal(m.sheet[0][9], '생년월일'); // 머리줄에 없던 새 열은 오른쪽 끝에 더하고 기존 칸은 그대로 둔다
  // 관리자가 회원명부에 적어 둔 이메일과 같은 계정은 바로 본인 정보를 연다.
  m.state.email = 'a@example.com';
  const mine = (await m.call('GET', '/member-consent/me/ekodimission', { login: true })).data;
  assert.equal(mine.me.name, '가');
  assert.equal(mine.open.length, 1);
});

test('church voters are baptized members of 18 or older', () => {
  const rows = [['성인', '2008-11-17', '세례교인(입교인)', '재적'], ['미성년', '2010-01-01', '세례교인(입교인)', '재적'], ['원입', '1990-01-01', '원입교인', '재적'], ['이명', '1990-01-01', '세례교인(입교인)', '이명']]
    .map(([이름, 생년월일, 신급, 상태], i) => ({ values: { 이름, 생년월일, 신급, 상태, 연락처: '', 교인번호: `M${i}` } }));
  const r = votersFromRoster('ekodichurch', rows, '2027-01-03');
  assert.deepEqual(r.voters.map(v => v.name), ['성인']);
  assert.equal(r.excluded.length, 3);
  assert.equal(memberPhone('+86 138 0013 8000'), '+8613800138000');
  assert.equal(memberPhone('0611234567'), '');
  assert.equal(maskPhone('01035018542'), '010-****-8542');
  assert.equal(validSignature([[[1, 1]]]), null);
});

test('pages, menus and assets are connected for both sites', () => {
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  for (const site of ['ekodichurch', 'ekodimission']) {
    for (const [path, attr, script] of [[`/${site}/consent`, `data-member-consent="${site}"`, 'member-consent-ui.js'], [`/${site}/roster/consents`, `data-member-consent-admin="${site}"`, 'member-consent-admin-ui.js']]) {
      assert.equal(isLedgerRosterPath(path), true);
    }
  }
  assert.equal(isLedgerRosterPath('/cgma/consent'), false);
  for (const f of ['member-consent-ui.js', 'member-consent-admin-ui.js']) { assert.ok(read('scripts/build.mjs').includes(`'${f}'`)); assert.ok(read('site-worker.js').includes(`'/${f}'`)); assert.ok(!read(f).includes('innerHTML')); }
  assert.ok(read('google-drive-storage-control.js').includes('handleMemberConsent('));
  assert.ok(read('shell/site-mypage.js').includes("'ekodi-church':'/ekodichurch/consent'"));
});
test('served pages carry the right mount point', async () => {
  const html = await publicAccountingNoticePage('/ekodichurch/consent').text();
  assert.ok(html.includes('data-member-consent="ekodichurch"') && html.includes('member-consent-ui.js') && html.includes('noindex'));
  const admin = await publicAccountingNoticePage('/ekodimission/roster/consents', '?embed=my').text();
  assert.ok(admin.includes('data-member-consent-admin="ekodimission"') && admin.includes('data-ekodi-embed="my"'));
  const roster = await publicAccountingNoticePage('/ekodichurch/roster').text();
  assert.ok(roster.includes('data-sheet-ledger-admin="roster/ekodichurch"'));
});
