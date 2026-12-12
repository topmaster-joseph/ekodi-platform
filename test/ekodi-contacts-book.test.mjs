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
  assert.match(control, /new URL\('https:\/\/ekodi\.kr\/my\/contacts\/'\)/);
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
  assert.equal((await owner()).sync_token, 'tok2');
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
  assert.equal(sent[0].targetPath, '/my/contacts/#upcoming');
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
  assert.match(html, /contacts\/styles\.css\?v=20261212-contacts-setup-1/);
  assert.match(css, /@media \(prefers-color-scheme:dark\)\{\s*html:has\(body\[data-ekodi-feature="contacts-book"\]\)\{background:#0f1512;color-scheme:dark\}/);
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
  assert.match(app, /로그인 계정: <b>/);
  assert.match(app, /MAIL_GOOGLE_NOT_CONFIGURED:'Google 연결 열쇠 미등록/);
});

test('choosing another Google account in the select box is saved instead of snapping back', () => {
  const app = read('my/contacts/app.js');
  assert.doesNotMatch(app, /\$\('googleAccount'\)\.addEventListener\('change',renderGoogle\)/);
  assert.match(app, /addEventListener\('change',async\(\)=>\{\s*const id=Number\(\$\('googleAccount'\)\.value\);if\(!id\)return;\s*try\{await link\(id\);state\.google\.linkedAccountId=id;/);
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
