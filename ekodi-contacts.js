// EKODI-CONTACTS-BOOK-001 · 에코디 주소록
// 본인(같은 사람으로 연결된 에코디 로그인 포함) 전용 주소록과 기념일(생일·결혼기념일·기일 등, 양력/음력) 관리.
// Google 주소록(People API)과 양방향 동기화: Google 연결은 EKODI Mail 의 같은 OAuth 클라이언트·암호화 보관소를 재사용하고
// 'contacts' 권한만 추가로 받는다. 비밀값·토큰 원문은 이 모듈에 남기지 않는다.
// 알림: 매일 08:00(KST) 다가오는 기념일을 최고관리자 휴대폰 푸시로 알린다(운영자 푸시 대상 계정만).
import { mailActor, personKeysOf, googleAccessForAccount } from './mail-control.js';
import { mailHubDenied, isMailHubSuperAdmin, MAIL_HUB_DENIED_CODE, MAIL_HUB_DENIED_MESSAGE } from './mail-hub-access.js';
import { hasGoogleContactsScope } from './mail-google-adapter.js';
import { sendOperatorPush, operatorPushEmails } from './operator-push.js';
import { bearerTokenClaims, delegatedClientFromClaims } from './ekodi-authorization.js';

export const CONTACTS_PREFIX = '/api/contacts';
const PEOPLE_API = 'https://people.googleapis.com/v1';
export const PERSON_FIELDS = 'names,emailAddresses,phoneNumbers,organizations,birthdays,events,biographies,addresses,metadata';
export const UPDATE_FIELDS = 'names,emailAddresses,phoneNumbers,organizations,birthdays,events,biographies,addresses';
export const EVENT_KINDS = Object.freeze({ birthday: '생일', anniversary: '결혼기념일', memorial: '기일', other: '기념일' });
// 구글 계정 여러 개를 합치면 5,000명을 넘는다(2026-12-15 실측 6,265명+) — 목록이 이름순 5,000명에서 잘리던 문제.
const MAX_ENTRIES = 20000;
const MAX_PUSH_PER_RUN = 60;
const MAX_PULL_PAGES = 2;
const PULL_PAGE_SIZE = 150;
const ALLOWED_ORIGINS = new Set(['https://ekodi.kr']);

function headers(extra = {}) {
  return { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', ...extra };
}
function json(data, status = 200) { return new Response(JSON.stringify(data), { status, headers: headers() }); }
const clean = (v, max = 200) => String(v ?? '').replace(/[\0\r]/g, '').trim().slice(0, max);
async function readJson(request) { try { return await request.json(); } catch { return null; } }

// ---------- 날짜 계산(양력·음력) ----------
const KST_OFFSET = 9 * 3600 * 1000;
export function kstToday(now = new Date()) {
  const d = new Date(now.getTime() + KST_OFFSET);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
const utc = (y, m, d) => Date.UTC(y, m - 1, d);
const daysBetween = (a, b) => Math.round((b - a) / 86400000);
const isLeapYear = y => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
let dangiFormat = null;
function lunarParts(ms) {
  dangiFormat ||= new Intl.DateTimeFormat('en-u-ca-dangi', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  const parts = dangiFormat.formatToParts(new Date(ms));
  const get = t => parts.find(p => p.type === t)?.value || '';
  const monthRaw = get('month');
  return { year: Number(get('relatedYear') || get('year')), month: parseInt(monthRaw, 10), leap: /bis/i.test(monthRaw), day: Number(get('day')) };
}
// 음력(한국 dangi 역법) 연·월·일 → 양력 날짜(ms). 해당 해에 30일이 없으면 29일로, 윤달이 없으면 평달로 맞춘다.
export function lunarToSolar(lunarYear, month, day, leap = false) {
  try {
    const guess = utc(lunarYear, month, 1) + 20 * 86400000; // 음력 m월은 대략 양력 m월 중순~m+1월
    let fallback = null;
    for (let offset = -35; offset <= 70; offset += 1) {
      const ms = guess + offset * 86400000;
      const p = lunarParts(ms);
      if (p.year !== lunarYear || p.month !== month) continue;
      if (p.leap !== Boolean(leap)) { continue; }
      if (p.day === day) return ms;
      if (p.day === day - 1) fallback = ms;
    }
    if (fallback !== null) return fallback;
    if (leap) return lunarToSolar(lunarYear, month, day, false);
    return null;
  } catch { return null; }
}
export function solarToLunar(ms) { try { return lunarParts(ms); } catch { return null; } }

// 다음 기념일(오늘 포함) 계산. 반환 { date:'YYYY-MM-DD', daysLeft, years|null, calendar }
export function nextOccurrence(event, today = kstToday()) {
  const t = utc(today.y, today.m, today.d);
  const month = Number(event.month), day = Number(event.day);
  if (!(month >= 1 && month <= 12 && day >= 1 && day <= 31)) return null;
  const candidates = [];
  if (event.calendar === 'lunar') {
    for (const ly of [today.y - 1, today.y, today.y + 1]) {
      const ms = lunarToSolar(ly, month, day, Boolean(event.leap));
      if (ms !== null && ms >= t) candidates.push({ ms, baseYear: ly });
    }
  } else {
    for (const y of [today.y, today.y + 1]) {
      const d = month === 2 && day === 29 && !isLeapYear(y) ? 28 : day;
      const ms = utc(y, month, d);
      if (ms >= t) candidates.push({ ms, baseYear: y });
    }
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => a.ms - b.ms);
  const best = candidates[0];
  const year = Number(event.year) || 0;
  const iso = new Date(best.ms).toISOString().slice(0, 10);
  return { date: iso, daysLeft: daysBetween(t, best.ms), years: year > 1000 && best.baseYear >= year ? best.baseYear - year : null, calendar: event.calendar === 'lunar' ? 'lunar' : 'solar' };
}
export function eventTitle(event) {
  const base = clean(event.label, 40) || EVENT_KINDS[event.kind] || '기념일';
  return event.calendar === 'lunar' ? `${base}(음력)` : base;
}
// pastDays: 오늘 기준 며칠 전까지 지난 기념일도 포함(daysLeft 가 음수, 예: -3 = 3일 지남).
export function upcomingEvents(entries, { days = 30, today = kstToday(), pastDays = 0 } = {}) {
  const list = [];
  const back = Math.max(0, Math.min(31, Number(pastDays) || 0));
  const startMs = utc(today.y, today.m, today.d) - back * 86400000;
  const s = new Date(startMs);
  const start = { y: s.getUTCFullYear(), m: s.getUTCMonth() + 1, d: s.getUTCDate() };
  for (const entry of entries) {
    if (entry.deleted) continue;
    for (const event of entry.events || []) {
      const found = nextOccurrence(event, start);
      if (!found) continue;
      const next = { ...found, daysLeft: found.daysLeft - back };
      if (next.daysLeft > days) continue;
      list.push({ entryId: entry.id, name: entry.name, eventId: event.id, kind: event.kind, title: eventTitle(event), remindDays: Number(event.remindDays ?? 3), ...next });
    }
  }
  return list.sort((a, b) => a.daysLeft - b.daysLeft || a.name.localeCompare(b.name, 'ko'));
}

// ---------- 입력 정리 ----------
function cleanList(list, max = 6) {
  return (Array.isArray(list) ? list : []).map(x => ({ value: clean(x?.value ?? x, 120), label: clean(x?.label, 20) })).filter(x => x.value).slice(0, max);
}
export function normalizeEvent(input = {}) {
  const kind = Object.hasOwn(EVENT_KINDS, input.kind) ? input.kind : 'other';
  const calendar = input.calendar === 'lunar' ? 'lunar' : 'solar';
  const month = Number(input.month), day = Number(input.day);
  if (!Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1 || day > (calendar === 'lunar' ? 30 : 31)) return null;
  const y = Number(input.year);
  const remind = Number(input.remindDays ?? 3);
  return { id: clean(input.id, 64) || '', kind, label: clean(input.label, 40), calendar, month, day, year: Number.isInteger(y) && y >= 1900 && y <= 2100 ? y : null, leap: calendar === 'lunar' && Boolean(input.leap), remindDays: Number.isInteger(remind) && remind >= 0 && remind <= 30 ? remind : 3 };
}
// EKODI-CONTACTS-BOOK-008: 분류는 이름 맨 앞 단어(점 앞)다. 「가족.조카.김현준」 → 분류 「가족」.
// 분류를 바꾸면 이름 앞부분도 같이 바뀌어 Google 주소록 이름과 언제나 같다.
export function nameGroup(name) {
  const s = String(name || '').trim();
  const i = s.indexOf('.');
  if (i <= 0 || i >= s.length - 1) return '';
  return s.slice(0, i).trim().slice(0, 30);
}
export function withNameGroup(name, group) {
  const base = String(name || '').trim();
  const cur = nameGroup(base);
  const rest = cur ? base.slice(base.indexOf('.') + 1).trim() : base;
  const g = String(group ?? '').replace(/[.\0\r\n]/g, '').trim().slice(0, 30);
  return (g ? `${g}.${rest}` : rest).slice(0, 80);
}
export function normalizeEntry(input = {}) {
  const raw = clean(input.name, 80);
  if (!raw) return null;
  // 분류 칸을 보냈으면 그 값이 이름 앞부분을 정하고, 안 보냈으면 이름에서 읽는다.
  const name = Object.hasOwn(input, 'group') && input.group !== undefined && input.group !== null ? withNameGroup(raw, input.group) : raw;
  if (!name) return null;
  const events = (Array.isArray(input.events) ? input.events : []).map(normalizeEvent).filter(Boolean).slice(0, 12);
  return { name, phones: cleanList(input.phones), emails: cleanList(input.emails).filter(e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.value)), organization: clean(input.organization, 80), title: clean(input.title, 60), address: clean(input.address, 200), group: nameGroup(name), memo: clean(input.memo, 1000), events };
}

// ---------- Google People 변환 ----------
function classifyGoogleEvent(typeRaw) {
  const type = String(typeRaw || '').trim();
  const lower = type.toLowerCase();
  const lunar = type.includes('음력');
  const label = type.replace(/음력\s*/g, '').trim();
  if (lower === 'anniversary') return { kind: 'anniversary', calendar: 'solar', label: '' };
  if (label.includes('생일')) return { kind: 'birthday', calendar: lunar ? 'lunar' : 'solar', label: label === '생일' ? '' : label };
  if (/기일|추모/.test(label)) return { kind: 'memorial', calendar: lunar ? 'lunar' : 'solar', label: label === '기일' ? '' : label };
  if (label.includes('결혼')) return { kind: 'anniversary', calendar: lunar ? 'lunar' : 'solar', label: label === '결혼기념일' ? '' : label };
  return { kind: 'other', calendar: lunar ? 'lunar' : 'solar', label: lower === 'other' || !label ? '' : label };
}
export function googlePersonToEntry(person = {}) {
  const name = clean(person.names?.[0]?.displayName || person.names?.[0]?.unstructuredName || person.organizations?.[0]?.name || person.emailAddresses?.[0]?.value || person.phoneNumbers?.[0]?.value, 80);
  const events = [];
  const birthday = (person.birthdays || []).find(b => b?.date?.month && b?.date?.day);
  if (birthday) events.push({ kind: 'birthday', calendar: 'solar', label: '', month: birthday.date.month, day: birthday.date.day, year: birthday.date.year || null });
  for (const ev of person.events || []) {
    if (!ev?.date?.month || !ev?.date?.day) continue;
    events.push({ ...classifyGoogleEvent(ev.type || ev.formattedType), month: ev.date.month, day: ev.date.day, year: ev.date.year || null });
  }
  return normalizeEntry({
    name: name || '(이름 없음)',
    phones: (person.phoneNumbers || []).map(p => ({ value: p.value, label: p.formattedType || p.type })),
    emails: (person.emailAddresses || []).map(e => ({ value: e.value, label: e.formattedType || e.type })),
    organization: person.organizations?.[0]?.name, title: person.organizations?.[0]?.title,
    address: person.addresses?.[0]?.formattedValue || person.addresses?.[0]?.streetAddress,
    memo: person.biographies?.[0]?.value, events,
  });
}
function googleEventType(event) {
  const base = clean(event.label, 30) || (event.kind === 'anniversary' && event.calendar === 'lunar' ? '결혼기념일' : EVENT_KINDS[event.kind]);
  if (event.calendar === 'lunar') return `음력 ${base}`;
  if (event.kind === 'anniversary' && !event.label) return 'anniversary';
  return base;
}
export function entryToGooglePerson(entry) {
  const date = e => ({ month: e.month, day: e.day, ...(e.year ? { year: e.year } : {}) });
  const solarBirthday = entry.events.find(e => e.kind === 'birthday' && e.calendar === 'solar' && !e.label);
  return {
    names: [{ unstructuredName: entry.name }],
    phoneNumbers: entry.phones.map(p => ({ value: p.value, ...(p.label ? { type: p.label } : {}) })),
    emailAddresses: entry.emails.map(e => ({ value: e.value, ...(e.label ? { type: e.label } : {}) })),
    organizations: entry.organization || entry.title ? [{ name: entry.organization, title: entry.title }] : [],
    addresses: entry.address ? [{ formattedValue: entry.address, streetAddress: entry.address }] : [],
    biographies: entry.memo ? [{ value: entry.memo, contentType: 'TEXT_PLAIN' }] : [],
    birthdays: solarBirthday ? [{ date: date(solarBirthday) }] : [],
    events: entry.events.filter(e => e !== solarBirthday).map(e => ({ date: date(e), type: googleEventType(e) })),
  };
}

// ---------- 저장소(D1) ----------
export async function ensureContactsSchema(db) {
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_entries (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, name TEXT NOT NULL, phones TEXT NOT NULL DEFAULT '[]', emails TEXT NOT NULL DEFAULT '[]', organization TEXT NOT NULL DEFAULT '', title TEXT NOT NULL DEFAULT '', address TEXT NOT NULL DEFAULT '', group_label TEXT NOT NULL DEFAULT '', memo TEXT NOT NULL DEFAULT '', google_account_id INTEGER, google_resource_name TEXT, google_etag TEXT, local_dirty INTEGER NOT NULL DEFAULT 0, deleted INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_events (id TEXT PRIMARY KEY, entry_id TEXT NOT NULL, kind TEXT NOT NULL, label TEXT NOT NULL DEFAULT '', calendar TEXT NOT NULL DEFAULT 'solar', month INTEGER NOT NULL, day INTEGER NOT NULL, year INTEGER, leap INTEGER NOT NULL DEFAULT 0, remind_days INTEGER NOT NULL DEFAULT 3, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_owners (owner_key TEXT PRIMARY KEY, email TEXT NOT NULL, person_keys TEXT NOT NULL DEFAULT '[]', google_account_id INTEGER, auto_sync INTEGER NOT NULL DEFAULT 1, sync_token TEXT, pull_state TEXT, last_pull_at TEXT, last_push_at TEXT, last_error TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_sync_locks (owner_key TEXT PRIMARY KEY, locked_until TEXT NOT NULL, holder TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_care_targets (entry_id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, added_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_care_notes (id TEXT PRIMARY KEY, entry_id TEXT NOT NULL, owner_key TEXT NOT NULL, kind TEXT NOT NULL, note TEXT NOT NULL DEFAULT '', happened_on TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_contacts_book_care_notes_entry ON contacts_book_care_notes(entry_id, happened_on)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_links (owner_key TEXT NOT NULL, account_id INTEGER NOT NULL, sync_token TEXT, pull_state TEXT, last_pull_at TEXT, last_error TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, PRIMARY KEY(owner_key, account_id))`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_greetings (id TEXT PRIMARY KEY, owner_key TEXT NOT NULL, entry_id TEXT NOT NULL, kind TEXT NOT NULL, occurrence TEXT NOT NULL, channel TEXT NOT NULL, message TEXT NOT NULL DEFAULT '', sent_at TEXT NOT NULL)`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_contacts_book_greetings_lookup ON contacts_book_greetings(owner_key, occurrence)'),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_prefs (owner_key TEXT PRIMARY KEY, signature TEXT NOT NULL DEFAULT '', footer TEXT NOT NULL DEFAULT '', updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS contacts_book_reminder_log (event_id TEXT NOT NULL, occurrence TEXT NOT NULL, stage TEXT NOT NULL, sent_at TEXT NOT NULL, PRIMARY KEY(event_id, occurrence, stage))`),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_contacts_book_entries_owner ON contacts_book_entries(owner_key, deleted, name)'),
    db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_contacts_book_entries_google ON contacts_book_entries(owner_key, google_resource_name) WHERE google_resource_name IS NOT NULL'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_contacts_book_events_entry ON contacts_book_events(entry_id)'),
  ]);
}
const inList = keys => keys.map(() => '?').join(',');
function rowToEntry(row, events) {
  const parse = v => { try { const x = JSON.parse(v || '[]'); return Array.isArray(x) ? x : []; } catch { return []; } };
  return { id: row.id, name: row.name, phones: parse(row.phones), emails: parse(row.emails), organization: row.organization, title: row.title, address: row.address, group: row.group_label, memo: row.memo, google: row.google_resource_name ? { linked: true, pending: Boolean(row.local_dirty), accountId: row.google_account_id ?? null } : { linked: false, pending: Boolean(row.local_dirty) }, deleted: Boolean(row.deleted), updatedAt: row.updated_at,
    events: events.map(e => ({ id: e.id, kind: e.kind, label: e.label, calendar: e.calendar, month: e.month, day: e.day, year: e.year, leap: Boolean(e.leap), remindDays: e.remind_days })) };
}
export async function loadEntries(db, ownerKeys, { includeDeleted = false } = {}) {
  const rows = (await db.prepare(`SELECT * FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)})${includeDeleted ? '' : ' AND deleted=0'} ORDER BY name LIMIT ${MAX_ENTRIES}`).bind(...ownerKeys).all()).results || [];
  if (!rows.length) return [];
  const events = (await db.prepare(`SELECT e.* FROM contacts_book_events e JOIN contacts_book_entries c ON c.id=e.entry_id WHERE c.owner_key IN (${inList(ownerKeys)}) ORDER BY e.month, e.day`).bind(...ownerKeys).all()).results || [];
  const byEntry = new Map();
  for (const e of events) { if (!byEntry.has(e.entry_id)) byEntry.set(e.entry_id, []); byEntry.get(e.entry_id).push(e); }
  return rows.map(r => rowToEntry(r, byEntry.get(r.id) || []));
}
function deleteEntryStatements(db, id) {
  return ['contacts_book_events WHERE entry_id', 'contacts_book_care_notes WHERE entry_id', 'contacts_book_care_targets WHERE entry_id', 'contacts_book_entries WHERE id']
    .map(t => db.prepare(`DELETE FROM ${t}=?`).bind(id));
}
async function loadEntry(db, row) {
  const events = (await db.prepare('SELECT * FROM contacts_book_events WHERE entry_id=? ORDER BY month, day').bind(row.id).all()).results || [];
  return rowToEntry(row, events);
}
export async function writeEntry(db, { id, ownerKey, entry, dirty, google = null, now = new Date().toISOString(), existingEvents = [] }) {
  const remindOf = new Map(existingEvents.map(e => [`${e.kind}|${e.calendar}|${e.month}|${e.day}`, e.remind_days]));
  const statements = [
    db.prepare(`INSERT INTO contacts_book_entries (id,owner_key,name,phones,emails,organization,title,address,group_label,memo,google_account_id,google_resource_name,google_etag,local_dirty,deleted,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,0,?,?)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,phones=excluded.phones,emails=excluded.emails,organization=excluded.organization,title=excluded.title,address=excluded.address,group_label=excluded.group_label,memo=excluded.memo,google_account_id=COALESCE(excluded.google_account_id,contacts_book_entries.google_account_id),google_resource_name=COALESCE(excluded.google_resource_name,contacts_book_entries.google_resource_name),google_etag=COALESCE(excluded.google_etag,contacts_book_entries.google_etag),local_dirty=excluded.local_dirty,deleted=0,updated_at=excluded.updated_at`)
      .bind(id, ownerKey, entry.name, JSON.stringify(entry.phones), JSON.stringify(entry.emails), entry.organization, entry.title, entry.address, entry.group || '', entry.memo, google?.accountId ?? null, google?.resourceName ?? null, google?.etag ?? null, dirty ? 1 : 0, now, now),
    db.prepare('DELETE FROM contacts_book_events WHERE entry_id=?').bind(id),
  ];
  for (const e of entry.events) {
    const remind = google ? (remindOf.get(`${e.kind}|${e.calendar}|${e.month}|${e.day}`) ?? e.remindDays) : e.remindDays;
    statements.push(db.prepare('INSERT INTO contacts_book_events (id,entry_id,kind,label,calendar,month,day,year,leap,remind_days,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
      .bind(crypto.randomUUID(), id, e.kind, e.label, e.calendar, e.month, e.day, e.year, e.leap ? 1 : 0, remind, now));
  }
  await db.batch(statements);
}
export async function upsertOwner(db, actor, now = new Date().toISOString()) {
  const keys = personKeysOf(actor);
  await db.prepare(`INSERT INTO contacts_book_owners (owner_key,email,person_keys,updated_at) VALUES (?,?,?,?) ON CONFLICT(owner_key) DO UPDATE SET email=excluded.email,person_keys=excluded.person_keys,updated_at=excluded.updated_at`).bind(actor.userId, actor.email, JSON.stringify(keys), now).run();
  const rows = (await db.prepare(`SELECT * FROM contacts_book_owners WHERE owner_key IN (${inList(keys)}) ORDER BY (google_account_id IS NULL), updated_at DESC`).bind(...keys).all()).results || [];
  return rows[0] || null;
}

// ---------- Google People 호출 ----------
async function people(accessToken, path, init = {}) {
  const h = new Headers(init.headers || {}); h.set('authorization', `Bearer ${accessToken}`);
  if (init.body) h.set('content-type', 'application/json');
  const response = await fetch(`${PEOPLE_API}${path}`, { ...init, headers: h, cache: 'no-store' });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const e = new Error(data?.error?.message || `PEOPLE_${response.status}`); e.status = response.status; e.reason = String(data?.error?.status || ''); throw e; }
  return data;
}
async function googleAccountFor(db, ownerKeys, accountId) {
  const id = Number(accountId || 0);
  if (!id) return null;
  return db.prepare(`SELECT * FROM mail_accounts WHERE id=? AND enabled=1 AND provider='gmail' AND owner_type='person' AND owner_key IN (${inList(ownerKeys)})`).bind(id, ...ownerKeys).first();
}

// 양방향 동기화 1회: Google 변경분 가져오기(로컬 미반영 수정은 보존) → 로컬 변경분 보내기.
// 같은 사람의 동기화가 동시에 돌면(화면 버튼 + 매시간 자동) 같은 Google 연락처를 두 번 새로 만들려다 충돌하므로 한 번에 하나만.
const SYNC_LOCK_MS = 2 * 60 * 1000;
export const CONTACTS_AUTO_SYNC_MS = 9 * 60 * 1000;
async function acquireSyncLock(db, ownerKey, holder, now = Date.now()) {
  const until = new Date(now + SYNC_LOCK_MS).toISOString();
  const r = await db.prepare(`INSERT INTO contacts_book_sync_locks (owner_key,locked_until,holder) VALUES (?,?,?)
    ON CONFLICT(owner_key) DO UPDATE SET locked_until=excluded.locked_until,holder=excluded.holder WHERE contacts_book_sync_locks.locked_until < ?`).bind(ownerKey, until, holder, new Date(now).toISOString()).run();
  return Number(r?.meta?.changes || 0) > 0;
}
export async function syncOwner(env, owner, options = {}) {
  const holder = crypto.randomUUID();
  if (!(await acquireSyncLock(env.DB, owner.owner_key, holder))) return { ok: true, busy: true, complete: false, pulled: 0, removed: 0, created: 0, updated: 0, deleted: 0 };
  try { return await syncOwnerLocked(env, owner, options); }
  finally { await env.DB.prepare('DELETE FROM contacts_book_sync_locks WHERE owner_key=? AND holder=?').bind(owner.owner_key, holder).run().catch(() => {}); }
}
// EKODI-CMD-AUTH-12485: 저장 직후 바로 Google 주소록으로 보낸다(매시간 동기화를 기다리지 않음).
// 실패해도 저장은 그대로이며, 남은 것은 매시간 자동 동기화가 다시 보낸다. 다른 동기화가 돌고 있으면 잠금으로 건너뛴다.
export async function syncContactsAfterWrite(request, env) {
  try {
    const actor = await mailActor(request, env);
    if (!actor || !env.DB) return { ok: false, skipped: 'NO_ACTOR' };
    const keys = personKeysOf(actor);
    const owner = await env.DB.prepare(`SELECT * FROM contacts_book_owners WHERE owner_key IN (${inList(keys)}) ORDER BY updated_at DESC LIMIT 1`).bind(...keys).first();
    if (!owner) return { ok: false, skipped: 'NO_OWNER' };
    const pending = await env.DB.prepare(`SELECT COUNT(*) AS n FROM contacts_book_entries WHERE owner_key IN (${inList(keys)}) AND local_dirty=1`).bind(...keys).first();
    if (!Number(pending?.n || 0)) return { ok: true, skipped: 'NOTHING_PENDING' };
    return await syncOwner(env, owner, { pushOnly: true });
  } catch (error) {
    console.error('Contacts instant sync failed', error?.code || error?.message || 'error');
    return { ok: false, code: 'INSTANT_SYNC_FAILED' };
  }
}
// EKODI-CONTACTS-BOOK-015: 여러 Google 계정을 각각 따로 동기화한다.
// 연락처마다 가져온 계정(google_account_id)으로만 보내므로, 다른 계정의 연락처가 엉뚱한 계정에 새로 만들어지지 않는다.
// 새로 만든(아직 Google 에 없는) 연락처는 '기본 계정'(owners.google_account_id)으로 보낸다.
export async function ensureLinks(db, owner, ownerKeys) {
  let links = (await db.prepare('SELECT * FROM contacts_book_links WHERE owner_key=? ORDER BY account_id').bind(owner.owner_key).all()).results || [];
  if (!links.length) {
    const ids = new Set();
    if (owner.google_account_id) ids.add(Number(owner.google_account_id));
    for (const r of ((await db.prepare(`SELECT DISTINCT google_account_id AS id FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND google_account_id IS NOT NULL`).bind(...ownerKeys).all()).results || [])) ids.add(Number(r.id));
    const now = new Date().toISOString();
    for (const id of ids) {
      const current = Number(owner.google_account_id) === id;
      await db.prepare('INSERT OR IGNORE INTO contacts_book_links (owner_key,account_id,sync_token,pull_state,last_pull_at,last_error,created_at) VALUES (?,?,?,?,?,?,?)')
        .bind(owner.owner_key, id, current ? (owner.sync_token || null) : null, current ? (owner.pull_state || null) : null, current ? (owner.last_pull_at || null) : null, '', now).run();
    }
    links = (await db.prepare('SELECT * FROM contacts_book_links WHERE owner_key=? ORDER BY account_id').bind(owner.owner_key).all()).results || [];
  }
  return links;
}
async function syncOwnerLocked(env, owner, options = {}) {
  const db = env.DB;
  const ownerKeys = (() => { try { const k = JSON.parse(owner.person_keys || '[]'); return k.length ? k : [owner.owner_key]; } catch { return [owner.owner_key]; } })();
  const links = await ensureLinks(db, owner, ownerKeys);
  if (!links.length) return { ok: false, code: 'CONTACTS_GOOGLE_NOT_LINKED' };
  const total = { ok: true, pulled: 0, removed: 0, created: 0, updated: 0, deleted: 0, conflictsKeptLocal: 0, fullResync: false, complete: true, accounts: [] };
  let anyUsable = false;
  for (const link of links) {
    const account = await googleAccountFor(db, ownerKeys, link.account_id);
    if (!account) continue;
    let auth;
    try { auth = await googleAccessForAccount(env, db, account); } catch (error) { total.accounts.push({ id: account.id, email: account.email_address, error: String(error?.code || error?.message || 'auth') }); continue; }
    if (!hasGoogleContactsScope(auth.scopes)) { total.accounts.push({ id: account.id, email: account.email_address, error: 'CONTACTS_SCOPE_REQUIRED' }); continue; }
    anyUsable = true;
    // 기본 계정이 비어 있으면 첫 연결 계정을 기본으로 보고 새 연락처를 보낸다(새 연락처가 영원히 대기하지 않게).
    const isDefault = owner.google_account_id ? Number(owner.google_account_id) === Number(account.id) : link === links[0];
    const r = await syncAccount(db, owner, ownerKeys, link, account, auth.accessToken, isDefault, options);
    for (const k of ['pulled', 'removed', 'created', 'updated', 'deleted', 'conflictsKeptLocal']) total[k] += r[k] || 0;
    if (r.fullResync) total.fullResync = true;
    if (!r.complete) total.complete = false;
    if (r.rateLimited) total.rateLimited = true;
    if (r.pushErrors) total.pushErrors = (total.pushErrors || 0) + r.pushErrors;
    total.accounts.push({ id: account.id, email: account.email_address, pulled: r.pulled, complete: r.complete });
    if (r.rateLimited) break;
  }
  if (!anyUsable) return { ok: false, code: 'CONTACTS_SCOPE_REQUIRED', accounts: total.accounts };
  total.pendingPush = Number((await db.prepare(`SELECT COUNT(*) AS n FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND local_dirty=1`).bind(...ownerKeys).first())?.n || 0);
  const now = new Date().toISOString();
  await db.prepare('UPDATE contacts_book_owners SET last_pull_at=?,last_push_at=?,last_error=?,updated_at=? WHERE owner_key=?')
    .bind(options.pushOnly ? (owner.last_pull_at || null) : now, now, total.pushErrors ? `보내기 실패 ${total.pushErrors}건(다음 동기화 때 다시 시도)` : '', now, owner.owner_key).run();
  return total;
}
async function syncAccount(db, owner, ownerKeys, link, account, token, isDefault, options = {}) {
  const now = new Date().toISOString();
  const result = { pulled: 0, removed: 0, created: 0, updated: 0, deleted: 0, conflictsKeptLocal: 0, fullResync: false };
  // 1) 가져오기 — 한 번에 최대 PULL_PAGE_SIZE×MAX_PULL_PAGES 명, 남으면 다음 실행에서 이어서(pull_state).
  let state = {}; try { state = JSON.parse(link.pull_state || '{}') || {}; } catch { state = {}; }
  let syncToken = state.pageToken ? String(state.syncToken || '') : String(link.sync_token || '');
  let pageToken = String(state.pageToken || ''), nextSyncToken = '', pages = 0, complete = false;
  const existingRows = (await db.prepare(`SELECT id,google_resource_name,local_dirty FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND google_account_id=? AND google_resource_name IS NOT NULL`).bind(...ownerKeys, account.id).all()).results || [];
  const byResource = new Map(existingRows.map(r => [r.google_resource_name, r]));
  // EKODI-CMD-AUTH-12485: 저장 직후 동기화(pushOnly)는 가져오기를 건너뛰고 바로 보낸다 — 응답 뒤 처리 시간 안에 끝나게.
  while (!options.pushOnly && pages < MAX_PULL_PAGES) {
    pages += 1;
    const params = new URLSearchParams({ personFields: PERSON_FIELDS, pageSize: String(PULL_PAGE_SIZE), requestSyncToken: 'true' });
    if (syncToken) params.set('syncToken', syncToken);
    if (pageToken) params.set('pageToken', pageToken);
    let data;
    try { data = await people(token, `/people/me/connections?${params}`); }
    catch (error) {
      if ((syncToken || pageToken) && (error.status === 410 || error.status === 400) && /sync|token|EXPIRED|page/i.test(error.message)) { syncToken = ''; pageToken = ''; result.fullResync = true; continue; }
      throw error;
    }
    for (const person of data.connections || []) {
      const rn = person.resourceName; if (!rn) continue;
      const local = byResource.get(rn);
      if (person.metadata?.deleted) {
        if (local && !local.local_dirty) { await db.batch(deleteEntryStatements(db, local.id)); byResource.delete(rn); result.removed += 1; }
        continue;
      }
      if (local?.local_dirty) { result.conflictsKeptLocal += 1; continue; }
      const entry = googlePersonToEntry(person); if (!entry) continue;
      const already = local ? null : await db.prepare(`SELECT id,local_dirty,google_account_id FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND google_resource_name=?`).bind(...ownerKeys, rn).first();
      if (already && Number(already.google_account_id) !== Number(account.id)) continue; // 다른 계정의 같은 번호(드묾)는 건드리지 않음
      if (already?.local_dirty) { result.conflictsKeptLocal += 1; continue; }
      const id = local?.id || already?.id || crypto.randomUUID();
      const existingEvents = (local || already) ? ((await db.prepare('SELECT kind,calendar,month,day,remind_days FROM contacts_book_events WHERE entry_id=?').bind(id).all()).results || []) : [];
      await writeEntry(db, { id, ownerKey: owner.owner_key, entry, dirty: false, google: { accountId: account.id, resourceName: rn, etag: person.etag || null }, now, existingEvents });
      byResource.set(rn, { id, google_resource_name: rn, local_dirty: 0 });
      result.pulled += 1;
    }
    pageToken = data.nextPageToken || '';
    if (data.nextSyncToken) nextSyncToken = data.nextSyncToken;
    if (!pageToken) { complete = true; break; }
  }
  result.complete = complete;
  // 2) 보내기 — 이 계정에서 온 연락처, 그리고 기본 계정이면 아직 Google 에 없는 새 연락처만.
  //    새 연락처·최근 수정 먼저(오래 실패하는 줄이 앞을 막아 새 연락처가 계속 대기하던 문제 방지).
  const scope = isDefault ? '(google_account_id=? OR google_resource_name IS NULL)' : 'google_account_id=?';
  const dirty = (await db.prepare(`SELECT * FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND local_dirty=1 AND ${scope} ORDER BY (google_resource_name IS NULL) DESC, updated_at DESC LIMIT ${MAX_PUSH_PER_RUN}`).bind(...ownerKeys, account.id).all()).results || [];
  for (const row of dirty) {
    const full = await loadEntry(db, row);
    try {
      if (row.deleted) {
        if (row.google_resource_name) { try { await people(token, `/${row.google_resource_name}:deleteContact`, { method: 'DELETE' }); } catch (error) { if (error.status !== 404) throw error; } }
        await db.batch(deleteEntryStatements(db, row.id));
        result.deleted += 1; continue;
      }
      const body = entryToGooglePerson(normalizeEntry(full));
      let saved;
      if (!row.google_resource_name) {
        saved = await people(token, `/people:createContact?personFields=metadata`, { method: 'POST', body: JSON.stringify(body) });
        result.created += 1;
      } else {
        const put = etag => people(token, `/${row.google_resource_name}:updateContact?updatePersonFields=${UPDATE_FIELDS}&personFields=metadata`, { method: 'PATCH', body: JSON.stringify({ ...body, etag }) });
        try { saved = await put(row.google_etag || ''); result.updated += 1; }
        catch (error) {
          if (error.status === 404) { saved = await people(token, `/people:createContact?personFields=metadata`, { method: 'POST', body: JSON.stringify(body) }); result.created += 1; }
          else if (error.status === 400 || error.status === 409 || error.reason === 'FAILED_PRECONDITION') {
            const fresh = await people(token, `/${row.google_resource_name}?personFields=metadata`); saved = await put(fresh.etag || ''); result.updated += 1; result.etagRetried = (result.etagRetried || 0) + 1;
          } else throw error;
        }
      }
      await db.prepare('UPDATE contacts_book_entries SET google_account_id=?,google_resource_name=?,google_etag=?,local_dirty=0 WHERE id=?').bind(account.id, saved.resourceName || row.google_resource_name, saved.etag || null, row.id).run();
    } catch (error) {
      if (error?.status === 429) { result.rateLimited = true; break; } // Google 쓰기 한도: 잠시 쉬었다 이어서
      console.error('EKODI contacts push', error?.status, error?.message);
      result.pushErrors = (result.pushErrors || 0) + 1;
    }
  }
  if (options.pushOnly) {
    // 보내기만 한 경우 가져오기 진행 상태·시각은 건드리지 않는다.
    await db.prepare('UPDATE contacts_book_links SET last_error=? WHERE owner_key=? AND account_id=?').bind(result.pushErrors ? `보내기 실패 ${result.pushErrors}건` : '', owner.owner_key, account.id).run();
    return result;
  }
  const pullState = complete ? null : JSON.stringify({ pageToken, syncToken });
  await db.prepare('UPDATE contacts_book_links SET sync_token=?,pull_state=?,last_pull_at=?,last_error=? WHERE owner_key=? AND account_id=?')
    .bind(complete ? (nextSyncToken || null) : (link.sync_token || null), pullState, now, result.pushErrors ? `보내기 실패 ${result.pushErrors}건` : '', owner.owner_key, account.id).run();
  return result;
}

// ---------- 기념일 알림(매일 08:00 KST, 최고관리자 휴대폰 푸시) ----------
export function reminderStages(item) {
  const stages = [];
  if (item.daysLeft === 0) stages.push('today');
  if (item.remindDays > 0 && item.daysLeft === item.remindDays) stages.push(`d-${item.remindDays}`);
  return stages;
}
// ---------- 교인·회원 생일(CONTACTS-ROSTER-BIRTHDAY-002) ----------
// 원본은 각 기관 명부 원장이며 주소록 DB·Google 로 복사하지 않는다. 읽을 때마다 내부 RPC 로 가져온다.
const ROSTER_ID = /^roster:(church|mission):[0-9a-f]{24}$/;
export async function rosterPeople(env) {
  if (!env?.ROSTER_BIRTHDAYS?.list) return { people: [], failed: ['church', 'mission'] };
  const r = await env.ROSTER_BIRTHDAYS.list();
  return { people: Array.isArray(r?.people) ? r.people : [], failed: Array.isArray(r?.failed) ? r.failed : [] };
}
export function rosterUpcoming(people, options = {}) {
  const merged = new Map();
  for (const p of people) {
    const [year, month, day] = String(p.birth).split('-').map(Number), key = `${p.name}|${p.birth}`;
    // 두 명부에 모두 있는 분은 한 번만(교인·회원으로 표시).
    if (merged.has(key)) { const m = merged.get(key); if (!m.unit.includes(p.unit)) m.unit += `·${p.unit}`; m.phone ||= p.phone; continue; }
    merged.set(key, { id: p.id, name: p.name, unit: p.unit, phone: p.phone, events: [{ id: p.id, kind: 'birthday', calendar: 'solar', month, day, year, label: '', remindDays: 3 }] });
  }
  const by = new Map([...merged.values()].map(m => [m.id, m]));
  return upcomingEvents([...merged.values()], options).map(i => ({ ...i, roster: by.get(i.entryId).unit, phone: by.get(i.entryId).phone || '' }));
}
// 주소록에 같은 날 생일로 이미 있는 분(이름이 「교회.홍길동.집사」처럼 들어 있는 경우)은 명부 쪽을 뺀다.
export function withoutKnown(rosterItems, upcoming) {
  const flat = v => String(v || '').replace(/\s+/g, '');
  return rosterItems.filter(r => !upcoming.some(u => u.kind === 'birthday' && u.date === r.date && flat(u.name).includes(flat(r.name))));
}

export async function runContactsSchedule(env, { now = new Date(), push = sendOperatorPush } = {}) {
  if (!env?.DB) return { ok: false, code: 'DB_UNAVAILABLE' };
  await ensureContactsSchema(env.DB);
  const kstHour = new Date(now.getTime() + KST_OFFSET).getUTCHours();
  const minute = now.getUTCMinutes();
  const owners = (await env.DB.prepare('SELECT * FROM contacts_book_owners ORDER BY updated_at DESC LIMIT 50').all()).results || [];
  const report = { synced: 0, reminders: 0 };
  // 자동 동기화: 10분마다(크론 주기) 바뀐 것만 가져온다(sync token 증분), 실행당 최대 3명.
  // EKODI-CMD-AUTH-12485: 휴대폰·구글에서 바뀐 내용도 매시간이 아니라 10분 안에 반영.
  {
    let budget = 3;
    for (const owner of owners) {
      if (!budget) break;
      if (!owner.google_account_id || !owner.auto_sync) continue;
      if (owner.last_pull_at && now.getTime() - Date.parse(owner.last_pull_at) < CONTACTS_AUTO_SYNC_MS) continue;
      budget -= 1;
      try { const r = await syncOwner(env, owner); if (r.ok) report.synced += 1; else await env.DB.prepare('UPDATE contacts_book_owners SET last_error=? WHERE owner_key=?').bind(r.code, owner.owner_key).run(); }
      catch (error) { await env.DB.prepare('UPDATE contacts_book_owners SET last_error=? WHERE owner_key=?').bind(String(error?.code || error?.message || 'sync_error').slice(0, 200), owner.owner_key).run(); }
    }
  }
  if (kstHour !== 8 || minute >= 10) return report;
  const allowed = new Set(operatorPushEmails(env));
  // 주일(일요일) 08:00: 석 달(90일) 넘게 연락 못 한 돌봄 대상 알림
  if (new Date(now.getTime() + KST_OFFSET).getUTCDay() === 0) {
    const careSeen = new Set();
    for (const owner of owners) {
      if (!allowed.has(String(owner.email).toLowerCase())) continue;
      let keys; try { keys = JSON.parse(owner.person_keys || '[]'); } catch { keys = []; } if (!keys.length) keys = [owner.owner_key];
      const groupKey = [...keys].sort().join('|'); if (careSeen.has(groupKey)) continue; careSeen.add(groupKey);
      const due = careDueList(await careTargets(env.DB, keys, { now }), 90);
      if (!due.length) continue;
      const mark = await env.DB.prepare('INSERT OR IGNORE INTO contacts_book_reminder_log (event_id,occurrence,stage,sent_at) VALUES (?,?,?,?)').bind(`care-weekly:${groupKey}`.slice(0, 200), todayIso(now), 'care', now.toISOString()).run();
      if (mark?.meta?.changes === 0) continue;
      const body = due.slice(0, 8).map(t => `${t.name}${t.daysSince === null ? '(기록 없음)' : `(${t.daysSince}일)`}`).join(' · ');
      const r = await push(env, { title: `이번 주 연락할 분 ${due.length}명`, body, targetPath: '/mail/contacts/#care', operatorEmail: String(owner.email).toLowerCase() });
      if (r?.ok) report.careReminders = (report.careReminders || 0) + due.length;
    }
  }
  const today = kstToday(now);
  // 명부를 못 읽어도 주소록 기념일 알림은 그대로 나간다.
  const roster = await rosterPeople(env).catch(error => { console.error('Roster birthdays failed', error?.message || 'error'); return { people: [] }; });
  const rosterItems = rosterUpcoming(roster.people, { days: 30, today });
  const seen = new Set();
  for (const owner of owners) {
    if (!allowed.has(String(owner.email).toLowerCase())) continue;
    let keys; try { keys = JSON.parse(owner.person_keys || '[]'); } catch { keys = []; } if (!keys.length) keys = [owner.owner_key];
    const groupKey = [...keys].sort().join('|'); if (seen.has(groupKey)) continue; seen.add(groupKey);
    const entries = await loadEntries(env.DB, keys);
    const due = [];
    const own = upcomingEvents(entries, { days: 30, today });
    // 명부 생일은 알림 받는 사람마다 따로 기록한다(한 사람에게 보냈다고 다른 사람 알림이 빠지지 않게).
    const mine = withoutKnown(rosterItems, own).map(i => ({ ...i, eventId: `${i.eventId}|${groupKey}`.slice(0, 300) }));
    for (const item of [...own, ...mine].sort((a, b) => a.daysLeft - b.daysLeft)) {
      for (const stage of reminderStages(item)) {
        const inserted = await env.DB.prepare('INSERT OR IGNORE INTO contacts_book_reminder_log (event_id,occurrence,stage,sent_at) VALUES (?,?,?,?)').bind(item.eventId, item.date, stage, now.toISOString()).run();
        if (inserted?.meta?.changes !== 0) due.push(item);
      }
    }
    if (!due.length) continue;
    const text = due.slice(0, 6).map(i => `${i.name}${i.roster ? `(${i.roster})` : ''} ${i.title}${i.years ? (i.kind === 'birthday' ? ` 만 ${i.years}세` : ` ${i.years}주년`) : ''} ${i.daysLeft === 0 ? '오늘' : `D-${i.daysLeft}`}`).join(' · ');
    const r = await push(env, { title: `기념일 알림 ${due.length}건`, body: text, targetPath: '/mail/contacts/#upcoming', operatorEmail: String(owner.email).toLowerCase() });
    if (r?.ok) report.reminders += due.length;
  }
  return report;
}

// ---------- 분류 이름 일괄 변경(이름 앞부분까지) ----------
export async function renameGroup(db, ownerKeys, from, to, { apply = false, linked = false } = {}) {
  const src = String(from || '').trim();
  const dst = String(to ?? '').replace(/[.\0\r\n]/g, '').trim().slice(0, 30);
  if (!src) return { ok: false, code: 'GROUP_REQUIRED' };
  const rows = (await db.prepare(`SELECT id,name,google_resource_name FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND deleted=0 AND group_label=?`).bind(...ownerKeys, src).all()).results || [];
  const changes = rows.map(r => ({ id: r.id, before: r.name, after: withNameGroup(r.name, dst), google: Boolean(r.google_resource_name) })).filter(c => c.after && c.after !== c.before);
  if (!apply) return { ok: true, from: src, to: dst, count: changes.length, samples: changes.slice(0, 5).map(({ before, after }) => ({ before, after })) };
  const now = new Date().toISOString();
  for (let i = 0; i < changes.length; i += 50) {
    await db.batch(changes.slice(i, i + 50).map(c => db.prepare('UPDATE contacts_book_entries SET name=?,group_label=?,local_dirty=?,updated_at=? WHERE id=?').bind(c.after, nameGroup(c.after), c.google || linked ? 1 : 0, now, c.id)));
  }
  return { ok: true, from: src, to: dst, count: changes.length, applied: true };
}
// ---------- 이름 일괄 바꾸기(예: 「중.국」 → 「중국」) ----------
export function replaceInName(name, find, to) {
  return String(name || '').split(find).join(to).replace(/\.{2,}/g, '.').replace(/^\.+|\.+$/g, '').trim().slice(0, 80);
}
export async function replaceNames(db, ownerKeys, find, to, { apply = false, ids = null, linked = false } = {}) {
  const needle = String(find || '');
  const repl = String(to ?? '').slice(0, 40);
  if (!needle.trim() || needle.length > 40) return { ok: false, code: 'FIND_REQUIRED' };
  const rows = (await db.prepare(`SELECT id,name,google_resource_name FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND deleted=0 AND instr(name,?)>0 ORDER BY name LIMIT 2000`).bind(...ownerKeys, needle).all()).results || [];
  let matches = rows.map(r => ({ id: r.id, before: r.name, after: replaceInName(r.name, needle, repl), google: Boolean(r.google_resource_name) })).filter(m => m.after && m.after !== m.before);
  if (!apply) return { ok: true, find: needle, to: repl, count: matches.length, matches: matches.map(({ id, before, after }) => ({ id, before, after })) };
  if (Array.isArray(ids)) { const pick = new Set(ids.map(String)); matches = matches.filter(m => pick.has(m.id)); }
  const now = new Date().toISOString();
  for (let i = 0; i < matches.length; i += 50) {
    await db.batch(matches.slice(i, i + 50).map(m => db.prepare('UPDATE contacts_book_entries SET name=?,group_label=?,local_dirty=?,updated_at=? WHERE id=?').bind(m.after, nameGroup(m.after), m.google || linked ? 1 : 0, now, m.id)));
  }
  return { ok: true, find: needle, to: repl, count: matches.length, applied: true };
}

// 예전에 분류 없이 들어온 연락처에 이름 앞 단어로 분류를 채운다(한 번만, 이름은 그대로).
async function backfillGroups(db, ownerKeys) {
  const rows = (await db.prepare(`SELECT id,name FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND group_label='' AND instr(name,'.')>1 LIMIT 3000`).bind(...ownerKeys).all()).results || [];
  const updates = rows.map(r => [r.id, nameGroup(r.name)]).filter(([, g]) => g);
  for (let i = 0; i < updates.length; i += 80) await db.batch(updates.slice(i, i + 80).map(([id, g]) => db.prepare('UPDATE contacts_book_entries SET group_label=? WHERE id=?').bind(g, id)));
  return updates.length;
}

// ---------- 돌봄(목양 노트) — 본인만 보며 Google 로 보내지 않는다 ----------
export const CARE_KINDS = Object.freeze({ call: '전화', text: '문자', visit: '심방', meet: '만남', prayer: '기도제목', other: '기타' });
const LAST_LABELS = Object.freeze({ call: '통화', text: '문자', visit: '심방', meet: '만남', other: '기타' });
const isoDay = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null;
const todayIso = (now = new Date()) => { const t = kstToday(now); return `${t.y}-${String(t.m).padStart(2, '0')}-${String(t.d).padStart(2, '0')}`; };
export async function careTargets(db, ownerKeys, { now = new Date() } = {}) {
  const rows = (await db.prepare(`SELECT c.id,c.name,c.group_label,c.phones,
      (SELECT MAX(n.happened_on) FROM contacts_book_care_notes n WHERE n.entry_id=c.id AND n.kind<>'prayer') AS last_on,
      (SELECT n.kind FROM contacts_book_care_notes n WHERE n.entry_id=c.id AND n.kind<>'prayer' ORDER BY n.happened_on DESC, n.created_at DESC LIMIT 1) AS last_kind,
      (SELECT n.note FROM contacts_book_care_notes n WHERE n.entry_id=c.id AND n.kind='prayer' ORDER BY n.happened_on DESC, n.created_at DESC LIMIT 1) AS prayer
    FROM contacts_book_care_targets t JOIN contacts_book_entries c ON c.id=t.entry_id
    WHERE t.owner_key IN (${inList(ownerKeys)}) AND c.deleted=0`).bind(...ownerKeys).all()).results || [];
  const today = Date.parse(`${todayIso(now)}T00:00:00Z`);
  return rows.map(r => {
    let phone = ''; try { phone = JSON.parse(r.phones || '[]')[0]?.value || ''; } catch {}
    const daysSince = r.last_on ? Math.round((today - Date.parse(`${r.last_on}T00:00:00Z`)) / 86400000) : null;
    return { entryId: r.id, name: r.name, group: r.group_label, phone, lastOn: r.last_on || null, lastKind: r.last_kind ? (CARE_KINDS[r.last_kind] || r.last_kind) : null, daysSince, prayer: r.prayer || '' };
  }).sort((a, b) => (b.daysSince ?? 1e9) - (a.daysSince ?? 1e9) || a.name.localeCompare(b.name, 'ko'));
}
export async function setCareTargets(db, ownerKey, ownerKeys, { entryIds = [], group = '', on = true } = {}) {
  let ids = (Array.isArray(entryIds) ? entryIds : []).map(String).filter(id => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 3000);
  if (group) ids = ids.concat(((await db.prepare(`SELECT id FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)}) AND deleted=0 AND group_label=?`).bind(...ownerKeys, String(group)).all()).results || []).map(r => r.id));
  if (ids.length) {
    const owned = new Set(((await db.prepare(`SELECT id FROM contacts_book_entries WHERE owner_key IN (${inList(ownerKeys)})`).bind(...ownerKeys).all()).results || []).map(r => r.id));
    ids = [...new Set(ids)].filter(id => owned.has(id));
  }
  const now = new Date().toISOString();
  for (let i = 0; i < ids.length; i += 80) {
    await db.batch(ids.slice(i, i + 80).map(id => on
      ? db.prepare('INSERT OR IGNORE INTO contacts_book_care_targets (entry_id,owner_key,added_at) VALUES (?,?,?)').bind(id, ownerKey, now)
      : db.prepare('DELETE FROM contacts_book_care_targets WHERE entry_id=?').bind(id)));
  }
  return ids.length;
}
export function careDueList(targets, thresholdDays = 90) {
  return targets.filter(t => t.daysSince === null || t.daysSince >= thresholdDays);
}

// ---------- 축복 문자 보냄 이력·보내는 사람/고정 문구 ----------
// 기념일 행 id 는 동기화 때 새로 만들어지므로, 이력은 (연락처, 종류, 해당 날짜)로 묶는다.
export const greetingKey = (entryId, kind, date) => `${entryId}|${kind}|${date}`;
async function greetingsIndex(db, ownerKeys, upcoming) {
  const map = new Map();
  if (!upcoming.length) return map;
  const dates = [...new Set(upcoming.map(u => u.date))];
  const rows = (await db.prepare(`SELECT entry_id,kind,occurrence,channel,sent_at FROM contacts_book_greetings WHERE owner_key IN (${inList(ownerKeys)}) AND occurrence IN (${inList(dates)}) ORDER BY sent_at`).bind(...ownerKeys, ...dates).all()).results || [];
  for (const r of rows) {
    const k = greetingKey(r.entry_id, r.kind, r.occurrence);
    const cur = map.get(k);
    map.set(k, { at: r.sent_at, channel: r.channel, count: (cur?.count || 0) + 1 });
  }
  return map;
}
export async function loadPrefs(db, ownerKeys) {
  const row = await db.prepare(`SELECT signature,footer FROM contacts_book_prefs WHERE owner_key IN (${inList(ownerKeys)}) ORDER BY updated_at DESC LIMIT 1`).bind(...ownerKeys).first();
  return { signature: row?.signature || '', footer: row?.footer || '' };
}
export const GREETING_CHANNELS = Object.freeze({ sms: '문자', copy: '복사', kakao: '카카오톡', manual: '직접 표시' });

// 같은 주소가 여러 번 등록돼 있어도(두 로그인 계정이 각각 등록한 경우 등) 목록에는 하나만 — 주소록 권한·연결된 것을 우선.
export function dedupeAccounts(rows) {
  const best = new Map();
  const score = a => (hasGoogleContactsScope(a.scopes) ? 4 : 0) + (a.connection_status === 'connected' ? 2 : 0);
  for (const a of rows) {
    const key = String(a.email_address || '').toLowerCase();
    const cur = best.get(key);
    if (!cur || score(a) > score(cur) || (score(a) === score(cur) && Number(a.id) < Number(cur.id))) best.set(key, a);
  }
  return [...best.values()].sort((x, y) => String(x.email_address).localeCompare(String(y.email_address)))
    .map(a => ({ id: Number(a.id), email: a.email_address, status: a.connection_status, contactsScope: hasGoogleContactsScope(a.scopes) }));
}
async function linkSummary(db, owner, keys) {
  if (!owner) return [];
  const links = await ensureLinks(db, owner, keys);
  const counts = new Map(((await db.prepare(`SELECT google_account_id AS id, COUNT(*) AS n FROM contacts_book_entries WHERE owner_key IN (${inList(keys)}) AND deleted=0 AND google_account_id IS NOT NULL GROUP BY google_account_id`).bind(...keys).all()).results || []).map(r => [Number(r.id), Number(r.n)]));
  const out = [];
  for (const l of links) {
    const a = await db.prepare('SELECT email_address FROM mail_accounts WHERE id=?').bind(l.account_id).first();
    out.push({ accountId: Number(l.account_id), email: a?.email_address || '(삭제된 계정)', isDefault: Number(owner.google_account_id) === Number(l.account_id), lastSyncAt: l.last_pull_at || null, error: l.last_error || '', contacts: counts.get(Number(l.account_id)) || 0, pulling: Boolean(l.pull_state) });
  }
  return out;
}

// ---------- HTTP ----------
export async function handleContacts(request, env) {
  const url = new URL(request.url);
  if (url.pathname !== CONTACTS_PREFIX && !url.pathname.startsWith(`${CONTACTS_PREFIX}/`)) return null;
  const origin = request.headers.get('origin');
  if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: '허용되지 않은 요청입니다.', code: 'ORIGIN_DENIED' }, 403);
  if (request.method === 'OPTIONS') return new Response(null, { status: 204 });
  if (!env.DB) return json({ error: '데이터베이스가 연결되지 않았습니다.', code: 'DB_UNAVAILABLE' }, 503);
  // EKODI-CMD-AUTH-12485: 외부 AI 위임 토큰은 위임 권한을 확인하는 명령 게이트웨이(/api/ekodi/commands)로만 접근한다.
  if (delegatedClientFromClaims(bearerTokenClaims(request)).kind === 'delegated') return json({ error: '외부 AI 연결은 에코디 명령 경로와 위임 권한으로만 주소록을 사용할 수 있습니다.', code: 'DELEGATED_TOKEN_USE_COMMAND_GATEWAY' }, 403);
  const actor = await mailActor(request, env);
  if (!actor) return json({ error: '로그인이 필요합니다.', code: 'AUTH_REQUIRED' }, 401);
  // EKODI-MAIL-HUB-ACCESS-001: 주소록은 최고관리자 전용(MAIL_HUB_ACCESS=members 로 되돌림).
  if (mailHubDenied(actor, env)) return json({ error: MAIL_HUB_DENIED_MESSAGE, code: MAIL_HUB_DENIED_CODE }, 403);
  await ensureContactsSchema(env.DB);
  const keys = personKeysOf(actor);
  const owner = await upsertOwner(env.DB, actor);
  const path = url.pathname.slice(CONTACTS_PREFIX.length) || '/';

  if (request.method === 'GET' && (path === '/' || path === '')) {
    await backfillGroups(env.DB, keys);
    const entries = await loadEntries(env.DB, keys);
    const careIds = ((await env.DB.prepare(`SELECT entry_id FROM contacts_book_care_targets WHERE owner_key IN (${inList(keys)})`).bind(...keys).all()).results || []).map(r => r.entry_id);
    // 명단에 '최근 연락(통화·문자…)' 날짜를 붙인다 — 에코디에 남은 돌봄 기록 기준(기도제목 제외).
    const notes = (await env.DB.prepare(`SELECT entry_id,kind,happened_on FROM contacts_book_care_notes WHERE owner_key IN (${inList(keys)}) AND kind<>'prayer' ORDER BY happened_on DESC, created_at DESC LIMIT 20000`).bind(...keys).all()).results || [];
    const last = new Map();
    for (const n of notes) if (!last.has(n.entry_id)) last.set(n.entry_id, { on: n.happened_on, kind: n.kind, label: LAST_LABELS[n.kind] || CARE_KINDS[n.kind] || n.kind });
    for (const e of entries) e.lastContact = last.get(e.id) || null;
    const accounts = (await env.DB.prepare(`SELECT a.id,a.email_address,a.connection_status,c.scopes FROM mail_accounts a LEFT JOIN mail_credentials c ON c.account_id=a.id WHERE a.enabled=1 AND a.provider='gmail' AND a.owner_type='person' AND a.owner_key IN (${inList(keys)}) ORDER BY a.email_address`).bind(...keys).all()).results || [];
    const days = Math.min(366, Math.max(1, Number(url.searchParams.get('days')) || 60));
    const upcoming = upcomingEvents(entries, { days, pastDays: 6 });
    const sent = await greetingsIndex(env.DB, keys, upcoming);
    for (const u of upcoming) u.sent = sent.get(greetingKey(u.entryId, u.kind, u.date)) || null;
    const prefs = await loadPrefs(env.DB, keys);
    return json({ ok: true, me: actor.email, entries, careIds, upcoming, prefs, today: kstToday(),
      google: { linkedAccountId: owner?.google_account_id || null, autoSync: Boolean(owner?.auto_sync ?? 1), lastSyncAt: owner?.last_pull_at || null, lastError: owner?.last_error || '',
        accounts: dedupeAccounts(accounts),
        links: await linkSummary(env.DB, owner, keys) },
      reminders: { push: operatorPushEmails(env).includes(actor.email), time: '매일 08:00' } });
  }
  if (request.method === 'POST' && (path === '/' || path === '')) {
    const entry = normalizeEntry(await readJson(request));
    if (!entry) return json({ error: '이름을 입력해 주세요.', code: 'INVALID_ENTRY' }, 400);
    const count = await env.DB.prepare(`SELECT COUNT(*) AS n FROM contacts_book_entries WHERE owner_key IN (${inList(keys)})`).bind(...keys).first();
    if (Number(count?.n || 0) >= MAX_ENTRIES) return json({ error: '주소록 최대 건수에 도달했습니다.', code: 'CONTACTS_LIMIT' }, 409);
    const id = crypto.randomUUID();
    await writeEntry(env.DB, { id, ownerKey: actor.userId, entry, dirty: Boolean(owner?.google_account_id) });
    return json({ ok: true, id }, 201);
  }
  const idMatch = path.match(/^\/([0-9a-f-]{36})$/i);
  if (idMatch && (request.method === 'PUT' || request.method === 'DELETE')) {
    const row = await env.DB.prepare(`SELECT * FROM contacts_book_entries WHERE id=? AND owner_key IN (${inList(keys)}) AND deleted=0`).bind(idMatch[1], ...keys).first();
    if (!row) return json({ error: '연락처를 찾을 수 없습니다.', code: 'NOT_FOUND' }, 404);
    if (request.method === 'DELETE') {
      if (row.google_resource_name) await env.DB.prepare('UPDATE contacts_book_entries SET deleted=1,local_dirty=1,updated_at=? WHERE id=?').bind(new Date().toISOString(), row.id).run();
      else await env.DB.batch(deleteEntryStatements(env.DB, row.id));
      return json({ ok: true });
    }
    const entry = normalizeEntry(await readJson(request));
    if (!entry) return json({ error: '이름을 입력해 주세요.', code: 'INVALID_ENTRY' }, 400);
    await writeEntry(env.DB, { id: row.id, ownerKey: row.owner_key, entry, dirty: Boolean(row.google_resource_name || owner?.google_account_id) });
    return json({ ok: true, id: row.id });
  }
  if (request.method === 'POST' && path === '/prefs') {
    const body = await readJson(request);
    await env.DB.prepare(`INSERT INTO contacts_book_prefs (owner_key,signature,footer,updated_at) VALUES (?,?,?,?) ON CONFLICT(owner_key) DO UPDATE SET signature=excluded.signature,footer=excluded.footer,updated_at=excluded.updated_at`)
      .bind(actor.userId, clean(body?.signature, 60), clean(body?.footer, 200), new Date().toISOString()).run();
    return json({ ok: true, prefs: await loadPrefs(env.DB, keys) });
  }
  if (request.method === 'GET' && path === '/roster-birthdays') {
    // 명부는 기관 자료라, 주소록 공개 범위 설정과 상관없이 언제나 최고관리자에게만 보낸다.
    if (!isMailHubSuperAdmin(actor, env)) return json({ error: MAIL_HUB_DENIED_MESSAGE, code: MAIL_HUB_DENIED_CODE }, 403);
    const days = Math.min(366, Math.max(1, Number(url.searchParams.get('days')) || 60));
    let roster; try { roster = await rosterPeople(env); } catch (error) { console.error('Roster birthdays failed', error?.message || 'error'); roster = { people: [], failed: ['church', 'mission'] }; }
    const upcoming = rosterUpcoming(roster.people, { days, pastDays: 6 });
    const sent = await greetingsIndex(env.DB, keys, upcoming);
    for (const u of upcoming) u.sent = sent.get(greetingKey(u.entryId, u.kind, u.date)) || null;
    return json({ ok: true, upcoming, failed: roster.failed });
  }
  if (request.method === 'GET' && path === '/greetings') {
    const rows = (await env.DB.prepare(`SELECT g.id,g.entry_id,g.kind,g.occurrence,g.channel,g.message,g.sent_at,c.name FROM contacts_book_greetings g LEFT JOIN contacts_book_entries c ON c.id=g.entry_id WHERE g.owner_key IN (${inList(keys)}) ORDER BY g.sent_at DESC LIMIT 200`).bind(...keys).all()).results || [];
    const names = rows.some(r => ROSTER_ID.test(r.entry_id)) && isMailHubSuperAdmin(actor, env) ? new Map((await rosterPeople(env).catch(() => ({ people: [] }))).people.map(p => [p.id, p.name])) : new Map();
    return json({ ok: true, history: rows.map(r => ({ id: r.id, entryId: r.entry_id, name: r.name || names.get(r.entry_id) || '(삭제된 연락처)', kind: r.kind, kindLabel: EVENT_KINDS[r.kind] || r.kind, occurrence: r.occurrence, channel: r.channel, channelLabel: GREETING_CHANNELS[r.channel] || r.channel, message: r.message, sentAt: r.sent_at })) });
  }
  if (request.method === 'POST' && path === '/greetings') {
    const body = await readJson(request);
    const rosterId = ROSTER_ID.test(String(body?.entryId || '')) && isMailHubSuperAdmin(actor, env) ? String(body.entryId) : '';
    const row = rosterId ? { id: rosterId } : await env.DB.prepare(`SELECT id FROM contacts_book_entries WHERE id=? AND owner_key IN (${inList(keys)})`).bind(String(body?.entryId || ''), ...keys).first();
    if (!row) return json({ error: '연락처를 찾을 수 없습니다.', code: 'NOT_FOUND' }, 404);
    const kind = Object.hasOwn(EVENT_KINDS, body?.kind) ? body.kind : 'other';
    const occurrence = isoDay(body?.occurrence);
    if (!occurrence) return json({ error: '기념일 날짜가 필요합니다.', code: 'INVALID_OCCURRENCE' }, 400);
    const channel = Object.hasOwn(GREETING_CHANNELS, body?.channel) ? body.channel : 'manual';
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    await env.DB.batch([
      env.DB.prepare('INSERT INTO contacts_book_greetings (id,owner_key,entry_id,kind,occurrence,channel,message,sent_at) VALUES (?,?,?,?,?,?,?,?)').bind(id, actor.userId, row.id, kind, occurrence, channel, clean(body?.message, 1000), now),
      // 돌봄 기록에도 '문자'로 남긴다(명단의 최근 연락일과 같은 기준). 명부의 분은 주소록 연락처가 아니라 남기지 않는다.
      ...(rosterId ? [] : [env.DB.prepare('INSERT INTO contacts_book_care_notes (id,entry_id,owner_key,kind,note,happened_on,created_at) VALUES (?,?,?,?,?,?,?)').bind(crypto.randomUUID(), row.id, actor.userId, 'text', `${EVENT_KINDS[kind] || '기념일'} 축복 문자(${GREETING_CHANNELS[channel]})`, todayIso(), now)]),
    ]);
    return json({ ok: true, id, sent: { at: now, channel } }, 201);
  }
  const greetingDel = path.match(/^\/greetings\/([0-9a-f-]{36})$/i);
  if (greetingDel && request.method === 'DELETE') {
    await env.DB.prepare(`DELETE FROM contacts_book_greetings WHERE id=? AND owner_key IN (${inList(keys)})`).bind(greetingDel[1], ...keys).run();
    return json({ ok: true });
  }
  if (request.method === 'POST' && path === '/bulk-delete') {
    const body = await readJson(request);
    const ids = [...new Set((Array.isArray(body?.ids) ? body.ids : []).map(String).filter(id => /^[0-9a-f-]{36}$/i.test(id)))].slice(0, 3000);
    if (!ids.length) return json({ error: '삭제할 명단을 골라 주세요.', code: 'NOTHING_SELECTED' }, 400);
    let deleted = 0, googlePending = 0;
    const nowIso = new Date().toISOString();
    for (let i = 0; i < ids.length; i += 80) {
      const chunk = ids.slice(i, i + 80);
      const rows = (await env.DB.prepare(`SELECT id,google_resource_name FROM contacts_book_entries WHERE owner_key IN (${inList(keys)}) AND deleted=0 AND id IN (${inList(chunk)})`).bind(...keys, ...chunk).all()).results || [];
      const statements = [];
      for (const r of rows) {
        // 구글에 있는 연락처는 '삭제 예정'으로 표시 → 다음 동기화가 그 계정에서 지운 뒤 완전히 없앤다.
        if (r.google_resource_name) { statements.push(env.DB.prepare('UPDATE contacts_book_entries SET deleted=1,local_dirty=1,updated_at=? WHERE id=?').bind(nowIso, r.id)); googlePending += 1; }
        else statements.push(...deleteEntryStatements(env.DB, r.id));
        deleted += 1;
      }
      if (statements.length) await env.DB.batch(statements);
    }
    return json({ ok: true, deleted, googlePending });
  }
  if (request.method === 'POST' && path === '/names/replace') {
    const body = await readJson(request);
    const r = await replaceNames(env.DB, keys, body?.find, body?.to, { apply: body?.apply === true, ids: Array.isArray(body?.ids) ? body.ids.slice(0, 2000) : null, linked: Boolean(owner?.google_account_id) });
    return r.ok ? json(r) : json({ error: '바꿀 글자를 입력해 주세요(40자 이내).', code: r.code }, 400);
  }
  if (request.method === 'POST' && path === '/groups/rename') {
    const body = await readJson(request);
    const r = await renameGroup(env.DB, keys, body?.from, body?.to, { apply: body?.apply === true, linked: Boolean(owner?.google_account_id) });
    return r.ok ? json(r) : json({ error: '바꿀 분류를 골라 주세요.', code: r.code }, 400);
  }
  if (request.method === 'GET' && path === '/care') {
    const threshold = Math.min(730, Math.max(7, Number(url.searchParams.get('days')) || 90));
    const targets = await careTargets(env.DB, keys);
    return json({ ok: true, threshold, targets, due: careDueList(targets, threshold).length, kinds: CARE_KINDS });
  }
  if (request.method === 'POST' && path === '/care/targets') {
    const body = await readJson(request);
    const n = await setCareTargets(env.DB, actor.userId, keys, { entryIds: body?.entryIds, group: clean(body?.group, 30), on: body?.on !== false });
    return json({ ok: true, changed: n });
  }
  const careEntry = path.match(/^\/([0-9a-f-]{36})\/care$/i);
  if (careEntry) {
    const row = await env.DB.prepare(`SELECT id FROM contacts_book_entries WHERE id=? AND owner_key IN (${inList(keys)}) AND deleted=0`).bind(careEntry[1], ...keys).first();
    if (!row) return json({ error: '연락처를 찾을 수 없습니다.', code: 'NOT_FOUND' }, 404);
    if (request.method === 'GET') {
      const notes = (await env.DB.prepare('SELECT id,kind,note,happened_on FROM contacts_book_care_notes WHERE entry_id=? ORDER BY happened_on DESC, created_at DESC LIMIT 50').bind(row.id).all()).results || [];
      const target = await env.DB.prepare('SELECT 1 AS on_ FROM contacts_book_care_targets WHERE entry_id=?').bind(row.id).first();
      return json({ ok: true, target: Boolean(target), notes: notes.map(n => ({ id: n.id, kind: n.kind, kindLabel: CARE_KINDS[n.kind] || n.kind, note: n.note, on: n.happened_on })) });
    }
    if (request.method === 'POST') {
      const body = await readJson(request);
      const kind = Object.hasOwn(CARE_KINDS, body?.kind) ? body.kind : 'other';
      const on = isoDay(body?.on) || todayIso();
      const id = crypto.randomUUID();
      await env.DB.batch([
        env.DB.prepare('INSERT INTO contacts_book_care_notes (id,entry_id,owner_key,kind,note,happened_on,created_at) VALUES (?,?,?,?,?,?,?)').bind(id, row.id, actor.userId, kind, clean(body?.note, 1000), on, new Date().toISOString()),
        env.DB.prepare('INSERT OR IGNORE INTO contacts_book_care_targets (entry_id,owner_key,added_at) VALUES (?,?,?)').bind(row.id, actor.userId, new Date().toISOString()),
      ]);
      return json({ ok: true, id }, 201);
    }
  }
  const careNote = path.match(/^\/care\/notes\/([0-9a-f-]{36})$/i);
  if (careNote && request.method === 'DELETE') {
    await env.DB.prepare(`DELETE FROM contacts_book_care_notes WHERE id=? AND owner_key IN (${inList(keys)})`).bind(careNote[1], ...keys).run();
    return json({ ok: true });
  }
  if (request.method === 'POST' && path === '/google/link') {
    const body = await readJson(request);
    const nowIso = new Date().toISOString();
    await ensureLinks(env.DB, owner, keys);
    if (body?.accountId === null) {
      await env.DB.batch([env.DB.prepare('DELETE FROM contacts_book_links WHERE owner_key=?').bind(owner.owner_key), env.DB.prepare('UPDATE contacts_book_owners SET google_account_id=NULL,sync_token=NULL,pull_state=NULL,updated_at=? WHERE owner_key=?').bind(nowIso, owner.owner_key)]);
      return json({ ok: true, linked: false });
    }
    const account = await googleAccountFor(env.DB, keys, body?.accountId);
    if (!account) return json({ error: '본인의 Google 계정을 선택해 주세요.', code: 'ACCOUNT_NOT_FOUND' }, 404);
    if (body?.remove === true) {
      await env.DB.prepare('DELETE FROM contacts_book_links WHERE owner_key=? AND account_id=?').bind(owner.owner_key, account.id).run();
      if (Number(owner.google_account_id) === Number(account.id)) {
        const next = await env.DB.prepare('SELECT account_id FROM contacts_book_links WHERE owner_key=? ORDER BY account_id LIMIT 1').bind(owner.owner_key).first();
        await env.DB.prepare('UPDATE contacts_book_owners SET google_account_id=?,updated_at=? WHERE owner_key=?').bind(next?.account_id ?? null, nowIso, owner.owner_key).run();
      }
      return json({ ok: true, removed: Number(account.id) });
    }
    await env.DB.prepare("INSERT OR IGNORE INTO contacts_book_links (owner_key,account_id,last_error,created_at) VALUES (?,?,'',?)").bind(owner.owner_key, account.id, nowIso).run();
    const autoSync = body?.autoSync === false ? 0 : 1;
    // 기본 계정 = 새로 만든 연락처가 올라갈 계정. 다른 계정의 동기화 상태는 그대로 둔다.
    if (body?.makeDefault !== false || !owner.google_account_id) await env.DB.prepare('UPDATE contacts_book_owners SET google_account_id=?,auto_sync=?,updated_at=? WHERE owner_key=?').bind(account.id, autoSync, nowIso, owner.owner_key).run();
    else await env.DB.prepare('UPDATE contacts_book_owners SET auto_sync=?,updated_at=? WHERE owner_key=?').bind(autoSync, nowIso, owner.owner_key).run();
    await env.DB.prepare(`UPDATE contacts_book_entries SET local_dirty=1 WHERE owner_key IN (${inList(keys)}) AND google_resource_name IS NULL AND deleted=0`).bind(...keys).run();
    return json({ ok: true, linked: true, accountId: Number(account.id) });
  }
  if (request.method === 'POST' && path === '/google/sync') {
    const fresh = await env.DB.prepare('SELECT * FROM contacts_book_owners WHERE owner_key=?').bind(owner.owner_key).first();
    try {
      const result = await syncOwner(env, fresh);
      if (!result.ok) return json({ error: result.code === 'CONTACTS_SCOPE_REQUIRED' ? 'Google 주소록 권한 연결이 필요합니다.' : 'Google 계정을 먼저 선택해 주세요.', code: result.code }, 409);
      return json(result);
    } catch (error) {
      const message = String(error?.code || error?.message || 'sync_error').slice(0, 200);
      await env.DB.prepare('UPDATE contacts_book_owners SET last_error=? WHERE owner_key=?').bind(message, owner.owner_key).run();
      const status = Number(error?.status) === 403 ? 502 : (Number(error?.status) || 502);
      return json({ error: /People API has not been used|SERVICE_DISABLED|disabled/i.test(String(error?.message)) ? 'Google Cloud 에서 People API 사용 설정이 필요합니다.' : 'Google 주소록 동기화 중 오류가 발생했습니다.', code: /disabled|SERVICE_DISABLED|has not been used/i.test(String(error?.message)) ? 'PEOPLE_API_DISABLED' : 'CONTACTS_SYNC_FAILED' }, status >= 400 && status < 600 ? status : 502);
    }
  }
  return json({ error: '찾을 수 없는 주소록 요청입니다.', code: 'NOT_FOUND' }, 404);
}
