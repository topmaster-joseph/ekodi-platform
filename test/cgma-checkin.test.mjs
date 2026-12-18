import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { matchMember, buildRoster, phoneSuffixes, eventState, normalizeEventInput, normalizeKey, handleCgmaCheckin, resetCheckinRosterCache, SEED_EVENTS } from '../cgma-checkin-api.js';
import { isCgmaCheckinPath, routeCgmaCheckin } from '../cgma-checkin-route.js';

const roster = buildRoster(
  [{ no:1, store:'청계식당', name:'홍길동', phone:'' }, { no:2, store:'비비큐 무안청계점', name:'김철수', phone:'010-1111-2222' }, { no:3, store:'주현상회', name:'주현', phone:'' }, { no:4, store:'목대분식', name:'이영희', phone:'' }],
  [{ store:'청계식당', rep:'홍길동', phone:'010-3501-8542', memberNo:'1' }, { store:'목대분식', rep:'이영희', phone:'' }],
);

test('roster joins phone suffixes from member sheet and store registry', () => {
  assert.deepEqual(roster.find(r => r.no === 1).phones, ['8542']);
  assert.deepEqual(roster.find(r => r.no === 2).phones, ['2222']);
  assert.deepEqual(phoneSuffixes('010-1234-5678 / 061-452-0000'), ['5678', '0000']);
  assert.equal(normalizeKey(' 주현 상회 '), '주현상회');
});

test('member check-in needs matching store/name and phone last 4', () => {
  assert.equal(matchMember(roster, '청계식당', '8542').member.no, 1);
  assert.equal(matchMember(roster, '홍길동', '8542').method, 'phone');
  assert.equal(matchMember(roster, '비비큐', '2222').member.no, 2, 'partial store name verified by phone');
  assert.equal(matchMember(roster, '청계식당', '0000').result, 'mismatch');
  assert.equal(matchMember(roster, '없는가게', '1234').result, 'not_member');
  assert.equal(matchMember(roster, '청', '8542').result, 'invalid');
  assert.equal(matchMember(roster, '청계식당', '85').result, 'invalid');
  // 연락처가 없는 정회원은 정확히 같을 때만 '연락처 미확인'
  assert.deepEqual([matchMember(roster, '주현', '1111').result, matchMember(roster, '주현', '1111').method], ['member', 'unverified']);
  assert.equal(matchMember(roster, '목대', '1111').result, 'not_member', 'partial name never passes without a phone');
});

test('event window and input validation', () => {
  const e = { status:'open', opens_at:'2026-12-17T14:00:00+09:00', closes_at:'2026-12-17T17:00:00+09:00' };
  assert.equal(eventState(e, Date.parse('2026-12-17T13:59:00+09:00')), 'before');
  assert.equal(eventState(e, Date.parse('2026-12-17T15:10:00+09:00')), 'open');
  assert.equal(eventState(e, Date.parse('2026-12-17T17:01:00+09:00')), 'after');
  assert.equal(eventState({ ...e, status:'closed' }, Date.parse('2026-12-17T15:10:00+09:00')), 'closed');
  const ok = normalizeEventInput({ slug:'monthly-2027-01', title:'1월 월례회', startsAt:'2027-01-14T15:00' });
  assert.equal(ok.startsAt, '2027-01-14T15:00:00+09:00');
  assert.equal(Date.parse(ok.opensAt), Date.parse('2027-01-14T14:00:00+09:00'));
  assert.equal(normalizeEventInput({ slug:'Bad Slug', title:'x', startsAt:'2027-01-14T15:00' }), null);
  assert.equal(SEED_EVENTS[0].slug, 'assembly-2026');
});

// ── in-memory D1 double good enough for the handler's statements ──
function fakeDb() {
  const events = new Map(), records = [], failures = [];
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    async run() {
      if (/INSERT OR IGNORE INTO cgma_checkin_events/.test(sql)) { if (!events.has(args[0])) events.set(args[0], { slug:args[0], title:args[1], place:args[2], starts_at:args[3], opens_at:args[4], closes_at:args[5], status:'open', allow_guest:args[6] }); return { meta:{ changes:1 } }; }
      if (/INSERT INTO cgma_checkin_events/.test(sql)) { events.set(args[0], { slug:args[0], title:args[1], place:args[2], starts_at:args[3], opens_at:args[4], closes_at:args[5], status:args[6], allow_guest:args[7] }); return { meta:{ changes:1 } }; }
      if (/INSERT OR IGNORE INTO cgma_checkin_records/.test(sql)) {
        const guest = /'guest'/.test(sql), manual = /'manual'/.test(sql);
        const row = guest ? { id:args[0], event_slug:args[1], kind:'guest', member_no:null, store:args[2], name:args[3], method:'self', checked_at:args[4], dedupe_key:args[5] }
          : manual ? { id:args[0], event_slug:args[1], kind:'member', member_no:args[2], store:args[3], name:args[4], method:'manual', checked_at:args[5], actor:args[6], dedupe_key:args[7] }
          : { id:args[0], event_slug:args[1], kind:'member', member_no:args[2], store:args[3], name:args[4], method:args[5], checked_at:args[6], dedupe_key:args[7] };
        if (records.some(r => r.event_slug === row.event_slug && r.dedupe_key === row.dedupe_key)) return { meta:{ changes:0 } };
        records.push(row); return { meta:{ changes:1 } };
      }
      if (/INSERT INTO cgma_checkin_failures/.test(sql)) { failures.push({ ip:args[1], at:args[2] }); return { meta:{ changes:1 } }; }
      if (/DELETE FROM cgma_checkin_records/.test(sql)) { const i = records.findIndex(r => r.event_slug === args[0] && r.id === args[1]); if (i >= 0) records.splice(i, 1); return { meta:{ changes:i >= 0 ? 1 : 0 } }; }
      return { meta:{ changes:0 } };
    },
    async first() {
      if (/FROM cgma_checkin_events WHERE slug=/.test(sql)) return events.get(args[0]) || null;
      if (/COUNT\(\*\) AS n FROM cgma_checkin_records/.test(sql)) return { n:records.filter(r => r.event_slug === args[0]).length };
      if (/COUNT\(\*\) AS n FROM cgma_checkin_failures/.test(sql)) return { n:failures.filter(f => f.ip === args[0] && f.at > args[1]).length };
      if (/SELECT checked_at FROM cgma_checkin_records/.test(sql)) return records.find(r => r.event_slug === args[0] && r.dedupe_key === args[1]) ? { checked_at:records.find(r => r.event_slug === args[0] && r.dedupe_key === args[1]).checked_at } : null;
      return null;
    },
    async all() {
      if (/FROM cgma_checkin_records WHERE event_slug=/.test(sql)) return { results:records.filter(r => r.event_slug === args[0]) };
      if (/FROM cgma_checkin_events e/.test(sql)) return { results:[...events.values()].map(e => ({ ...e, attendance:records.filter(r => r.event_slug === e.slug).length })) };
      return { results:[] };
    },
  });
  return { prepare:sql => stmt(sql), batch:async list => { for (const s of list) await s.run(); }, events, records, failures };
}
const BASE = '/api/control/storage/google';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers:{ 'content-type':'application/json' } });
function deps({ admin = false } = {}) {
  return { base:BASE, json, adminSession:async () => admin ? { session:{ email:'chair@example.kr' } } : { response:json({ authenticated:false }, 401) },
    rosterSource:async () => ({ members:[{ no:1, store:'청계식당', name:'홍길동', phone:'' }, { no:2, store:'목대분식', name:'이영희', phone:'' }], stores:[{ store:'청계식당', rep:'홍길동', phone:'010-3501-8542', memberNo:'1' }] }) };
}
const req = (path, method = 'GET', body) => new Request('https://ekodi.kr' + BASE + '/cgma-checkin' + path, { method, headers:{ 'content-type':'application/json', 'cf-connecting-ip':'203.0.113.7' }, body:body ? JSON.stringify(body) : undefined });

test('public flow: event info, member check-in once, wrong pin, guest, closed window', async () => {
  resetCheckinRosterCache();
  const db = fakeDb(), env = { DB:db };
  db.events.set('test-open', { slug:'test-open', title:'테스트', place:'', starts_at:new Date().toISOString(), opens_at:new Date(Date.now() - 3600e3).toISOString(), closes_at:new Date(Date.now() + 3600e3).toISOString(), status:'open', allow_guest:1 });
  let r = await handleCgmaCheckin(req('/events/test-open'), env, deps());
  assert.equal(r.status, 200); assert.equal((await r.json()).event.state, 'open');
  r = await handleCgmaCheckin(req('/events/test-open/checkin', 'POST', { query:'청계식당', last4:'8542' }), env, deps());
  let body = await r.json(); assert.equal(r.status, 200); assert.equal(body.result, 'checked'); assert.equal(body.name, '홍길동');
  r = await handleCgmaCheckin(req('/events/test-open/checkin', 'POST', { query:'홍길동', last4:'8542' }), env, deps());
  assert.equal((await r.json()).result, 'already');
  r = await handleCgmaCheckin(req('/events/test-open/checkin', 'POST', { query:'청계식당', last4:'1234' }), env, deps());
  body = await r.json(); assert.equal(r.status, 409); assert.doesNotMatch(JSON.stringify(body), /홍길동/, 'mismatch never reveals the member');
  r = await handleCgmaCheckin(req('/events/test-open/checkin', 'POST', { query:'외부인', last4:'1234' }), env, deps());
  assert.equal(r.status, 404); assert.equal((await r.json()).allowGuest, true);
  r = await handleCgmaCheckin(req('/events/test-open/guest', 'POST', { name:'손님', store:'' }), env, deps());
  assert.equal((await r.json()).kind, 'guest');
  assert.equal(db.records.length, 2);
  // seeded assembly event is closed before 2026-12-17 14:00 KST
  r = await handleCgmaCheckin(req('/events/assembly-2026/checkin', 'POST', { query:'청계식당', last4:'8542' }), env, deps());
  if (Date.now() < Date.parse('2026-12-17T14:00:00+09:00')) assert.equal(r.status, 403);
});

test('repeated failures lock the same address', async () => {
  resetCheckinRosterCache();
  const db = fakeDb(), env = { DB:db };
  db.events.set('lock-test', { slug:'lock-test', title:'t', place:'', starts_at:new Date().toISOString(), opens_at:new Date(Date.now() - 3600e3).toISOString(), closes_at:new Date(Date.now() + 3600e3).toISOString(), status:'open', allow_guest:1 });
  for (let i = 0; i < 15; i++) await handleCgmaCheckin(req('/events/lock-test/checkin', 'POST', { query:'청계식당', last4:'0000' }), env, deps());
  const r = await handleCgmaCheckin(req('/events/lock-test/checkin', 'POST', { query:'청계식당', last4:'8542' }), env, deps());
  assert.equal(r.status, 429);
});

test('admin endpoints require the CGMA admin session and manage events/attendance', async () => {
  resetCheckinRosterCache();
  const db = fakeDb(), env = { DB:db };
  let r = await handleCgmaCheckin(req('/events'), env, deps());
  assert.equal(r.status, 401);
  r = await handleCgmaCheckin(req('/events', 'POST', { slug:'monthly-2027-01', title:'1월 월례회', startsAt:'2027-01-14T15:00', place:'도시재생센터' }), env, deps({ admin:true }));
  const created = await r.json(); assert.equal(r.status, 200); assert.equal(created.event.url, 'https://ekodi.kr/cgma/checkin/?e=monthly-2027-01');
  r = await handleCgmaCheckin(req('/events/monthly-2027-01/manual', 'POST', { memberNo:2 }), env, deps({ admin:true }));
  assert.equal((await r.json()).name, '이영희');
  r = await handleCgmaCheckin(req('/events/monthly-2027-01/records'), env, deps({ admin:true }));
  const view = await r.json();
  assert.equal(view.records.length, 1); assert.equal(view.members.find(m => m.no === 2).checked, true); assert.equal(view.members.find(m => m.no === 1).checked, false);
  r = await handleCgmaCheckin(req(`/events/monthly-2027-01/records/${view.records[0].id}`, 'DELETE'), env, deps({ admin:true }));
  assert.equal((await r.json()).deleted, 1);
});

test('route serves only the check-in page and scripts with a strict CSP', async () => {
  assert.equal(isCgmaCheckinPath('/cgma/checkin/'), true);
  assert.equal(isCgmaCheckinPath('/cgma/check'), false);
  const files = { '/cgma/checkin/':['prototypes/cgma-checkin.html', 'text/html; charset=utf-8'], '/cgma/checkin/app.js':['prototypes/cgma-checkin.js', 'text/javascript'], '/cgma/checkin/admin/':['prototypes/cgma-checkin-admin.html', 'text/html; charset=utf-8'], '/cgma/checkin/admin/app.js':['prototypes/cgma-checkin-admin.js', 'text/javascript'], '/cgma/checkin/admin/qr.js':['my/vendor/qrcode.min.js', 'text/javascript'] };
  const env = { ASSETS:{ fetch:async request => { const f = files[new URL(request.url).pathname]; return f ? new Response(await readFile(new URL('../' + f[0], import.meta.url)), { headers:{ 'content-type':f[1] } }) : new Response('nf', { status:404 }); } } };
  let r = await routeCgmaCheckin(new Request('https://ekodi.kr/cgma/checkin/?e=assembly-2026'), env);
  assert.equal(r.status, 200); assert.match(r.headers.get('content-security-policy'), /script-src 'self'/); assert.match(await r.text(), /정회원 출석하기/);
  r = await routeCgmaCheckin(new Request('https://ekodi.kr/cgma/checkin/admin'), env);
  assert.equal(r.status, 308);
  r = await routeCgmaCheckin(new Request('https://ekodi.kr/cgma/checkin/admin/qr.js'), env);
  assert.equal(r.status, 200);
  r = await routeCgmaCheckin(new Request('https://ekodi.kr/cgma/checkin/', { method:'POST' }), env);
  assert.equal(r.status, 405);
  r = await routeCgmaCheckin(new Request('https://ekodi.kr/cgma/checkin/secret.json'), env);
  assert.equal(r.status, 404);
});

import {attendanceSummary} from '../cgma-checkin-api.js';
test('attendance uses matched roster IDs, separates uncertain rows and excludes guests',()=>{
 const m={no:1,store:'테스트',name:'가상'};
 const row={...m,memberNo:'1',kind:'member',method:'phone'};
 const roster=[m,{...m,no:2}];
 const result=attendanceSummary(roster,[row,{...row,method:'manual'},{...row,method:'unverified',memberNo:2},{...row,memberNo:3},{...row,store:'이전상호'},{kind:'guest'}]);
 assert.deepEqual([result.count,result.total,result.review,result.duplicates],[1,2,3,1]);
 assert.equal(attendanceSummary([m,m],[row]),null);
 assert.equal(attendanceSummary(roster,[row],true),null);
 assert.equal(attendanceSummary([],[]),null);
 assert.ok(Number.isFinite(Date.parse(result.asOf)));
});
