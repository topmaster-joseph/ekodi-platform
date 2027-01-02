import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { ensureContactsSchema, handleContacts, runContactsSchedule, rosterUpcoming, withoutKnown } from '../ekodi-contacts.js';

function d1() {
  const db = new DatabaseSync(':memory:');
  const st = (sql, args = []) => ({ bind: (...v) => st(sql, v), first: async () => db.prepare(sql).get(...args) ?? null, all: async () => ({ results: db.prepare(sql).all(...args) }), run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }) });
  return { raw: db, prepare: sql => st(sql), batch: async list => { const out = []; for (const s of list) out.push(await s.run()); return out; } };
}
const ID = (site, c) => `roster:${site}:${c.repeat(24)}`;
const P = (site, c, name, birth, phone = '') => ({ id: ID(site, c), site, unit: site === 'church' ? '교인' : '회원', name, phone, birth });
const people = [P('church', 'a', '김하나', '1990-01-03', '01000000001'), P('mission', 'b', '김하나', '1990-01-03'), P('mission', 'c', '박두리', '2004-01-06'), P('church', 'd', '이세라', '1980-01-03')];
const AT = new Date('2027-01-02T23:03:00Z'); // 2027-01-03 08:03 KST
async function env(list) {
  const DB = d1(); await ensureContactsSchema(DB);
  const owner = DB.raw.prepare("INSERT INTO contacts_book_owners (owner_key,email,person_keys,auto_sync,updated_at) VALUES (?,?,?,0,'x')");
  owner.run('u1', 'a@example.test', '["u1"]'); owner.run('u2', 'b@example.test', '["u2"]'); owner.run('u3', 'member@example.test', '["u3"]');
  DB.raw.exec("INSERT INTO contacts_book_entries (id,owner_key,name,created_at,updated_at) VALUES ('e1','u1','교회.이세라.집사','x','x'); INSERT INTO contacts_book_events (id,entry_id,kind,month,day,year,remind_days,created_at) VALUES ('v1','e1','birthday',1,3,1980,3,'x')");
  return { DB, OPERATOR_PUSH_EMAILS: 'a@example.test,b@example.test', ROSTER_BIRTHDAYS: { list } };
}

test('people on both rosters appear once and contacts that already hold the birthday win', () => {
  const items = rosterUpcoming(people, { days: 30, today: { y: 2027, m: 1, d: 3 } });
  assert.deepEqual(items.map(i => [i.name, i.roster, i.daysLeft, i.years, i.phone]), [['김하나', '교인·회원', 0, 37, '01000000001'], ['이세라', '교인', 0, 47, ''], ['박두리', '회원', 3, 23, '']]);
  assert.deepEqual(withoutKnown(items, [{ kind: 'birthday', date: '2027-01-03', name: '교회.이세라.집사' }]).map(i => i.name), ['김하나', '박두리']);
  assert.equal(withoutKnown(items, [{ kind: 'birthday', date: '2027-01-04', name: '이세라' }]).length, 3, 'another day is not the same birthday');
});

test('08:00 push includes roster birthdays once per operator, never for members', async () => {
  const e = await env(async () => ({ people, failed: [] })), sent = [];
  const push = async (_, m) => { sent.push(m); return { ok: true }; };
  await runContactsSchedule(e, { now: AT, push }); await runContactsSchedule(e, { now: AT, push });
  assert.deepEqual(sent.map(m => m.operatorEmail).sort(), ['a@example.test', 'b@example.test']);
  const a = sent.find(m => m.operatorEmail === 'a@example.test').body, b = sent.find(m => m.operatorEmail === 'b@example.test').body;
  assert.equal(a.match(/이세라/g).length, 1); assert.match(a, /김하나\(교인·회원\) 생일 만 37세 오늘/); assert.match(a, /박두리\(회원\) 생일 만 23세 D-3/);
  assert.match(b, /이세라\(교인\)/);
  assert.equal(e.DB.raw.prepare("SELECT COUNT(*) n FROM contacts_book_entries WHERE name LIKE '%김하나%'").get().n, 0, 'roster people are not copied into contacts');
});

test('a roster outage never blocks the contacts reminder', async () => {
  const e = await env(async () => { throw new Error('down'); }), sent = [];
  await runContactsSchedule(e, { now: AT, push: async (_, m) => { sent.push(m); return { ok: true }; } });
  assert.equal(sent.length, 1); assert.match(sent[0].body, /^교회\.이세라\.집사 생일/);
});

test('screen API: super admins only, sent greeting is remembered without touching contacts', async t => {
  const users = { s1: { id: 'u1', email: 'a@example.test', email_confirmed_at: '2026-01-01' }, s3: { id: 'u3', email: 'member@example.test', email_confirmed_at: '2026-01-01' } };
  t.mock.method(globalThis, 'fetch', async (url, init = {}) => {
    const sub = JSON.parse(Buffer.from(String(init.headers?.authorization || '').split('.')[1] || 'e30', 'base64url')).sub;
    return String(url).includes('/auth/v1/user') ? new Response(JSON.stringify(users[sub] || {}), { status: users[sub] ? 200 : 401 }) : new Response('[]');
  });
  const e = { ...(await env(async () => ({ people: people.map(p => ({ ...p, birth: `1990-${new Date(Date.now() + 9 * 3600e3).toISOString().slice(5, 10).replace('02-29', '02-28')}` })), failed: [] }))), SUPABASE_URL: 'https://x.example.test', SUPABASE_PUBLISHABLE_KEY: 'k' };
  const call = (who, method, path, body) => handleContacts(new Request(`https://ekodi.kr/api/contacts${path}`, { method, headers: { authorization: `Bearer h.${Buffer.from(JSON.stringify({ sub: who })).toString('base64url')}.s` }, body: body && JSON.stringify(body) }), e);
  for (const MAIL_HUB_ACCESS of [undefined, 'members']) { e.MAIL_HUB_ACCESS = MAIL_HUB_ACCESS; assert.equal((await call('s3', 'GET', '/roster-birthdays')).status, 403); }
  const first = await (await call('s1', 'GET', '/roster-birthdays?days=6')).json();
  const item = first.upcoming.find(i => i.name === '박두리'); assert.equal(item.sent, null);
  assert.equal((await call('s1', 'POST', '/greetings', { entryId: item.entryId, kind: 'birthday', occurrence: item.date, channel: 'sms', message: 'm' })).status, 201);
  assert.equal((await call('s1', 'POST', '/greetings', { entryId: 'roster:church:zz', kind: 'birthday', occurrence: item.date })).status, 404);
  assert.equal((await (await call('s1', 'GET', '/roster-birthdays?days=6')).json()).upcoming.find(i => i.name === '박두리').sent.channel, 'sms');
  assert.equal((await (await call('s1', 'GET', '/greetings')).json()).history[0].name, '박두리');
  assert.equal(e.DB.raw.prepare('SELECT COUNT(*) n FROM contacts_book_care_notes').get().n, 0);
});

test('Control API reaches rosters only through the named RPC binding', () => {
  assert.match(readFileSync(new URL('../wrangler.api.toml', import.meta.url), 'utf8'), /binding = "ROSTER_BIRTHDAYS"\nservice = "ekodi-storage-control"\nentrypoint = "RosterBirthdays"/);
  assert.match(readFileSync(new URL('../my/contacts/app.js', import.meta.url), 'utf8'), /loadRosterUpcoming\(true\)/);
});
