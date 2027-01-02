// 온라인 동의 · 내 명부 연락처(MEMBER-CONSENT-001, 2027-01-03 소유자 지시).
// - 에코디교회 정관 제9조의2(제직회 결의 + 교인 동의), 에코디선교회 정관 제22조의3(운영위원회 결의 + 회원 동의) 개정안의 절차를 웹에서 진행한다.
// - 개인별 링크를 연 사람이 명부에 등록된 전화번호를 직접 입력하고 자필로 서명해야 제출된다. 둘 중 하나만으로는 받지 않는다.
// - 본인은 같은 화면(개인 링크 또는 연결된 로그인 계정)에서 명부의 연락처만 즉시 고칠 수 있다. 원본은 구글시트 명부다.
// - 재적 수는 동의 절차를 시작한 때의 명부로 고정한다. 답이 없으면 동의로 세지 않는다.
// - 마감 전에는 관리자에게도 찬반 내역을 보내지 않는다(제출 여부와 요구 수만 보인다).
// 표는 비공개 D1에 둔다. 링크 값·서명은 로그에 남기지 않고, 변경 기록의 전화번호는 가운데를 가린다.
import { SHEET_LEDGERS, readLedger, updateLedgerRow, sheetLedgerSession } from './sheet-ledger-admin.js';
import { kstToday, normalizePhone } from './church-roster-care.js';

export const MEMBER_CONSENT_PATH = '/member-consent';
export const CONSENT_ORGS = Object.freeze({
  ekodichurch: Object.freeze({ key: 'ekodichurch', label: '에코디교회', member: '교인', body: '제직회', meeting: '공동의회', rule: '정관 제9조의2', minMembers: 1, page: 'https://ekodi.kr/ekodichurch/consent',
    exclusions: ['정관의 변경', '목사의 청빙과 장로·안수집사·권사의 선거', '연간 예산과 결산의 승인', '부동산의 취득·처분·담보 제공과 금전의 차입', '교단·노회의 변경, 합병과 해산', '예배·성례·임직·권징과 상회가 지시한 사항'] }),
  ekodimission: Object.freeze({ key: 'ekodimission', label: '에코디선교회', member: '회원', body: '운영위원회', meeting: '이사회', rule: '정관 제22조의3', minMembers: 5, page: 'https://ekodi.kr/ekodimission/consent',
    exclusions: ['정관의 변경', '합병·해산과 잔여재산의 처분', '임원의 임면과 운영위원의 선임', '연간 예산과 결산의 승인', '금전의 차입과 기본재산의 취득·처분·담보 제공'] }),
});
const SCHEMA = Object.freeze([
  `CREATE TABLE IF NOT EXISTS member_consents (id TEXT PRIMARY KEY, org TEXT NOT NULL, title TEXT NOT NULL, content_json TEXT NOT NULL, content_sha256 TEXT NOT NULL, total INTEGER NOT NULL, opened_at TEXT NOT NULL, closes_at TEXT NOT NULL, cancelled_at TEXT, cancel_reason TEXT, created_by TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS member_consents_org ON member_consents(org, opened_at)`,
  // consent_id 가 빈 값이면 「연락처 수정」 전용 개인 링크다.
  `CREATE TABLE IF NOT EXISTS member_consent_people (id TEXT PRIMARY KEY, org TEXT NOT NULL, consent_id TEXT NOT NULL DEFAULT '', seq INTEGER NOT NULL DEFAULT 0, person_key TEXT NOT NULL, name TEXT NOT NULL, token TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, answer TEXT, wants_meeting INTEGER NOT NULL DEFAULT 0, phone TEXT, phone_shared INTEGER NOT NULL DEFAULT 0, strokes_json TEXT, signed_sha256 TEXT, answered_at TEXT, created_at TEXT NOT NULL)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS member_consent_people_once ON member_consent_people(consent_id, person_key) WHERE consent_id<>''`,
  // 개인 링크를 연 사람이 직접 연결한 로그인 계정. 연결하면 마이페이지에서도 본인 연락처를 고칠 수 있다.
  `CREATE TABLE IF NOT EXISTS member_roster_accounts (org TEXT NOT NULL, email TEXT NOT NULL, person_key TEXT NOT NULL, name TEXT NOT NULL, linked_at TEXT NOT NULL, PRIMARY KEY(org, email))`,
  `CREATE TABLE IF NOT EXISTS member_consent_events (id INTEGER PRIMARY KEY AUTOINCREMENT, org TEXT NOT NULL, consent_id TEXT NOT NULL DEFAULT '', person_key TEXT NOT NULL DEFAULT '', action TEXT NOT NULL, actor TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS member_consent_events_org ON member_consent_events(org, created_at)`,
]);
const ready = new WeakSet();
async function ensureSchema(db) {
  if (!db) throw fail(503, 'CONSENT_STORAGE_UNAVAILABLE', '동의 저장소를 사용할 수 없습니다. 잠시 뒤 다시 시도해 주세요.');
  if (ready.has(db)) return;
  await db.batch(SCHEMA.map(q => db.prepare(q)));
  ready.add(db);
}
const fail = (status, code, message) => Object.assign(new Error(message), { status, code });
const reply = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-ekodi-route': 'member-consent' } });
const clean = v => typeof v === 'string' ? v.normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim() : '';
const hex = buffer => [...new Uint8Array(buffer)].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256 = async text => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const CONTACT_DAYS = 30;

/** 휴대폰 번호(국내 01x 또는 + 국제번호). 아니면 빈 값. */
export function memberPhone(value) {
  const v = normalizePhone(clean(value)) || '';
  return /^01\d{8,9}$/.test(v) || v.startsWith('+') ? v : '';
}
export const maskPhone = value => { const v = String(value || ''); return v.length < 8 ? '' : `${v.slice(0, 3)}-****-${v.slice(-4)}`; };

/** 벡터 서명 검사(0~1000 × 0~400). 점 하나만 찍은 것은 받지 않는다. */
export function validSignature(value) {
  if (!Array.isArray(value) || !value.length || value.length > 80) return null;
  let points = 0, minX = 1000, maxX = 0;
  for (const stroke of value) {
    if (!Array.isArray(stroke) || !stroke.length) return null;
    for (const p of stroke) {
      if (!Array.isArray(p) || p.length !== 2 || !Number.isInteger(p[0]) || !Number.isInteger(p[1]) || p[0] < 0 || p[0] > 1000 || p[1] < 0 || p[1] > 400) return null;
      minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]);
      if (++points > 6000) return null;
    }
  }
  return points >= 8 && maxX - minX >= 40 ? value : null;
}

const ageOn = (birth, today) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth || ''); if (!m) return null; return Number(today.slice(0, 4)) - Number(m[1]) - (today.slice(5) < `${m[2]}-${m[3]}` ? 1 : 0); };
const keyOf = values => values.교인번호 ? `id:${values.교인번호}` : `name:${values.이름}`;
const ledgerOf = org => SHEET_LEDGERS[`roster/${org}`];

/** 명부에서 동의권이 있는 사람과 빠진 사람(이유)을 나눈다. */
export function votersFromRoster(org, rows, today = kstToday()) {
  const voters = [], excluded = [], seen = new Map();
  for (const { values } of rows) {
    const age = ageOn(values.생년월일, today);
    const reason = org === 'ekodichurch'
      ? (values.상태 !== '재적' ? `상태 ${values.상태 || '미입력'}` : values.신급 !== '세례교인(입교인)' ? '세례교인(입교인)이 아님' : age !== null && age < 18 ? '18세 미만' : '')
      : (values.상태 !== '활동' ? `상태 ${values.상태 || '미입력'}` : values.구분 !== '정회원' ? `구분 ${values.구분 || '미입력'}` : '');
    if (reason) { excluded.push({ name: values.이름, reason }); continue; }
    const key = keyOf(values);
    seen.set(key, (seen.get(key) || 0) + 1);
    voters.push({ key, name: values.이름, phone: memberPhone(values.연락처) });
  }
  return { voters, excluded, duplicates: [...new Set(voters.filter(v => seen.get(v.key) > 1).map(v => v.name))] };
}

/** 확정 기준: 재적 2분의 1 이상 동의 + 동의가 반대보다 많음 + 회의 요구가 재적 3분의 1 미만. */
export function consentResult({ total, yes, no, meeting }) {
  const toMeeting = total > 0 && meeting * 3 >= total;
  return { total, yes, no, silent: total - yes - no, meeting, needed: Math.ceil(total / 2), toMeeting, passed: !toMeeting && total > 0 && yes * 2 >= total && yes > no };
}
const phaseOf = (consent, answered, now) => consent.cancelled_at ? 'cancelled' : now.toISOString() >= consent.closes_at || answered >= consent.total ? 'closed' : 'open';
// 알린 날의 다음 날부터 days일이 꽉 차는 날의 자정(한국시간)까지.
export const closesAt = (now, days) => { const [y, m, d] = kstToday(now).split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + days + 1) - 9 * 3600e3).toISOString(); };

const FIELDS = Object.freeze({ title: ['안건 이름', 120, true], content: ['안건 내용', 5000, true], reason: ['추진 이유', 2000, true], budget: ['예산과 재원', 1000, true], interest: ['이해관계', 1000, true], resolved_on: ['결의한 날', 10, true] });
export function validateConsentDraft(body, now = new Date()) {
  const out = {};
  for (const [k, [label, max, required]] of Object.entries(FIELDS)) {
    out[k] = clean(body?.[k]);
    if (required && !out[k]) return { error: `${label}을(를) 입력해 주세요.` };
    if ([...out[k]].length > max) return { error: `${label}은(는) ${max}자까지 적을 수 있습니다.` };
  }
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(out.resolved_on) || Number.isNaN(Date.parse(out.resolved_on)) || out.resolved_on > kstToday(now)) return { error: '결의한 날은 오늘이나 지난 날짜로 적어 주세요.' };
  const days = Number(body?.days ?? 7);
  if (!Number.isInteger(days) || days < 7 || days > 60) return { error: '동의 기간은 7일에서 60일 사이로 정해 주세요.' };
  if (body?.allowed !== true) return { error: '회의에서 정해야 하는 안건이 아닌지 확인하고 표시해 주세요.' };
  return { value: out, days };
}

const event = (db, { org, consentId = '', key = '', action, actor, detail = '', at }) => db.prepare('INSERT INTO member_consent_events (org,consent_id,person_key,action,actor,detail,created_at) VALUES (?,?,?,?,?,?,?)').bind(org, consentId, key, action, actor, detail, at);
const all = async statement => (await statement.all())?.results || [];
const insertPerson = (db, p) => db.prepare('INSERT INTO member_consent_people (id,org,consent_id,seq,person_key,name,token,token_hash,expires_at,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(), p.org, p.consentId, p.seq, p.key, p.name, p.token, p.hash, p.expires, p.at);

async function rosterPerson(ctx, org, key) {
  const access = await ctx.sheetsAccess(), ledger = ledgerOf(org), sheet = await readLedger(access, ledger, ctx.fetcher);
  const hits = sheet.rows.filter(r => keyOf(r.values) === key);
  if (hits.length !== 1) throw fail(409, 'ROSTER_PERSON_NOT_FOUND', '명부에서 본인 정보를 찾지 못했습니다. 관리자에게 알려 주세요.');
  const phone = memberPhone(hits[0].values.연락처);
  return { access, ledger, row: hits[0], phone, shared: Boolean(phone) && sheet.rows.some(r => r !== hits[0] && memberPhone(r.values.연락처) === phone) };
}
/** 본인 연락처만 바꾼다. 명부의 다른 칸은 그대로 둔다. */
async function changePhone(ctx, { org, key, consentId = '', actor }, body) {
  const phone = memberPhone(body?.phone);
  if (!phone) throw fail(422, 'PHONE_INVALID', '휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)');
  const person = await rosterPerson(ctx, org, key);
  if (phone !== person.phone) {
    // 대신 적어 둔 번호라는 메모는 본인 번호로 바꾸면 맞지 않으므로 함께 지운다.
    const values = { ...person.row.values, 연락처: phone };
    if (values.비고 === '연락처는 정찬균 목사 번호') values.비고 = '';
    await updateLedgerRow(person.access, person.ledger, person.row.row, values, person.row.values, ctx.fetcher);
    await event(ctx.db, { org, consentId, key, action: 'phone_changed', actor, detail: `${maskPhone(person.phone) || '없음'} → ${maskPhone(phone)}`, at: ctx.now.toISOString() }).run();
  }
  return reply({ ok: true, phone_masked: maskPhone(phone), changed: phone !== person.phone });
}

async function loginEmail(request, ctx) {
  const token = /^Bearer\s+(\S+)$/i.exec(request.headers.get('authorization') || '')?.[1] || '';
  if (token.split('.').length !== 3) throw fail(401, 'LOGIN_REQUIRED', '로그인이 필요합니다.');
  let user;
  try { user = await ctx.supabaseJson('/auth/v1/user', token); }
  catch (error) { throw [401, 403].includes(Number(error?.status)) ? fail(401, 'LOGIN_EXPIRED', '로그인이 만료되었습니다. 다시 로그인해 주세요.') : fail(503, 'LOGIN_UNAVAILABLE', '로그인을 확인하지 못했습니다. 잠시 뒤 다시 시도해 주세요.'); }
  if (!user?.email || !(user.email_confirmed_at || user.confirmed_at)) throw fail(403, 'EMAIL_NOT_CONFIRMED', '이메일이 확인된 계정으로 로그인해 주세요.');
  return String(user.email).toLowerCase();
}

async function signerView(ctx, person) {
  const org = CONSENT_ORGS[person.org], roster = await rosterPerson(ctx, person.org, person.person_key);
  const view = { ok: true, org: { key: org.key, label: org.label, member: org.member, body: org.body, meeting: org.meeting, rule: org.rule }, me: { name: person.name, phone_masked: maskPhone(roster.phone), phone_shared: roster.shared, answer: person.answer || '', answered_at: person.answered_at || '' } };
  if (!person.consent_id) return view;
  const consent = await ctx.db.prepare('SELECT * FROM member_consents WHERE id=?').bind(person.consent_id).first();
  const people = await all(ctx.db.prepare('SELECT answer,wants_meeting FROM member_consent_people WHERE consent_id=?').bind(person.consent_id));
  const answered = people.filter(p => p.answer).length, phase = phaseOf(consent, answered, ctx.now);
  view.consent = { ...JSON.parse(consent.content_json), content_sha256: consent.content_sha256, opened_at: consent.opened_at, closes_at: consent.closes_at, total: consent.total, answered, phase, cancel_reason: consent.cancel_reason || '' };
  if (phase === 'closed') view.consent.result = resultOf(consent, people);
  return view;
}
const resultOf = (consent, people) => consentResult({ total: consent.total, yes: people.filter(p => p.answer === 'yes').length, no: people.filter(p => p.answer === 'no').length, meeting: people.filter(p => Number(p.wants_meeting)).length });

async function submit(ctx, person, body) {
  if (!person.consent_id) throw fail(404, 'NO_CONSENT', '동의할 안건이 없는 링크입니다.');
  const view = await signerView(ctx, person);
  if (person.answer) throw fail(409, 'ALREADY_ANSWERED', '이미 제출하셨습니다.');
  if (view.consent.phase !== 'open') throw fail(409, 'CONSENT_CLOSED', view.consent.phase === 'cancelled' ? '취소된 안건입니다.' : '동의 기간이 끝났습니다.');
  if (!['yes', 'no'].includes(body?.answer)) throw fail(422, 'ANSWER_REQUIRED', '동의 또는 반대를 골라 주세요.');
  if (body.confirmed !== true || body.content_sha256 !== view.consent.content_sha256) throw fail(422, 'CONFIRM_REQUIRED', '안건을 읽고 본인임을 확인하는 칸에 표시해 주세요.');
  const phone = memberPhone(body.phone);
  if (!phone) throw fail(422, 'PHONE_INVALID', '휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)');
  const strokes = validSignature(body.signature);
  if (!strokes) throw fail(422, 'SIGNATURE_REQUIRED', '서명란에 이름을 자필로 써 주세요.');
  const roster = await rosterPerson(ctx, person.org, person.person_key);
  if (!roster.phone) throw fail(409, 'PHONE_NOT_REGISTERED', '명부에 전화번호가 없습니다. 본인 번호를 먼저 저장해 주세요.');
  if (phone !== roster.phone) throw fail(409, 'PHONE_MISMATCH', '명부에 등록된 번호와 다릅니다. 번호가 바뀌었으면 위에서 먼저 수정해 주세요.');
  const at = ctx.now.toISOString();
  // 한 사람이 한 번만: 답이 비어 있고 안건이 아직 열려 있을 때만 바뀐다.
  const done = await ctx.db.prepare(`UPDATE member_consent_people SET answer=?,wants_meeting=?,phone=?,phone_shared=?,strokes_json=?,signed_sha256=?,answered_at=?
    WHERE id=? AND token_hash=? AND answer IS NULL AND EXISTS (SELECT 1 FROM member_consents c WHERE c.id=consent_id AND c.cancelled_at IS NULL AND c.closes_at>?)`)
    .bind(body.answer, body.wants_meeting === true ? 1 : 0, phone, roster.shared ? 1 : 0, JSON.stringify(strokes), view.consent.content_sha256, at, person.id, person.token_hash, at).run();
  if (Number(done?.meta?.changes ?? 0) !== 1) throw fail(409, 'ALREADY_ANSWERED', '이미 제출했거나 마감된 안건입니다. 화면을 새로 고쳐 확인해 주세요.');
  await event(ctx.db, { org: person.org, consentId: person.consent_id, key: person.person_key, action: 'answered', actor: 'member', detail: '전화번호 확인 · 자필서명', at }).run();
  return reply(await signerView(ctx, { ...person, answer: body.answer, answered_at: at }), 201);
}

async function signerRoute(request, tail, ctx) {
  const token = request.headers.get('x-ekodi-consent-token') || '';
  if (!TOKEN.test(token)) throw fail(401, 'LINK_INVALID', '링크가 올바르지 않습니다. 받으신 링크 전체를 다시 열어 주세요.');
  const person = await ctx.db.prepare('SELECT * FROM member_consent_people WHERE token_hash=?').bind(await sha256(token)).first();
  if (!person) throw fail(404, 'LINK_INVALID', '쓸 수 없는 링크입니다. 새 링크를 받았다면 새 링크로 열어 주세요.');
  const expired = ctx.now.toISOString() >= person.expires_at;
  if (expired && !(request.method === 'GET' && person.consent_id)) throw fail(410, 'LINK_EXPIRED', '링크 사용 기간이 지났습니다. 관리자에게 새 링크를 요청해 주세요.');
  if (request.method === 'GET' && !tail) return reply(await signerView(ctx, person));
  const body = request.method === 'POST' ? await request.json().catch(() => null) : null;
  if (!body) throw fail(405, 'METHOD_NOT_ALLOWED', '요청 방식이 올바르지 않습니다.');
  const target = { org: person.org, key: person.person_key, consentId: person.consent_id, actor: 'member_link' };
  if (tail === '/phone') return changePhone(ctx, target, body);
  if (tail === '/account') {
    const email = await loginEmail(request, ctx), at = ctx.now.toISOString();
    const held = await ctx.db.prepare('SELECT person_key FROM member_roster_accounts WHERE org=? AND email=?').bind(person.org, email).first();
    if (held && held.person_key !== person.person_key) throw fail(409, 'ACCOUNT_IN_USE', '이 로그인 계정은 이미 다른 분의 명부에 연결되어 있습니다.');
    await ctx.db.batch([ctx.db.prepare('INSERT INTO member_roster_accounts (org,email,person_key,name,linked_at) VALUES (?,?,?,?,?) ON CONFLICT(org,email) DO NOTHING').bind(person.org, email, person.person_key, person.name, at),
      event(ctx.db, { org: person.org, key: person.person_key, action: 'account_linked', actor: 'member_link', at })]);
    return reply({ ok: true });
  }
  if (!tail) return submit(ctx, person, body);
  throw fail(404, 'NOT_FOUND', '없는 주소입니다.');
}

/** 로그인한 본인: 직접 연결한 계정이거나, 회원명부에 관리자가 적어 둔 이메일이 로그인 이메일과 같을 때. */
async function meRoute(request, org, tail, ctx) {
  const email = await loginEmail(request, ctx);
  const linked = await ctx.db.prepare('SELECT person_key,name FROM member_roster_accounts WHERE org=? AND email=?').bind(org, email).first();
  let key = linked?.person_key || '';
  if (!key && ledgerOf(org).columns.includes('이메일')) {
    const rows = (await readLedger(await ctx.sheetsAccess(), ledgerOf(org), ctx.fetcher)).rows.filter(r => r.values.이메일.toLowerCase() === email);
    if (rows.length === 1) key = keyOf(rows[0].values);
  }
  const o = CONSENT_ORGS[org];
  if (!key) return reply({ ok: true, linked: false, org: { key: org, label: o.label, member: o.member } });
  if (request.method === 'POST' && tail === '/phone') return changePhone(ctx, { org, key, actor: 'member_login' }, await request.json().catch(() => null));
  if (request.method !== 'GET' || tail) throw fail(405, 'METHOD_NOT_ALLOWED', '요청 방식이 올바르지 않습니다.');
  const person = await rosterPerson(ctx, org, key);
  const open = await all(ctx.db.prepare(`SELECT p.token,c.title,c.closes_at FROM member_consent_people p JOIN member_consents c ON c.id=p.consent_id WHERE p.org=? AND p.person_key=? AND p.answer IS NULL AND c.cancelled_at IS NULL AND c.closes_at>? ORDER BY c.opened_at`).bind(org, key, ctx.now.toISOString()));
  return reply({ ok: true, linked: true, org: { key: org, label: o.label, member: o.member }, me: { name: person.row.values.이름, phone_masked: maskPhone(person.phone), phone_shared: person.shared }, open: open.map(x => ({ title: x.title, closes_at: x.closes_at, link: `${o.page}#${x.token}` })) });
}

function adminConsent(consent, people, now) {
  const answered = people.filter(p => p.answer).length, phase = phaseOf(consent, answered, now), org = CONSENT_ORGS[consent.org];
  return { id: consent.id, ...JSON.parse(consent.content_json), opened_at: consent.opened_at, closes_at: consent.closes_at, created_by: consent.created_by, total: consent.total, answered, phase, cancel_reason: consent.cancel_reason || '', content_sha256: consent.content_sha256,
    ...(phase === 'closed' ? { result: resultOf(consent, people) } : {}),
    people: people.map(p => ({ id: p.id, name: p.name, done: Boolean(p.answer), answered_at: p.answered_at || '', link: phase === 'open' && !p.answer ? `${org.page}#${p.token}` : '',
      // 마감 전에는 누가 어떻게 답했는지 관리자에게도 보내지 않는다.
      ...(phase === 'closed' && p.answer ? { answer: p.answer, wants_meeting: Boolean(Number(p.wants_meeting)), phone_masked: maskPhone(p.phone), phone_shared: Boolean(Number(p.phone_shared)), signature: JSON.parse(p.strokes_json || '[]') } : {}) })) };
}
async function adminRoute(request, org, tail, ctx) {
  const ledger = ledgerOf(org), auth = await sheetLedgerSession(request, ledger, { supabaseJson: ctx.supabaseJson });
  if (auth.error) throw fail(auth.error.status, auth.error.code, auth.error.message);
  const actor = auth.session.email, o = CONSENT_ORGS[org], at = ctx.now.toISOString(), { db } = ctx;
  const roster = async () => { const sheet = await readLedger(await ctx.sheetsAccess(), ledger, ctx.fetcher); return { ...votersFromRoster(org, sheet.rows, kstToday(ctx.now)), rows: sheet.rows }; };
  const list = async () => {
    const consents = await all(db.prepare('SELECT * FROM member_consents WHERE org=? ORDER BY opened_at DESC LIMIT 50').bind(org));
    const people = consents.length ? await all(db.prepare(`SELECT * FROM member_consent_people WHERE consent_id IN (SELECT id FROM member_consents WHERE org=? ORDER BY opened_at DESC LIMIT 50) ORDER BY seq`).bind(org)) : [];
    return consents.map(c => adminConsent(c, people.filter(p => p.consent_id === c.id), ctx.now));
  };
  const overview = async () => {
    const r = await roster();
    const changes = await all(db.prepare(`SELECT e.detail,e.created_at,COALESCE((SELECT p.name FROM member_consent_people p WHERE p.org=e.org AND p.person_key=e.person_key LIMIT 1),'') AS name FROM member_consent_events e WHERE e.org=? AND e.action='phone_changed' ORDER BY e.id DESC LIMIT 20`).bind(org));
    return { ok: true, org: { key: org, label: o.label, member: o.member, body: o.body, meeting: o.meeting, rule: o.rule, minMembers: o.minMembers, exclusions: o.exclusions }, voters: r.voters.map(v => ({ key: v.key, name: v.name, has_phone: Boolean(v.phone), shared: Boolean(v.phone) && r.voters.filter(x => x.phone === v.phone).length > 1 })),
      excluded: r.excluded, duplicates: r.duplicates, members: r.rows.map(x => ({ key: keyOf(x.values), name: x.values.이름 })), consents: await list(), phone_changes: changes };
  };
  if (request.method === 'GET' && !tail) return reply(await overview());
  if (request.method !== 'POST') throw fail(405, 'METHOD_NOT_ALLOWED', '요청 방식이 올바르지 않습니다.');
  const body = await request.json().catch(() => null);
  if (!body) throw fail(400, 'BAD_REQUEST', '입력 형식이 올바르지 않습니다.');
  if (!tail) {
    const draft = validateConsentDraft(body, ctx.now);
    if (draft.error) throw fail(422, 'VALIDATION_FAILED', draft.error);
    const r = await roster();
    if (r.duplicates.length) throw fail(409, 'DUPLICATE_MEMBERS', `명부에 같은 이름이 있어 구분할 수 없습니다: ${r.duplicates.join(', ')}. 명부의 이름을 구분되게 고쳐 주세요.`);
    if (r.voters.length < o.minMembers) throw fail(409, 'NOT_ENOUGH_MEMBERS', `동의할 ${o.member}이 ${o.minMembers}명 이상이어야 합니다. 지금은 ${r.voters.length}명입니다.`);
    const id = crypto.randomUUID(), closes = closesAt(ctx.now, draft.days), json = JSON.stringify(draft.value);
    const people = await Promise.all(r.voters.map(async (v, i) => { const token = newToken(); return { org, consentId: id, seq: i + 1, key: v.key, name: v.name, token, hash: await sha256(token), expires: closes, at }; }));
    const sha = await sha256(JSON.stringify({ org, id, closes, total: people.length, content: draft.value }));
    await db.batch([db.prepare('INSERT INTO member_consents (id,org,title,content_json,content_sha256,total,opened_at,closes_at,created_by) VALUES (?,?,?,?,?,?,?,?,?)').bind(id, org, draft.value.title, json, sha, people.length, at, closes, actor),
      ...people.map(p => insertPerson(db, p)), event(db, { org, consentId: id, action: 'opened', actor, detail: `재적 ${people.length}명`, at })]);
    return reply(await overview(), 201);
  }
  if (tail === '/contact-link') {
    const member = (await roster()).rows.filter(x => keyOf(x.values) === clean(body.key));
    if (member.length !== 1) throw fail(409, 'ROSTER_PERSON_NOT_FOUND', '명부에서 한 분으로 찾을 수 없습니다. 같은 이름이 있는지 확인해 주세요.');
    const key = keyOf(member[0].values), name = member[0].values.이름, token = newToken();
    // 새 링크를 만들면 그 사람의 이전 연락처 링크는 쓸 수 없게 된다.
    await db.batch([db.prepare(`DELETE FROM member_consent_people WHERE org=? AND person_key=? AND consent_id=''`).bind(org, key),
      insertPerson(db, { org, consentId: '', seq: 0, key, name, token, hash: await sha256(token), expires: new Date(ctx.now.getTime() + CONTACT_DAYS * 864e5).toISOString(), at }), event(db, { org, key, action: 'contact_link', actor, at })]);
    return reply({ ok: true, name, link: `${o.page}#${token}`, days: CONTACT_DAYS }, 201);
  }
  const m = /^\/([0-9a-f-]{36})\/(cancel|reissue)$/.exec(tail);
  const consent = m && await db.prepare('SELECT * FROM member_consents WHERE id=? AND org=?').bind(m[1], org).first();
  if (!consent) throw fail(404, 'NOT_FOUND', '안건을 찾을 수 없습니다.');
  const people = await all(db.prepare('SELECT * FROM member_consent_people WHERE consent_id=?').bind(consent.id));
  if (phaseOf(consent, people.filter(p => p.answer).length, ctx.now) !== 'open') throw fail(409, 'CONSENT_CLOSED', '이미 끝난 안건입니다.');
  if (m[2] === 'cancel') {
    const reason = clean(body.reason).slice(0, 300);
    if (!reason) throw fail(422, 'REASON_REQUIRED', '취소하는 이유를 적어 주세요.');
    await db.batch([db.prepare('UPDATE member_consents SET cancelled_at=?,cancel_reason=? WHERE id=? AND cancelled_at IS NULL').bind(at, reason, consent.id), event(db, { org, consentId: consent.id, action: 'cancelled', actor, detail: reason, at })]);
  } else {
    const person = people.find(p => p.id === body.person && !p.answer);
    if (!person) throw fail(409, 'ALREADY_ANSWERED', '이미 제출한 분이거나 명단에 없는 분입니다.');
    const token = newToken();
    await db.batch([db.prepare('UPDATE member_consent_people SET token=?,token_hash=? WHERE id=? AND answer IS NULL').bind(token, await sha256(token), person.id), event(db, { org, consentId: consent.id, key: person.person_key, action: 'link_reissued', actor, at })]);
  }
  return reply(await overview());
}

// deps: { db, supabaseJson(path, token, init), sheetsAccess(), fetch?, now? }
export async function handleMemberConsent(request, subpath, deps) {
  const m = /^\/member-consent\/(sign|me\/(ekodichurch|ekodimission)|admin\/(ekodichurch|ekodimission))((?:\/[a-z0-9-]+){0,2})\/?$/.exec(String(subpath || ''));
  if (!m) return null;
  const ctx = { db: deps.db, supabaseJson: deps.supabaseJson, sheetsAccess: deps.sheetsAccess, fetcher: deps.fetch || fetch, now: deps.now || new Date() };
  try {
    await ensureSchema(ctx.db);
    return m[1] === 'sign' ? await signerRoute(request, m[4], ctx) : m[2] ? await meRoute(request, m[2], m[4], ctx) : await adminRoute(request, m[3], m[4], ctx);
  } catch (error) {
    const status = Number(error?.status) >= 400 && Number(error?.status) < 600 && error?.code ? Number(error.status) : 500;
    if (status >= 500) console.error('Member consent failed', error?.code || '', error?.message || error);
    const sheet = ['GOOGLE_REAUTH_REQUIRED', 'SHEET_LEDGER_ACCESS_DENIED', 'SHEET_LEDGER_SYNC_FAILED'].includes(error?.code);
    return reply({ ok: false, code: error?.code || 'MEMBER_CONSENT_FAILED', error: sheet ? '명부를 읽거나 저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' : status === 500 ? '처리하지 못했습니다. 잠시 뒤 다시 시도해 주세요.' : error.message }, sheet ? 503 : status);
  }
}
