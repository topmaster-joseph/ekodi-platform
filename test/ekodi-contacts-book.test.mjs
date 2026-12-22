import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import {
  lunarToSolar, solarToLunar, nextOccurrence, upcomingEvents, normalizeEntry, normalizeEvent,
  googlePersonToEntry, entryToGooglePerson, ensureContactsSchema, syncOwner, runContactsSchedule, reminderStages, loadEntries,
} from '../ekodi-contacts.js';
import { encryptMailCredential } from '../mail-credential-vault.js';
import { scopesForCapability, GOOGLE_CONTACTS_SCOPE, emailFromGoogleIdToken } from '../mail-google-adapter.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, args = []) => ({
    sql, args,
    bind: (...v) => st(sql, v),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { raw: db, prepare: sql => st(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
const day = (y, m, d) => ({ y, m, d });

test('lunar dates convert with the Korean (dangi) calendar', () => {
  // 2026 설날 = 양력 2026-02-17, 2026 추석(음 8/15) = 2026-09-25
  assert.equal(new Date(lunarToSolar(2026, 1, 1)).toISOString().slice(0, 10), '2026-02-17');
  assert.equal(new Date(lunarToSolar(2026, 8, 15)).toISOString().slice(0, 10), '2026-09-25');
  // 2025 윤6월 1일 = 2025-07-25, 평 6월 1일 = 2025-06-25
  assert.equal(new Date(lunarToSolar(2025, 6, 1, true)).toISOString().slice(0, 10), '2025-07-25');
  assert.equal(new Date(lunarToSolar(2025, 6, 1, false)).toISOString().slice(0, 10), '2025-06-25');
  const back = solarToLunar(Date.UTC(2026, 8, 25));
  assert.deepEqual([back.month, back.day, back.leap], [8, 15, false]);
});

test('next occurrence: solar, Feb 29, lunar across the year boundary, years counted', () => {
  const today = day(2026, 12, 11);
  assert.deepEqual(nextOccurrence({ calendar: 'solar', month: 12, day: 11, year: 1977 }, today), { date: '2026-12-11', daysLeft: 0, years: 49, calendar: 'solar' });
  assert.equal(nextOccurrence({ calendar: 'solar', month: 10, day: 19 }, today).date, '2027-10-19');
  assert.equal(nextOccurrence({ calendar: 'solar', month: 2, day: 29 }, today).date, '2027-02-28');
  // 음력 1월 1일 → 다음은 2027 설날(한국 2027-02-07, 중국력 02-06과 다름)
  const seol = nextOccurrence({ calendar: 'lunar', month: 1, day: 1, year: 2000 }, today);
  assert.equal(seol.date, '2027-02-07'); assert.equal(seol.years, 27); assert.equal(seol.calendar, 'lunar');
  // 아직 오지 않은 올해 음력 기념일(2026-12-11 = 음 11/3) → 음 11/5 는 D-2
  const lunarSoon = nextOccurrence({ calendar: 'lunar', month: 11, day: 5 }, today);
  assert.equal(lunarSoon.daysLeft, 2);
});

test('upcoming list sorts by D-day and reminder stages fire on the day and on D-remind', () => {
  const entries = [
    { id: 'a', name: '박은희', events: [{ id: 'e1', kind: 'anniversary', calendar: 'solar', month: 12, day: 14, remindDays: 3 }] },
    { id: 'b', name: '김철수', events: [{ id: 'e2', kind: 'birthday', calendar: 'solar', month: 12, day: 11, remindDays: 3 }] },
    { id: 'c', name: '멀리', events: [{ id: 'e3', kind: 'other', calendar: 'solar', month: 6, day: 1, remindDays: 3 }] },
  ];
  const list = upcomingEvents(entries, { days: 30, today: day(2026, 12, 11) });
  assert.deepEqual(list.map(i => [i.name, i.daysLeft]), [['김철수', 0], ['박은희', 3]]);
  assert.deepEqual(reminderStages(list[0]), ['today']);
  assert.deepEqual(reminderStages(list[1]), ['d-3']);
});

test('input is normalized and invalid dates are dropped', () => {
  assert.equal(normalizeEntry({ name: '  ' }), null);
  assert.equal(normalizeEvent({ month: 13, day: 1 }), null);
  assert.equal(normalizeEvent({ calendar: 'solar', month: 2, day: 32 }), null);
  const e = normalizeEntry({ name: '홍길동', emails: [{ value: 'bad' }, { value: 'a@b.kr' }], events: [{ kind: 'birthday', calendar: 'lunar', month: 3, day: 30, leap: 1 }, { month: 0 }] });
  assert.deepEqual(e.emails, [{ value: 'a@b.kr', label: '' }]);
  assert.equal(e.events.length, 1); assert.equal(e.events[0].leap, true); assert.equal(e.events[0].remindDays, 3);
});

test('Google person ↔ EKODI entry keeps solar birthday, anniversary and lunar events', () => {
  const entry = normalizeEntry({ name: '박은희', phones: [{ value: '010-0000-0000', label: 'mobile' }], memo: '메모', events: [
    { kind: 'birthday', calendar: 'solar', month: 5, day: 3, year: 1980 },
    { kind: 'anniversary', calendar: 'solar', month: 4, day: 20, year: 2005 },
    { kind: 'birthday', calendar: 'lunar', month: 8, day: 15 },
    { kind: 'memorial', calendar: 'lunar', month: 2, day: 10, label: '아버지 기일' },
  ] });
  const person = entryToGooglePerson(entry);
  assert.deepEqual(person.birthdays, [{ date: { month: 5, day: 3, year: 1980 } }]);
  assert.deepEqual(person.events.map(e => e.type), ['anniversary', '음력 생일', '음력 아버지 기일']);
  const back = googlePersonToEntry({ ...person, names: [{ displayName: '박은희' }] });
  assert.deepEqual(back.events.map(e => [e.kind, e.calendar, e.month, e.day, e.label]), [
    ['birthday', 'solar', 5, 3, ''], ['anniversary', 'solar', 4, 20, ''], ['birthday', 'lunar', 8, 15, ''], ['memorial', 'lunar', 2, 10, '아버지 기일'],
  ]);
});

test('contacts consent reuses the EKODI Mail Google client with only the contacts scope added', () => {
  assert.ok(scopesForCapability('contacts').includes(GOOGLE_CONTACTS_SCOPE));
  assert.ok(!scopesForCapability('contacts').some(s => s.includes('gmail')));
  const payload = Buffer.from(JSON.stringify({ email: 'Topmaster.Joseph@gmail.com', email_verified: true })).toString('base64url');
  assert.equal(emailFromGoogleIdToken(`x.${payload}.y`), 'topmaster.joseph@gmail.com');
  const control = read('mail-control.js');
  assert.match(control, /\['read','send','read_send','contacts'\]/);
  assert.match(control, /if\(capability!=='contacts'\)await env\.DB\.prepare\("UPDATE mail_accounts SET connection_status='pending_oauth'/);
  assert.match(control, /stateRow\.capability==='contacts'&&!hasGoogleContactsScope\(scopes\)/);
  assert.match(control, /new URL\('https:\/\/ekodi\.kr\/mail\/contacts\/'\)/); // 2026-12-23 주소록 경로 이동
  assert.match(control, /if\(back!=='contacts'\)return callbackHtml\(message,ok\)/);
  const api = read('api-worker.js');
  assert.match(api, /handleContacts\(request, env\)/);
  assert.match(api, /runContactsSchedule\(env\)/);
});

async function seededEnv() {
  const DB = d1();
  DB.raw.exec(`CREATE TABLE mail_accounts (id INTEGER PRIMARY KEY, owner_type TEXT, owner_key TEXT, provider TEXT, email_address TEXT, connection_status TEXT, enabled INTEGER DEFAULT 1, last_error TEXT DEFAULT '', updated_at TEXT);
    CREATE TABLE mail_credentials (id TEXT, account_id INTEGER UNIQUE, provider TEXT, credential_ciphertext TEXT, credential_iv TEXT, scopes TEXT, token_type TEXT, created_at TEXT, updated_at TEXT, last_refreshed_at TEXT);`);
  const env = { DB, MAIL_CREDENTIAL_KEY: 'test-key-not-production', MAIL_GOOGLE_CLIENT_ID: 'cid', MAIL_GOOGLE_CLIENT_SECRET: 'GOCSPX-test', OPERATOR_PUSH_EMAILS: 'topmaster.joseph@gmail.com' };
  const enc = await encryptMailCredential(env, { refreshToken: 'rt' });
  DB.raw.prepare("INSERT INTO mail_accounts (id,owner_type,owner_key,provider,email_address,connection_status) VALUES (7,'person','u1','gmail','topmaster.joseph@gmail.com','connected')").run();
  DB.raw.prepare('INSERT INTO mail_credentials (id,account_id,provider,credential_ciphertext,credential_iv,scopes) VALUES (?,?,?,?,?,?)').run('c1', 7, 'gmail', enc.ciphertext, enc.iv, `openid email ${GOOGLE_CONTACTS_SCOPE}`);
  await ensureContactsSchema(DB);
  DB.raw.prepare("INSERT INTO contacts_book_owners (owner_key,email,person_keys,google_account_id,updated_at) VALUES ('u1','topmaster.joseph@gmail.com','[\"u1\"]',7,'2026-12-11T00:00:00Z')").run();
  return env;
}

test('two-way sync: pull Google contacts, keep local edits, push creates/updates/deletes', async t => {
  const env = await seededEnv();
  const calls = [];
  const remote = [
    { resourceName: 'people/c1', etag: 'e1', names: [{ displayName: '박은희' }], events: [{ type: 'anniversary', date: { month: 4, day: 20, year: 2005 } }] },
    { resourceName: 'people/c2', etag: 'e2', names: [{ displayName: '지울사람' }] },
  ];
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const u = String(url); calls.push([init.method || 'GET', u.replace('https://people.googleapis.com/v1', '')]);
    const ok = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.startsWith('https://oauth2.googleapis.com/token')) return ok({ access_token: 'at' });
    if (u.includes('/people/me/connections')) {
      if (u.includes('syncToken=tok1')) return ok({ connections: [{ resourceName: 'people/c2', metadata: { deleted: true } }], nextSyncToken: 'tok2' });
      return ok({ connections: remote, nextSyncToken: 'tok1' });
    }
    if (u.includes('people:createContact')) return ok({ resourceName: 'people/new1', etag: 'n1' });
    if (u.includes(':updateContact')) return ok({ resourceName: 'people/c1', etag: 'e1b' });
    if (u.includes(':deleteContact')) return ok({});
    return new Response('{}', { status: 404 });
  });
  const owner = () => env.DB.prepare("SELECT * FROM contacts_book_owners WHERE owner_key='u1'").first();
  let r = await syncOwner(env, await owner());
  assert.equal(r.ok, true); assert.equal(r.pulled, 2); assert.equal(r.complete, true);
  let entries = await loadEntries(env.DB, ['u1']);
  assert.deepEqual(entries.map(e => e.name).sort(), ['박은희', '지울사람']);
  // 로컬 수정 + 새 연락처
  env.DB.raw.prepare("UPDATE contacts_book_entries SET name='박은희(아내)', local_dirty=1 WHERE google_resource_name='people/c1'").run();
  env.DB.raw.prepare("INSERT INTO contacts_book_entries (id,owner_key,name,local_dirty,created_at,updated_at) VALUES ('11111111-1111-1111-1111-111111111111','u1','새친구',1,'x','x')").run();
  r = await syncOwner(env, await owner());
  assert.equal(r.removed, 1, 'Google deletion of an unedited contact removes it locally');
  assert.equal(r.created, 1); assert.equal(r.updated, 1);
  entries = await loadEntries(env.DB, ['u1']);
  assert.deepEqual(entries.map(e => e.name).sort(), ['박은희(아내)', '새친구']);
  assert.ok(entries.every(e => !e.google.pending));
  assert.equal(env.DB.raw.prepare("SELECT sync_token FROM contacts_book_links WHERE owner_key='u1' AND account_id=7").get().sync_token, 'tok2');
  const update = calls.find(c => c[1].includes(':updateContact'));
  assert.match(update[1], /updatePersonFields=names,emailAddresses,phoneNumbers,organizations,birthdays,events,biographies,addresses/);
  // 로컬 삭제는 Google 에서도 삭제
  env.DB.raw.prepare("UPDATE contacts_book_entries SET deleted=1, local_dirty=1 WHERE name='새친구'").run();
  r = await syncOwner(env, await owner());
  assert.equal(r.deleted, 1);
  assert.ok(calls.some(c => c[0] === 'DELETE' && c[1] === '/people/new1:deleteContact'));
});

test('daily 08:00 KST reminder pushes once per event occurrence to the operator phone', async () => {
  const env = await seededEnv();
  env.DB.raw.prepare("INSERT INTO contacts_book_entries (id,owner_key,name,created_at,updated_at) VALUES ('a','u1','박은희','x','x')").run();
  env.DB.raw.prepare("INSERT INTO contacts_book_events (id,entry_id,kind,calendar,month,day,year,remind_days,created_at) VALUES ('ev','a','anniversary','solar',12,14,2005,3,'x')").run();
  const sent = [];
  const push = async (_env, msg) => { sent.push(msg); return { ok: true }; };
  const at = new Date('2026-12-10T23:03:00Z'); // 2026-12-11 08:03 KST, 기념일 D-3
  env.DB.raw.prepare("UPDATE contacts_book_owners SET last_pull_at=?", ).run(at.toISOString());
  await runContactsSchedule(env, { now: at, push });
  await runContactsSchedule(env, { now: at, push });
  assert.equal(sent.length, 1);
  assert.match(sent[0].body, /박은희 결혼기념일 21주년 D-3/);
  assert.equal(sent[0].targetPath, '/mail/contacts/#upcoming');
  assert.equal(sent[0].operatorEmail, 'topmaster.joseph@gmail.com');
  const noon = new Date('2026-12-11T03:03:00Z');
  await runContactsSchedule(env, { now: noon, push });
  assert.equal(sent.length, 1, 'no reminder outside the 08:00 slot');
});

test('contacts page paints its own dark colors so phone dark modes keep text readable', () => {
  const html = read('my/contacts/index.html');
  const css = read('my/contacts/styles.css');
  assert.match(html, /<meta name="color-scheme" content="light dark">/);
  assert.match(html, /data-ekodi-feature="contacts-book"/);
  assert.match(html, /contacts\/styles\.css\?v=20261223-mail-hub-2/);
  assert.match(css, /@media \(prefers-color-scheme:dark\)\{\s*html:has\(body\[data-ekodi-feature="contacts-book"\]\)\{background:#0f1512!important;color-scheme:dark\}/);
  assert.match(css, /\.ct-tabs button\{background:#16211b!important;color:#e9f1eb!important/);
});

test('contacts page lets the operator register the Google client secret in place when it is missing', () => {
  const html = read('my/contacts/index.html');
  const app = read('my/contacts/app.js');
  assert.match(html, /id="gSetup" class="ct-setup" hidden/);
  assert.match(html, /people\.googleapis\.com\?project=ekodi-platform/);
  assert.match(app, /api\('\/api\/mail\/control\/google-oauth-setup',\{method:'POST',body:JSON\.stringify\(\{secret:v\}\)\}\)/);
  assert.match(app, /error\.code==='MAIL_GOOGLE_NOT_CONFIGURED'/);
  assert.match(read('ekodi-contacts.js'), /me: actor\.email/);
});

test('contacts page shows the signed-in account and guides a non-operator login to switch accounts', () => {
  const app = read('my/contacts/app.js');
  assert.match(app, /error\.code==='OPERATOR_ONLY'/);
  assert.match(app, /select_account=1/);
  assert.match(app, /\$\('mhubMe'\)\.textContent=state\.me/); // 로그인 계정은 공통 머리글 한 곳에만
  assert.doesNotMatch(app + read('my/contacts/index.html'), /whoami/);
  assert.match(app, /MAIL_GOOGLE_NOT_CONFIGURED:'Google 연결 열쇠 미등록/);
});

test('choosing an account in the select box only selects it; linking is an explicit button (accounts no longer get mixed)', () => {
  const app = read('my/contacts/app.js');
  assert.match(app, /\$\('googleAccount'\)\.addEventListener\('change',renderGoogle\)/);
  assert.match(app, /\$\('linkGoogle'\)\.addEventListener\('click'/);
});

test('a stored Google secret that the current key cannot open is reported as not configured', async () => {
  const { saveGoogleSecret, storedGoogleSecretStatus } = await import('../mail-google-secret-store.js');
  const DB = d1();
  const oldKeyEnv = { DB, MAIL_CREDENTIAL_KEY: 'old-key-before-rotation' };
  await saveGoogleSecret(oldKeyEnv, 'GOCSPX-abcdefghijklmnopqrstuvwxyz12', 'topmaster.joseph@gmail.com');
  assert.equal((await storedGoogleSecretStatus(oldKeyEnv)).configured, true);
  const rotated = await storedGoogleSecretStatus({ DB, MAIL_CREDENTIAL_KEY: 'new-key-after-rotation' });
  assert.equal(rotated.configured, false);
  assert.equal(rotated.source, 'stored-unreadable');
  assert.match(read('my/contacts/app.js'), /d\.source==='stored-unreadable'/);
});

test('overlapping syncs for the same person do not collide on the same Google contact', async t => {
  const env = await seededEnv();
  let release; const gate = new Promise(r => { release = r; });
  t.mock.method(globalThis, 'fetch', async (url) => {
    const u = String(url);
    const ok = body => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.startsWith('https://oauth2.googleapis.com/token')) return ok({ access_token: 'at' });
    if (u.includes('/people/me/connections')) { await gate; return ok({ connections: [{ resourceName: 'people/c9', etag: 'e', names: [{ displayName: '같은사람' }] }], nextSyncToken: 't' }); }
    return ok({});
  });
  const owner = await env.DB.prepare("SELECT * FROM contacts_book_owners WHERE owner_key='u1'").first();
  const first = syncOwner(env, owner);
  await new Promise(r => setTimeout(r, 20));
  const second = await syncOwner(env, owner);
  assert.equal(second.busy, true, 'second sync waits instead of racing');
  release();
  const r = await first;
  assert.equal(r.pulled, 1);
  // 잠금이 풀린 뒤 다시 돌려도 같은 연락처를 새로 만들지 않고 갱신한다.
  const again = await syncOwner(env, { ...owner, sync_token: null });
  assert.equal(again.busy, undefined);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM contacts_book_entries WHERE google_resource_name='people/c9'").get().n, 1);
  assert.match(read('my/contacts/app.js'), /if\(r\.busy\)/);
});

test('group is the first word of the name and editing the group rewrites the name prefix', async () => {
  const { nameGroup, withNameGroup } = await import('../ekodi-contacts.js');
  assert.equal(nameGroup('가족.조카.김현준.카츠림.큐티'), '가족');
  assert.equal(nameGroup('가족조카.황수빈.황이주'), '가족조카');
  assert.equal(nameGroup('홍길동'), '');
  assert.equal(withNameGroup('가족조카.황수빈.황이주', '가족'), '가족.황수빈.황이주');
  assert.equal(withNameGroup('홍길동', '교회'), '교회.홍길동');
  assert.equal(withNameGroup('교회.홍길동', ''), '홍길동');
  assert.equal(normalizeEntry({ name: '가족조카.황수빈', group: '가족' }).name, '가족.황수빈');
  assert.equal(normalizeEntry({ name: '로뎀.박성관목사' }).group, '로뎀');
  assert.equal(googlePersonToEntry({ names: [{ displayName: '로뎀.박성관목사.고양순' }] }).group, '로뎀');
});

test('renaming a group previews, then renames every name prefix and queues Google updates', async () => {
  const { renameGroup } = await import('../ekodi-contacts.js');
  const env = await seededEnv();
  const ins = env.DB.raw.prepare("INSERT INTO contacts_book_entries (id,owner_key,name,group_label,google_resource_name,created_at,updated_at) VALUES (?,?,?,?,?,'x','x')");
  ins.run('a', 'u1', '가족조카.황수빈', '가족조카', 'people/a');
  ins.run('b', 'u1', '가족조카.황이주', '가족조카', null);
  ins.run('c', 'u1', '교회.홍길동', '교회', 'people/c');
  const preview = await renameGroup(env.DB, ['u1'], '가족조카', '가족');
  assert.equal(preview.count, 2); assert.equal(preview.applied, undefined);
  assert.deepEqual(preview.samples[0], { before: '가족조카.황수빈', after: '가족.황수빈' });
  assert.equal(env.DB.raw.prepare("SELECT name FROM contacts_book_entries WHERE id='a'").get().name, '가족조카.황수빈', 'preview changes nothing');
  await renameGroup(env.DB, ['u1'], '가족조카', '가족', { apply: true, linked: true });
  const rows = env.DB.raw.prepare("SELECT id,name,group_label,local_dirty FROM contacts_book_entries ORDER BY id").all().map(r => ({ ...r }));
  assert.deepEqual(rows, [
    { id: 'a', name: '가족.황수빈', group_label: '가족', local_dirty: 1 },
    { id: 'b', name: '가족.황이주', group_label: '가족', local_dirty: 1 },
    { id: 'c', name: '교회.홍길동', group_label: '교회', local_dirty: 0 },
  ]);
});

test('care notes: targets by group, days since last contact, prayer kept separate, Sunday push once', async () => {
  const { setCareTargets, careTargets, careDueList } = await import('../ekodi-contacts.js');
  const env = await seededEnv();
  const ins = env.DB.raw.prepare("INSERT INTO contacts_book_entries (id,owner_key,name,group_label,phones,created_at,updated_at) VALUES (?,?,?,?,?,'x','x')");
  const A = '11111111-1111-1111-1111-11111111111a', B = '11111111-1111-1111-1111-11111111111b', C = '11111111-1111-1111-1111-11111111111c';
  ins.run(A, 'u1', '교회.김성도', '교회', '[{"value":"010-1"}]');
  ins.run(B, 'u1', '교회.이성도', '교회', '[]');
  ins.run(C, 'u1', '가족.박조카', '가족', '[]');
  assert.equal(await setCareTargets(env.DB, 'u1', ['u1'], { group: '교회', on: true }), 2);
  const note = env.DB.raw.prepare("INSERT INTO contacts_book_care_notes (id,entry_id,owner_key,kind,note,happened_on,created_at) VALUES (?,?,?,?,?,?,'x')");
  note.run('n1', A, 'u1', 'visit', '', '2026-12-01', );
  note.run('n2', A, 'u1', 'prayer', '어머니 건강', '2026-12-05');
  note.run('n3', B, 'u1', 'call', '', '2026-08-01');
  const now = new Date('2026-12-12T23:03:00Z'); // 2026-12-13(일) 08:03 KST
  const targets = await careTargets(env.DB, ['u1'], { now });
  assert.deepEqual(targets.map(t => [t.name, t.daysSince, t.lastKind]), [['교회.이성도', 134, '전화'], ['교회.김성도', 12, '심방']]);
  assert.equal(targets[1].prayer, '어머니 건강');
  assert.deepEqual(careDueList(targets, 90).map(t => t.name), ['교회.이성도']);
  const sent = [];
  const push = async (_e, m) => { sent.push(m); return { ok: true }; };
  env.DB.raw.prepare('UPDATE contacts_book_owners SET last_pull_at=?').run(now.toISOString());
  await runContactsSchedule(env, { now, push });
  await runContactsSchedule(env, { now, push });
  const care = sent.filter(m => m.targetPath === '/mail/contacts/#care');
  assert.equal(care.length, 1);
  assert.match(care[0].title, /이번 주 연락할 분 1명/);
  assert.match(care[0].body, /교회\.이성도\(134일\)/);
  const html = read('my/contacts/index.html');
  assert.match(html, /data-tab="care"/);
  assert.match(html, /id="renamePreview"/);
  assert.match(read('my/contacts/app.js'), /\/api\/contacts\/groups\/rename/);
});

test('light mode paints its own paper so the shared navy workspace shell cannot hide the text', () => {
  const css = read('my/contacts/styles.css');
  const light = css.indexOf('html:has(body[data-ekodi-feature="contacts-book"]){background:#f3f6fb!important;color-scheme:light}');
  const dark = css.indexOf('@media (prefers-color-scheme:dark)');
  assert.ok(light > 0 && dark > light, 'light paint comes before the dark override');
  assert.match(css, /body\.my-subpage\[data-ekodi-feature="contacts-book"\]\{background:#f3f6fb!important;color:#172033!important\}/);
});

test('blessing drafts address people by name and title from the dotted contact name', async () => {
  const { addressee, blessingDraft, smsHref } = await import('../my/contacts/blessing.js');
  assert.equal(addressee('로뎀.박성관목사.고양순'), '박성관 목사님');
  assert.equal(addressee('가족.조카.김현준.카츠림.큐티'), '김현준님');
  assert.equal(addressee('가족조카.황수빈.황이주'), '황수빈님');
  assert.equal(addressee('홍길동'), '홍길동님');
  const b = blessingDraft({ name: '가족조카.황수빈.황이주', kind: 'birthday', title: '생일', years: 25 }, { signature: '에코디교회 정찬균 목사' });
  assert.match(b, /^황수빈님, 만 25세 생일을 진심으로 축하드립니다\./);
  assert.match(b, /\(민수기 6:24\)/);
  assert.match(b, /- 에코디교회 정찬균 목사$/);
  const m = blessingDraft({ name: '교회.이성도', kind: 'memorial', title: '아버지 기일(음력)' });
  assert.match(m, /아버지 기일을 맞아/);
  assert.doesNotMatch(m, /축하/);
  assert.notEqual(blessingDraft({ name: 'a.김하나', kind: 'anniversary', years: 21 }, { variant: 0 }), blessingDraft({ name: 'a.김하나', kind: 'anniversary', years: 21 }, { variant: 1 }));
  assert.equal(smsHref('010-1234-5678', '축복 합니다'), 'sms:01012345678?&body=%EC%B6%95%EB%B3%B5%20%ED%95%A9%EB%8B%88%EB%8B%A4');
  assert.equal(smsHref('', 'x'), '');
  const app = read('my/contacts/app.js');
  assert.match(app, /data-bless=/);
  assert.match(app, /kind:'text'/);
});

test('editor dialogs paint their own light and dark colors and keep checkboxes small', () => {
  const css = read('my/contacts/styles.css');
  assert.match(css, /\.ct-editor\{background:#fff;color:#172033;color-scheme:light\}/);
  assert.match(css, /\.ct-editor\{background:#16211b;color:#e9f1eb;color-scheme:dark\}/);
  assert.match(css, /\.ct-editor input\[type=checkbox\],\.ct-main input\[type=checkbox\]\{width:auto/);
});

test('bulk name replace previews every match, then changes all or only the chosen ones', async () => {
  const { replaceNames, replaceInName } = await import('../ekodi-contacts.js');
  assert.equal(replaceInName('중.국가약', '중.국', '중국.'), '중국.가약');
  assert.equal(replaceInName('중.국강나라선교사', '중.국', '중국'), '중국강나라선교사');
  const env = await seededEnv();
  const ins = env.DB.raw.prepare("INSERT INTO contacts_book_entries (id,owner_key,name,group_label,google_resource_name,created_at,updated_at) VALUES (?,?,?,?,?,'x','x')");
  ins.run('a', 'u1', '중.국가약', '중', 'people/a');
  ins.run('b', 'u1', '중.국경나', '중', null);
  ins.run('c', 'u1', '중.국고봉성', '중', null);
  ins.run('d', 'u1', '교회.홍길동', '교회', null);
  const preview = await replaceNames(env.DB, ['u1'], '중.국', '중국.');
  assert.equal(preview.count, 3);
  assert.deepEqual(preview.matches.map(m => m.after), ['중국.가약', '중국.경나', '중국.고봉성']);
  assert.equal(env.DB.raw.prepare("SELECT name FROM contacts_book_entries WHERE id='a'").get().name, '중.국가약', 'preview changes nothing');
  const one = await replaceNames(env.DB, ['u1'], '중.국', '중국.', { apply: true, ids: ['a'] });
  assert.equal(one.count, 1);
  assert.deepEqual({ ...env.DB.raw.prepare("SELECT name,group_label,local_dirty FROM contacts_book_entries WHERE id='a'").get() }, { name: '중국.가약', group_label: '중국', local_dirty: 1 });
  assert.equal(env.DB.raw.prepare("SELECT name FROM contacts_book_entries WHERE id='b'").get().name, '중.국경나', 'unchosen rows stay');
  const rest = await replaceNames(env.DB, ['u1'], '중.국', '중국.', { apply: true });
  assert.equal(rest.count, 2);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM contacts_book_entries WHERE group_label='중국'").get().n, 3);
  assert.equal((await replaceNames(env.DB, ['u1'], '  ', 'x')).ok, false);
  const html = read('my/contacts/index.html');
  assert.match(html, /data-tab="upcoming" aria-selected="true">기념일<\/button>/);
  assert.match(html, /id="replSearch"/);
  const app = read('my/contacts/app.js');
  assert.match(app, /<li data-entry=/);
  assert.match(app, /\/api\/contacts\/names\/replace/);
  assert.match(app, /data-repl-one=/);
});

test('contact list shows the latest call/text date next to the name and records taps on the phone number', () => {
  const server = read('ekodi-contacts.js');
  assert.match(server, /kind<>'prayer' ORDER BY happened_on DESC, created_at DESC LIMIT 20000/);
  assert.match(server, /const LAST_LABELS = Object\.freeze\(\{ call: '통화', text: '문자'/);
  assert.match(server, /e\.lastContact = last\.get\(e\.id\) \|\| null/);
  const app = read('my/contacts/app.js');
  assert.match(app, /최근 \$\{esc\(shortDay\(e\.lastContact\.on\)\)\}\(\$\{esc\(e\.lastContact\.label\)\}\)/);
  assert.match(app, /recordTouch\(ev\.target\.closest\('li\[data-entry\]'\)\?\.dataset\.entry,'call'\)/);
});

test('anniversary list includes the past 7 days as D+n and drafts keep a fixed footer across variants', async () => {
  const entries = [{ id: 'a', name: '교회.김성도', events: [
    { id: 'e1', kind: 'birthday', calendar: 'solar', month: 12, day: 9 },   // 3일 지남
    { id: 'e2', kind: 'birthday', calendar: 'solar', month: 12, day: 1 },   // 11일 지남 → 제외(내년은 기간 밖)
    { id: 'e3', kind: 'anniversary', calendar: 'solar', month: 12, day: 20 },
  ] }];
  const list = upcomingEvents(entries, { days: 30, today: day(2026, 12, 12), pastDays: 7 });
  assert.deepEqual(list.map(i => [i.eventId, i.daysLeft, i.date]), [['e1', -3, '2026-12-09'], ['e3', 8, '2026-12-20']]);
  assert.deepEqual(upcomingEvents(entries, { days: 30, today: day(2026, 12, 12) }).map(i => i.eventId), ['e3'], 'reminders keep looking forward only');
  const { blessingDraft, SIGNATURE_SUGGESTIONS, FOOTER_SUGGESTIONS } = await import('../my/contacts/blessing.js');
  const ev = { name: 'a.김하나', kind: 'birthday', years: 30 };
  const footer = '에코디교회 https://ekodi.kr/church';
  const drafts = [0, 1, 2].map(variant => blessingDraft(ev, { variant, signature: '정찬균 목사 드림', footer }));
  for (const d of drafts) assert.match(d, /- 정찬균 목사 드림\n에코디교회 https:\/\/ekodi\.kr\/church$/);
  assert.notEqual(drafts[0], drafts[1], 'the body changes but the footer stays');
  assert.ok(SIGNATURE_SUGGESTIONS.length >= 3 && FOOTER_SUGGESTIONS.some(f => f.includes('https://ekodi.kr')));
});

test('greeting history is keyed by contact, kind and date so it survives event id changes; prefs are shared across devices', async () => {
  const { ensureContactsSchema, loadPrefs, greetingKey } = await import('../ekodi-contacts.js');
  const env = await seededEnv();
  await ensureContactsSchema(env.DB);
  env.DB.raw.prepare("INSERT INTO contacts_book_greetings (id,owner_key,entry_id,kind,occurrence,channel,message,sent_at) VALUES ('g1','u1','a','birthday','2026-12-09','sms','축하','2026-12-12T01:00:00Z')").run();
  assert.equal(greetingKey('a', 'birthday', '2026-12-09'), 'a|birthday|2026-12-09');
  env.DB.raw.prepare("INSERT INTO contacts_book_prefs (owner_key,signature,footer,updated_at) VALUES ('u1','정찬균 목사 드림','에코디 https://ekodi.kr','2026-12-12')").run();
  assert.deepEqual(await loadPrefs(env.DB, ['u1', 'u2']), { signature: '정찬균 목사 드림', footer: '에코디 https://ekodi.kr' });
  const server = read('ekodi-contacts.js');
  assert.match(server, /upcomingEvents\(entries, \{ days, pastDays: 6 \}\)/);
  assert.match(server, /path === '\/greetings'/);
  const app = read('my/contacts/app.js');
  assert.match(app, /class="ct-bless-side"><button type="button" class="ghost" data-bless=/);
  assert.match(app, /아직 안 보냄/);
  assert.match(app, /\/api\/contacts\/prefs/);
  assert.match(read('my/contacts/index.html'), /id="blessingFooter"/);
});

test('several Google accounts sync separately: an edit goes back only to the account it came from', async t => {
  const env = await seededEnv();
  const enc2 = await encryptMailCredential(env, { refreshToken: 'rt2' });
  env.DB.raw.prepare("INSERT INTO mail_accounts (id,owner_type,owner_key,provider,email_address,connection_status) VALUES (8,'person','u1','gmail','cgma4989@gmail.com','connected')").run();
  env.DB.raw.prepare('INSERT INTO mail_credentials (id,account_id,provider,credential_ciphertext,credential_iv,scopes) VALUES (?,?,?,?,?,?)').run('c2', 8, 'gmail', enc2.ciphertext, enc2.iv, `openid email ${GOOGLE_CONTACTS_SCOPE}`);
  // 기본 계정을 cgma(8)로 바꾼 상태, topmaster(7)에서 온 연락처가 수정됨, 새 연락처도 하나
  env.DB.raw.prepare('UPDATE contacts_book_owners SET google_account_id=8').run();
  const ins = env.DB.raw.prepare("INSERT INTO contacts_book_entries (id,owner_key,name,google_account_id,google_resource_name,google_etag,local_dirty,created_at,updated_at) VALUES (?,?,?,?,?,?,1,'x','x')");
  ins.run('11111111-1111-1111-1111-1111111111a7', 'u1', '교회.홍길동', 7, 'people/t1', 'e');
  ins.run('11111111-1111-1111-1111-1111111111b0', 'u1', '새친구', null, null, null);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const u = String(url);
    const ok = b => new Response(JSON.stringify(b), { status: 200, headers: { 'content-type': 'application/json' } });
    if (u.startsWith('https://oauth2.googleapis.com/token')) return ok({ access_token: String(init.body).includes('rt2') ? 'AT-cgma' : 'AT-top' });
    const auth = new Headers(init.headers).get('authorization');
    calls.push([auth, init.method || 'GET', u.replace('https://people.googleapis.com/v1', '').split('?')[0]]);
    if (u.includes('/people/me/connections')) return ok({ connections: [], nextSyncToken: 's' });
    if (u.includes('people:createContact')) return ok({ resourceName: 'people/new', etag: 'n' });
    if (u.includes(':updateContact')) return ok({ resourceName: 'people/t1', etag: 'e2' });
    return ok({});
  });
  const owner = await env.DB.prepare("SELECT * FROM contacts_book_owners WHERE owner_key='u1'").first();
  const r = await syncOwner(env, owner);
  assert.equal(r.ok, true);
  assert.deepEqual(calls.filter(c => c[1] !== 'GET'), [['Bearer AT-top', 'PATCH', '/people/t1:updateContact'], ['Bearer AT-cgma', 'POST', '/people:createContact']]);
  assert.equal(env.DB.raw.prepare("SELECT COUNT(*) n FROM contacts_book_links WHERE owner_key='u1'").get().n, 2);
  assert.equal(env.DB.raw.prepare("SELECT google_account_id g FROM contacts_book_entries WHERE name='새친구'").get().g, 8);
});

test('account list hides duplicate registrations, accepts company Google mail, bulk delete and no autofill', async () => {
  const { dedupeAccounts } = await import('../ekodi-contacts.js');
  const list = dedupeAccounts([
    { id: 3, email_address: 'ekodisolar@gmail.com', connection_status: 'pending_oauth', scopes: '' },
    { id: 9, email_address: 'EkodiSolar@gmail.com', connection_status: 'connected', scopes: GOOGLE_CONTACTS_SCOPE },
    { id: 4, email_address: 'joseph@ekodi.kr', connection_status: 'connected', scopes: '' },
  ]);
  assert.deepEqual(list.map(a => [a.id, a.email]), [[9, 'EkodiSolar@gmail.com'], [4, 'joseph@ekodi.kr']]);
  const html = read('my/contacts/index.html');
  assert.match(html, /id="newGmail" name="ekodi-new-google-account" type="text" inputmode="email" autocomplete="off"/);
  assert.match(html, /id="bulkDelete"/);
  const app = read('my/contacts/app.js');
  assert.doesNotMatch(app, /Gmail 주소를 입력해 주세요/);
  assert.match(app, /\/api\/contacts\/bulk-delete/);
  assert.match(app, /\$\('googleAccount'\)\.addEventListener\('change',renderGoogle\)/);
  assert.match(read('ekodi-contacts.js'), /path === '\/bulk-delete'/);
});

test('기념일 is split into 이전(6일) / 오늘 / 이후 sub-tabs and opens on 오늘', () => {
  const html = read('my/contacts/index.html');
  assert.match(html, /data-when="past">이전\(6일\)/);
  assert.match(html, /data-when="today" aria-selected="true">오늘/);
  assert.match(html, /data-when="next">이후/);
  assert.match(read('my/contacts/app.js'), /let upWhen='today'/);
});

test('duplicate finder groups the same phone (+82 / hyphens) and same name, and merging keeps every phone, event and memo', async () => {
  const { findDuplicates, mergeEntries, normPhone } = await import('../my/contacts/dupes.js');
  assert.equal(normPhone('+82 10-2549-6632'), '01025496632');
  assert.equal(normPhone('010.2549.6632'), '01025496632');
  const a = { id: 'a', name: '교회.홍길동', phones: [{ value: '010-1111-2222' }], emails: [], events: [{ id: 'x', kind: 'birthday', calendar: 'solar', month: 3, day: 1 }], memo: '새가족', google: { linked: true } };
  const b = { id: 'b', name: '홍길동', phones: [{ value: '+82 10 1111 2222' }, { value: '061-111-2222' }], emails: [{ value: 'H@x.kr' }], events: [{ kind: 'birthday', calendar: 'solar', month: 3, day: 1 }, { kind: 'anniversary', calendar: 'solar', month: 5, day: 5 }], memo: '' };
  const c = { id: 'c', name: '교회.홍길동', phones: [], emails: [{ value: 'h@x.kr' }], events: [], memo: '집사' };
  const d = { id: 'd', name: '다른사람', phones: [{ value: '010-9999-0000' }], emails: [], events: [] };
  const groups = findDuplicates([a, b, c, d]);
  assert.equal(groups.length, 1);
  assert.deepEqual(groups[0].entries.map(e => e.id).sort(), ['a', 'b', 'c']);
  assert.equal(groups[0].reason, 'phone');
  assert.equal(groups[0].keepId, 'b');
  const merged = mergeEntries(a, [b, c]);
  assert.equal(merged.name, '교회.홍길동');
  assert.deepEqual(merged.phones.map(p => p.value), ['010-1111-2222', '061-111-2222']);
  assert.equal(merged.emails.length, 1);
  assert.deepEqual(merged.events.map(e => e.kind), ['birthday', 'anniversary']);
  assert.equal(merged.events[0].id, undefined);
  assert.equal(merged.memo, '새가족\n집사');
});

test('upgrade wiring: duplicate cleanup box, next-person in the blessing dialog, nearest anniversary hint on 오늘', () => {
  const html = read('my/contacts/index.html');
  assert.match(html, /id="dupOpen"/);
  assert.match(html, /id="blessingNextPerson"/);
  const app = read('my/contacts/app.js');
  assert.match(app, /\/my\/contacts\/dupes\.js\?v=20261213-contacts-mobile-18/);
  assert.match(app, /가장 가까운 기념일/);
  assert.match(app, /api\('\/api\/contacts\/bulk-delete'/);
});

test('duplicate finder treats 1644 representative numbers with or without an area code as the same and reports the shared number', async () => {
  const { findDuplicates, normPhone } = await import('../my/contacts/dupes.js');
  assert.equal(normPhone('1644-1661'), '16441661');
  assert.equal(normPhone('02-1644-1661'), '16441661');
  assert.equal(normPhone('061-123-4567'), '0611234567');
  const g = findDuplicates([
    { id: 'a', name: '_더체크', phones: [{ value: '1644-1661' }], events: [] },
    { id: 'b', name: '더체크.441661', phones: [{ value: '02-1644-1661' }], events: [] },
  ]);
  assert.equal(g.length, 1);
  assert.deepEqual(g[0].shared, ['16441661']);
});

test('duplicate groups can be selected all at once (or only same-phone groups) and cleaned up in one go', () => {
  const html = read('my/contacts/index.html');
  assert.match(html, /id="dupAll"/);
  assert.match(html, /data-dupsel="phone"/);
  assert.match(html, /id="dupBulkGo"/);
  const app = read('my/contacts/app.js');
  assert.match(app, /data-dpick=/);
  assert.match(app, /mergeEntries\(p\.keep,p\.others\)/);
});

test('duplicate check is split into name / phone / email criteria that can be switched off, and each group says which ones matched', async () => {
  const { findDuplicates } = await import('../my/contacts/dupes.js');
  const list = [
    { id: 'a', name: '홍길동', phones: [{ value: '010-1111-2222' }], emails: [{ value: 'Hong@X.kr' }], events: [] },
    { id: 'b', name: '교회.홍길동', phones: [{ value: '+82 10 1111 2222' }], emails: [], events: [] },
    { id: 'c', name: '김철수', phones: [], emails: [{ value: 'hong@x.kr' }], events: [] },
    { id: 'd', name: '김철수', phones: [], emails: [], events: [] },
    { id: 'e', name: '이영희', phones: [{ value: '010-5555-6666' }], emails: [], events: [] },
  ];
  const all = findDuplicates(list);
  assert.equal(all.length, 1);
  assert.deepEqual(all[0].reasons, ['phone', 'email', 'name']);
  assert.deepEqual(all[0].matched.email, ['hong@x.kr']);
  const phoneOnly = findDuplicates(list, { by: ['phone'] });
  assert.deepEqual(phoneOnly.map(g => g.entries.map(e => e.id).sort()), [['a', 'b']]);
  assert.deepEqual(phoneOnly[0].reasons, ['phone']);
  const emailOnly = findDuplicates(list, { by: ['email'] });
  assert.deepEqual(emailOnly.map(g => g.entries.map(e => e.id).sort()), [['a', 'c']]);
  const nameOnly = findDuplicates(list, { by: ['name'] });
  assert.deepEqual(nameOnly.map(g => [g.reasons, g.entries.map(e => e.id).sort()]), [[['name'], ['c', 'd']]]);
  assert.equal(findDuplicates(list, { by: [] }).length, 0);
  const html = read('my/contacts/index.html');
  for (const k of ['name', 'phone', 'email']) assert.match(html, new RegExp(`data-dupby="${k}" checked`));
});

test('mobile large-font layout: tabs wrap, empty notices read horizontally, link buttons do not split, and the list is not cut at 5,000', () => {
  const css = read('my/contacts/styles.css');
  assert.match(css, /\.ct-tabs\{display:flex!important;flex-wrap:wrap\}/);
  assert.match(css, /li\.ct-empty/);
  assert.match(css, /#linkList button\{white-space:nowrap\}/);
  assert.match(read('my/contacts/app.js'), /<li class="ct-empty">/);
  assert.match(read('ekodi-contacts.js'), /const MAX_ENTRIES = 20000;/);
});
