// 청계면상인회 행사 현장 출석체크(QR) — 모든 상인회 행사 공통(2026-12-13 회장 지시).
//
// 흐름: 행사별 QR(https://ekodi.kr/cgma/checkin/?e=<행사코드>) → 상호(또는 성명) + 휴대폰 뒷 4자리 입력
//       → 정회원 명단(원본 구글시트 연도 탭 + '웹관리' 연락처 + '상가명부' 연락처)과 대조 → 출석 기록(D1).
// 원칙
//  - 명단은 어떤 응답에도 노출하지 않는다(자동완성·후보 목록 없음). 일치할 때만 본인 상호·성명을 돌려준다.
//  - 출석은 행사마다 관리자가 정한 시간(opens_at~closes_at)에만 열린다(사진으로 받은 QR로 원격 출석 방지).
//  - 같은 정회원은 한 번만 기록된다. 실패가 반복되면 같은 접속지에서 잠시 막는다.
//  - 명단에 연락처가 없는 정회원은 상호·성명이 정확히 같을 때만 '연락처 미확인'으로 기록해 관리자가 현장 확인한다.
//  - 관리(행사 만들기·현황·수동 출석·취소)는 청계면상인회 관리자 세션만 가능하다.
// 데이터: D1 cgma_checkin_events / cgma_checkin_records / cgma_checkin_failures (명단 원본은 저장하지 않음).

export const CGMA_CHECKIN_PATH = '/cgma-checkin';
export const CHECKIN_PUBLIC_URL = 'https://ekodi.kr/cgma/checkin/';
const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,39}$/;
// EKODI-PARTICIPATION-SUPERADMIN-002: 명단 밖 대신 등록·기록 수정·행사 삭제는 최고관리자 두 계정만(서버가 확인한 세션 이메일 기준).
const SUPERADMINS = new Set(['topmaster.joseph@gmail.com', 'joseph@ekodi.kr']);
const FAILURE_WINDOW_MS = 10 * 60 * 1000;
const FAILURE_LIMIT = 15;
const ROSTER_TTL_MS = 2 * 60 * 1000;

// 첫 공통 적용 행사: 제3회 정기총회(2026-12-17 목 15:00~16:00, 청계면 도시재생센터). 입장 1시간 전부터 종료 1시간 후까지 출석.
export const SEED_EVENTS = Object.freeze([
  Object.freeze({ slug:'assembly-2026', title:'제3회 청계면상인회 정기총회', place:'청계면 도시재생센터(BHC치킨 2층)',
    startsAt:'2026-12-17T15:00:00+09:00', opensAt:'2026-12-17T14:00:00+09:00', closesAt:'2026-12-17T17:00:00+09:00', allowGuest:1 }),
]);

const readySchemas = new WeakSet();
export async function ensureCheckinSchema(db) {
  if (readySchemas.has(db)) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_checkin_events (slug TEXT PRIMARY KEY, title TEXT NOT NULL, place TEXT NOT NULL DEFAULT '', starts_at TEXT NOT NULL, opens_at TEXT NOT NULL, closes_at TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'open', allow_guest INTEGER NOT NULL DEFAULT 1, created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL, updated_at TEXT NOT NULL)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_checkin_records (id TEXT PRIMARY KEY, event_slug TEXT NOT NULL, kind TEXT NOT NULL, member_no INTEGER, store TEXT NOT NULL DEFAULT '', name TEXT NOT NULL DEFAULT '', method TEXT NOT NULL, checked_at TEXT NOT NULL, actor TEXT NOT NULL DEFAULT '', dedupe_key TEXT NOT NULL)`),
    db.prepare(`CREATE UNIQUE INDEX IF NOT EXISTS cgma_checkin_records_dedupe ON cgma_checkin_records(event_slug, dedupe_key)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS cgma_checkin_failures (id INTEGER PRIMARY KEY AUTOINCREMENT, event_slug TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at TEXT NOT NULL)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS cgma_checkin_failures_ip ON cgma_checkin_failures(ip_hash, created_at)`),
    ...SEED_EVENTS.map(e => db.prepare(`INSERT OR IGNORE INTO cgma_checkin_events (slug,title,place,starts_at,opens_at,closes_at,status,allow_guest,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,'open',?,'seed',?,?)`)
      .bind(e.slug, e.title, e.place, e.startsAt, e.opensAt, e.closesAt, e.allowGuest, '2026-12-13T00:00:00Z', '2026-12-13T00:00:00Z')),
  ]);
  readySchemas.add(db);
}

// ── 순수 규칙(테스트 대상) ───────────────────────────────────────────────
export const normalizeKey = value => String(value ?? '').normalize('NFC').replace(/[\s()（）·.,\-_/]+/g, '').replace(/주식회사/g, '').toLowerCase();
export function phoneSuffixes(...values) {
  const out = new Set();
  for (const value of values) for (const part of String(value ?? '').split(/[\/,;|]|\s{2,}/)) {
    const digits = part.replace(/\D/g, '');
    if (digits.length >= 7) out.add(digits.slice(-4));
  }
  return [...out];
}
export function eventState(event, now = Date.now()) {
  if (!event) return 'missing';
  if (event.status === 'closed') return 'closed';
  const opens = Date.parse(event.opens_at ?? event.opensAt), closes = Date.parse(event.closes_at ?? event.closesAt);
  if (Number.isFinite(opens) && now < opens) return 'before';
  if (Number.isFinite(closes) && now > closes) return 'after';
  return 'open';
}
// roster: [{no, store, name, phones:[last4...]}]
export function matchMember(roster, query, last4) {
  const q = normalizeKey(query), pin = String(last4 ?? '').replace(/\D/g, '');
  if (q.length < 2 || pin.length !== 4) return { result:'invalid' };
  const exact = roster.filter(m => normalizeKey(m.store) === q || normalizeKey(m.name) === q);
  const loose = q.length >= 2 ? roster.filter(m => !exact.includes(m) && (normalizeKey(m.store).includes(q) || (normalizeKey(m.store).length >= 2 && q.includes(normalizeKey(m.store))))) : [];
  const verified = [...exact, ...loose].find(m => (m.phones || []).includes(pin));
  if (verified) return { result:'member', member:verified, method:'phone' };
  if (exact.some(m => (m.phones || []).length)) return { result:'mismatch' };
  // 연락처가 명단에 없는 정회원: 상호·성명이 정확히 같은 한 명일 때만 '연락처 미확인'으로 받는다.
  const unphoned = exact.filter(m => !(m.phones || []).length);
  if (unphoned.length === 1) return { result:'member', member:unphoned[0], method:'unverified' };
  if (loose.some(m => (m.phones || []).length)) return { result:'mismatch' };
  return { result:'not_member' };
}
export function buildRoster(members = [], stores = []) {
  const byNo = new Map(), byPair = new Map(), byStore = new Map();
  for (const s of stores) {
    if (s.memberNo) byNo.set(String(s.memberNo).replace(/\D/g, ''), s);
    byPair.set(normalizeKey(s.store) + '|' + normalizeKey(s.rep), s);
    const k = normalizeKey(s.store); if (k && !byStore.has(k)) byStore.set(k, s);
  }
  return members.filter(m => m.store || m.name).map(m => {
    const reg = byNo.get(String(m.no)) || byPair.get(normalizeKey(m.store) + '|' + normalizeKey(m.name)) || byStore.get(normalizeKey(m.store));
    return { no:Number(m.no) || null, store:String(m.store || '').trim(), name:String(m.name || '').trim(), phones:phoneSuffixes(m.phone, reg?.phone) };
  });
}
export function normalizeEventInput(body = {}) {
  const slug = String(body.slug || '').trim().toLowerCase();
  const title = String(body.title || '').trim().slice(0, 120);
  const place = String(body.place || '').trim().slice(0, 120);
  const iso = v => { const s = String(v || '').trim(); if (!s) return ''; const withZone = /([zZ]|[+-]\d\d:?\d\d)$/.test(s) ? s : s + (s.length <= 16 ? ':00' : '') + '+09:00'; const t = Date.parse(withZone); return Number.isFinite(t) ? withZone : ''; };
  const startsAt = iso(body.startsAt), opensAt = iso(body.opensAt) || (startsAt ? new Date(Date.parse(startsAt) - 3600e3).toISOString() : ''), closesAt = iso(body.closesAt) || (startsAt ? new Date(Date.parse(startsAt) + 3 * 3600e3).toISOString() : '');
  const status = body.status === 'closed' ? 'closed' : 'open';
  if (!SLUG_RE.test(slug) || !title || !startsAt || !opensAt || !closesAt || Date.parse(opensAt) >= Date.parse(closesAt)) return null;
  return { slug, title, place, startsAt, opensAt, closesAt, status, allowGuest:body.allowGuest === false || body.allowGuest === 0 ? 0 : 1 };
}
const publicEvent = row => row && ({ slug:row.slug, title:row.title, place:row.place, startsAt:row.starts_at, opensAt:row.opens_at, closesAt:row.closes_at, status:row.status, allowGuest:Boolean(row.allow_guest), state:eventState(row), url:`${CHECKIN_PUBLIC_URL}?e=${encodeURIComponent(row.slug)}` });

// ── 명단(짧은 메모리 캐시: 같은 워커 안에서 2분, 영구 저장 없음) ─────────────────────
let rosterCache = { at:0, roster:null };
async function loadRoster(deps, fresh = false) {
  if (!fresh && rosterCache.roster && Date.now() - rosterCache.at < ROSTER_TTL_MS) return rosterCache.roster;
  const { members, stores } = await deps.rosterSource();
  const roster = buildRoster(members, stores);
  rosterCache = { at:Date.now(), roster };
  return roster;
}
export function resetCheckinRosterCache() { rosterCache = { at:0, roster:null }; }

async function ipHash(request) {
  const ip = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for') || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ekodi:cgma-checkin:' + ip));
  return [...new Uint8Array(digest)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function handleCgmaCheckin(request, env, deps) {
  const url = new URL(request.url);
  const root = `${deps.base}${CGMA_CHECKIN_PATH}`;
  if (url.pathname !== root && !url.pathname.startsWith(root + '/')) return null;
  const reply = (data, status = 200) => { const r = deps.json(data, status); r.headers.set('cache-control', 'no-store'); return r; };
  const db = env.DB;
  if (!db) return reply({ error:'출석 DB를 사용할 수 없습니다.', code:'CGMA_CHECKIN_DB_UNAVAILABLE' }, 503);
  await ensureCheckinSchema(db);
  const rest = url.pathname.slice(root.length).replace(/\/+$/, '');
  const now = () => new Date().toISOString();
  const getEvent = slug => SLUG_RE.test(slug) ? db.prepare(`SELECT * FROM cgma_checkin_events WHERE slug=? AND status<>'deleted'`).bind(slug).first() : null;
  const body = async () => { try { return await request.json(); } catch { return {}; } };

  // ── 공개: 행사 안내 ──
  let m = rest.match(/^\/events\/([a-z0-9-]+)$/);
  if (m && request.method === 'GET') {
    const event = await getEvent(m[1]);
    if (!event) return reply({ error:'행사를 찾을 수 없습니다. QR을 다시 확인해 주세요.', code:'CGMA_CHECKIN_EVENT_NOT_FOUND' }, 404);
    const count = await db.prepare(`SELECT COUNT(*) AS n FROM cgma_checkin_records WHERE event_slug=?`).bind(event.slug).first();
    return reply({ ok:true, event:publicEvent(event), attendance:Number(count?.n || 0) });
  }
  // ── 공개: 정회원 출석 / 일반 참석 ──
  m = rest.match(/^\/events\/([a-z0-9-]+)\/(checkin|guest)$/);
  if (m && request.method === 'POST') {
    const event = await getEvent(m[1]);
    if (!event) return reply({ error:'행사를 찾을 수 없습니다.', code:'CGMA_CHECKIN_EVENT_NOT_FOUND' }, 404);
    const state = eventState(event);
    if (state !== 'open') return reply({ error:state === 'before' ? '아직 출석 시간이 아닙니다.' : '출석 시간이 끝났습니다.', code:'CGMA_CHECKIN_NOT_OPEN', state, event:publicEvent(event) }, 403);
    const ip = await ipHash(request);
    const since = new Date(Date.now() - FAILURE_WINDOW_MS).toISOString();
    const fails = await db.prepare(`SELECT COUNT(*) AS n FROM cgma_checkin_failures WHERE ip_hash=? AND created_at>?`).bind(ip, since).first();
    if (Number(fails?.n || 0) >= FAILURE_LIMIT) return reply({ error:'확인 실패가 많아 잠시 막았습니다. 10분 뒤 다시 시도하거나 현장 담당자에게 말씀해 주세요.', code:'CGMA_CHECKIN_LOCKED' }, 429);
    const input = await body();
    const fail = async (status, payload) => { await db.prepare(`INSERT INTO cgma_checkin_failures (event_slug,ip_hash,created_at) VALUES (?,?,?)`).bind(event.slug, ip, now()).run(); return reply(payload, status); };
    if (m[2] === 'guest') {
      if (!event.allow_guest) return reply({ error:'이 행사는 정회원만 출석합니다.', code:'CGMA_CHECKIN_GUEST_CLOSED' }, 403);
      const store = String(input.store || '').trim().slice(0, 60), name = String(input.name || '').trim().slice(0, 30);
      if (name.length < 2) return reply({ error:'성명을 입력해 주세요.', code:'CGMA_CHECKIN_INVALID' }, 400);
      const key = 'guest:' + normalizeKey(store) + '|' + normalizeKey(name);
      const at = now();
      const inserted = await db.prepare(`INSERT OR IGNORE INTO cgma_checkin_records (id,event_slug,kind,member_no,store,name,method,checked_at,actor,dedupe_key) VALUES (?,?,'guest',NULL,?,?,'self',?,'',?)`).bind(crypto.randomUUID(), event.slug, store, name, at, key).run();
      return reply({ ok:true, result:inserted?.meta?.changes ? 'checked' : 'already', kind:'guest', store, name, at });
    }
    let roster;
    try { roster = await loadRoster(deps); }
    catch (error) { console.error('CGMA checkin roster unavailable', error?.code || error?.message || error); return reply({ error:'정회원 명단을 지금 확인할 수 없습니다. 현장 담당자에게 출석을 요청해 주세요.', code:'CGMA_CHECKIN_ROSTER_UNAVAILABLE' }, 503); }
    const found = matchMember(roster, input.query, input.last4);
    if (found.result === 'invalid') return reply({ error:'상호(또는 성명)와 휴대폰 뒷 4자리를 입력해 주세요.', code:'CGMA_CHECKIN_INVALID' }, 400);
    if (found.result === 'mismatch') return fail(409, { error:'입력한 정보가 정회원 명단과 일치하지 않습니다. 휴대폰 뒷 4자리를 다시 확인해 주세요.', code:'CGMA_CHECKIN_MISMATCH' });
    if (found.result === 'not_member') return fail(404, { error:'정회원 명단에서 찾지 못했습니다.', code:'CGMA_CHECKIN_NOT_MEMBER', allowGuest:Boolean(event.allow_guest) });
    const member = found.member, at = now();
    const key = 'member:' + (member.no || normalizeKey(member.store) + '|' + normalizeKey(member.name));
    const inserted = await db.prepare(`INSERT OR IGNORE INTO cgma_checkin_records (id,event_slug,kind,member_no,store,name,method,checked_at,actor,dedupe_key) VALUES (?,?,'member',?,?,?,?,?,'',?)`)
      .bind(crypto.randomUUID(), event.slug, member.no, member.store, member.name, found.method, at, key).run();
    if (!inserted?.meta?.changes) {
      const prev = await db.prepare(`SELECT checked_at FROM cgma_checkin_records WHERE event_slug=? AND dedupe_key=?`).bind(event.slug, key).first();
      return reply({ ok:true, result:'already', kind:'member', store:member.store, name:member.name, at:prev?.checked_at || at });
    }
    return reply({ ok:true, result:'checked', kind:'member', store:member.store, name:member.name, at, method:found.method });
  }

  // ── 관리자 ──
  const auth = await deps.adminSession(request, env);
  if (!auth?.session) return auth?.response || reply({ authenticated:false }, 401);
  const actor = String(auth.session.email || '');
  const superadmin = SUPERADMINS.has(actor.trim().toLowerCase());
  const superOnly = () => reply({ error:'최고관리자만 할 수 있습니다.', code:'CGMA_CHECKIN_SUPERADMIN_REQUIRED' }, 403);
  if (rest === '/events' && request.method === 'GET') {
    const rows = await db.prepare(`SELECT e.*, (SELECT COUNT(*) FROM cgma_checkin_records r WHERE r.event_slug=e.slug) AS attendance FROM cgma_checkin_events e WHERE e.status<>'deleted' ORDER BY starts_at DESC LIMIT 100`).all();
    return reply({ ok:true, superadmin, events:(rows.results || []).map(row => ({ ...publicEvent(row), attendance:Number(row.attendance || 0) })) });
  }
  if (rest === '/events' && request.method === 'POST') {
    const event = normalizeEventInput(await body());
    if (!event) return reply({ error:'행사코드(영문 소문자·숫자·-), 행사명, 시작 시각을 확인해 주세요. 출석 시작은 종료보다 빨라야 합니다.', code:'CGMA_CHECKIN_EVENT_INVALID' }, 400);
    const at = now();
    await db.prepare(`INSERT INTO cgma_checkin_events (slug,title,place,starts_at,opens_at,closes_at,status,allow_guest,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(slug) DO UPDATE SET title=excluded.title, place=excluded.place, starts_at=excluded.starts_at, opens_at=excluded.opens_at, closes_at=excluded.closes_at, status=excluded.status, allow_guest=excluded.allow_guest, updated_at=excluded.updated_at`)
      .bind(event.slug, event.title, event.place, event.startsAt, event.opensAt, event.closesAt, event.status, event.allowGuest, actor, at, at).run();
    return reply({ ok:true, event:publicEvent(await getEvent(event.slug)) });
  }
  m = rest.match(/^\/events\/([a-z0-9-]+)\/records$/);
  if (m && request.method === 'GET') {
    const event = await getEvent(m[1]);
    if (!event) return reply({ error:'행사를 찾을 수 없습니다.', code:'CGMA_CHECKIN_EVENT_NOT_FOUND' }, 404);
    const rows = await db.prepare(`SELECT id,kind,member_no,store,name,method,checked_at,actor FROM cgma_checkin_records WHERE event_slug=? ORDER BY checked_at ASC`).bind(event.slug).all();
    const records = (rows.results || []).map((r, i) => ({ seq:i + 1, id:r.id, kind:r.kind, memberNo:r.member_no, store:r.store, name:r.name, method:r.method, at:r.checked_at, actor:r.actor }));
    let roster = [], rosterError = '';
    try { roster = await loadRoster(deps, url.searchParams.get('fresh') === '1'); } catch (error) { rosterError = '정회원 명단을 불러오지 못했습니다.'; console.error('CGMA checkin admin roster failed', error?.message || error); }
    const checked = new Set(records.filter(r => r.kind === 'member').map(r => String(r.memberNo)));
    return reply({ ok:true, event:publicEvent(event), records, rosterError,
      members:roster.map(r => ({ no:r.no, store:r.store, name:r.name, hasPhone:r.phones.length > 0, checked:checked.has(String(r.no)) })) });
  }
  m = rest.match(/^\/events\/([a-z0-9-]+)\/manual$/);
  if (m && request.method === 'POST') {
    const event = await getEvent(m[1]);
    if (!event) return reply({ error:'행사를 찾을 수 없습니다.', code:'CGMA_CHECKIN_EVENT_NOT_FOUND' }, 404);
    const input = await body();
    const roster = await loadRoster(deps).catch(() => []);
    const member = roster.find(r => String(r.no) === String(input.memberNo || ''));
    if (!member) return reply({ error:'정회원 번호를 찾을 수 없습니다.', code:'CGMA_CHECKIN_MEMBER_NOT_FOUND' }, 404);
    const at = now();
    const inserted = await db.prepare(`INSERT OR IGNORE INTO cgma_checkin_records (id,event_slug,kind,member_no,store,name,method,checked_at,actor,dedupe_key) VALUES (?,?,'member',?,?,?,'manual',?,?,?)`)
      .bind(crypto.randomUUID(), event.slug, member.no, member.store, member.name, at, actor, 'member:' + member.no).run();
    return reply({ ok:true, result:inserted?.meta?.changes ? 'checked' : 'already', store:member.store, name:member.name });
  }
  m = rest.match(/^\/events\/([a-z0-9-]+)$/);
  if (m && request.method === 'DELETE') {
    if (!superadmin) return superOnly();
    const event = await getEvent(m[1]);
    if (!event) return reply({ error:'행사를 찾을 수 없습니다.', code:'CGMA_CHECKIN_EVENT_NOT_FOUND' }, 404);
    // 처음 심어 둔 행사가 다시 살아나지 않도록 행은 'deleted' 표시로 남기고 출석 기록만 지운다. 같은 코드로 다시 만들면 새로 열린다.
    await db.batch([
      db.prepare(`DELETE FROM cgma_checkin_records WHERE event_slug=?`).bind(event.slug),
      db.prepare(`UPDATE cgma_checkin_events SET status='deleted', updated_at=? WHERE slug=?`).bind(now(), event.slug),
    ]);
    return reply({ ok:true, deleted:event.slug });
  }
  const person = input => { const store = String(input.store || '').trim(), name = String(input.name || '').trim(); return name.length < 1 || name.length > 30 || store.length > 60 || /[<>]/.test(store + name) ? null : { store, name }; };
  m = rest.match(/^\/events\/([a-z0-9-]+)\/people$/);
  if (m && request.method === 'POST') {
    if (!superadmin) return superOnly();
    const event = await getEvent(m[1]);
    if (!event) return reply({ error:'행사를 찾을 수 없습니다.', code:'CGMA_CHECKIN_EVENT_NOT_FOUND' }, 404);
    const p = person(await body());
    if (!p) return reply({ error:'성명을 확인해 주세요.', code:'CGMA_CHECKIN_INVALID' }, 400);
    const inserted = await db.prepare(`INSERT OR IGNORE INTO cgma_checkin_records (id,event_slug,kind,member_no,store,name,method,checked_at,actor,dedupe_key) VALUES (?,?,'guest',NULL,?,?,'manual',?,?,?)`)
      .bind(crypto.randomUUID(), event.slug, p.store, p.name, now(), actor, 'guest:' + normalizeKey(p.store) + '|' + normalizeKey(p.name)).run();
    return reply({ ok:true, result:inserted?.meta?.changes ? 'checked' : 'already', ...p });
  }
  m = rest.match(/^\/events\/([a-z0-9-]+)\/records\/([0-9a-f-]{36})$/);
  if (m && request.method === 'POST') {
    if (!superadmin) return superOnly();
    const p = person(await body());
    if (!p) return reply({ error:'성명을 확인해 주세요.', code:'CGMA_CHECKIN_INVALID' }, 400);
    const row = await db.prepare(`SELECT kind,dedupe_key FROM cgma_checkin_records WHERE event_slug=? AND id=?`).bind(m[1], m[2]).first();
    if (!row) return reply({ error:'출석 기록을 찾을 수 없습니다.', code:'CGMA_CHECKIN_RECORD_NOT_FOUND' }, 404);
    // 정회원 기록은 회원번호로 중복을 막으므로 열쇠를 그대로 두고 표기만 고친다.
    const key = row.kind === 'guest' ? 'guest:' + normalizeKey(p.store) + '|' + normalizeKey(p.name) : row.dedupe_key;
    try { await db.prepare(`UPDATE cgma_checkin_records SET store=?,name=?,dedupe_key=?,actor=? WHERE event_slug=? AND id=?`).bind(p.store, p.name, key, actor, m[1], m[2]).run(); }
    catch (error) { if (!/UNIQUE/i.test(String(error?.message || error))) throw error; return reply({ error:'같은 상호·성명의 출석 기록이 이미 있습니다.', code:'CGMA_CHECKIN_DUPLICATE' }, 409); }
    return reply({ ok:true, ...p });
  }
  if (m && request.method === 'DELETE') {
    const result = await db.prepare(`DELETE FROM cgma_checkin_records WHERE event_slug=? AND id=?`).bind(m[1], m[2]).run();
    return reply({ ok:true, deleted:Number(result?.meta?.changes || 0) });
  }
  return reply({ error:'출석 API 경로를 찾을 수 없습니다.', code:'CGMA_CHECKIN_NOT_FOUND' }, 404);
}
