// LIVE-PROGRAM-001 · LIVE-TEST-001 (2026-12-31 소유자 지시): 기도회·모임·수시 라이브 선택, 왼쪽 화면 내용 관리, 안전한 시험방송.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';
import { cleanProgram, ticketDestinations } from '../live-relay-policy.js';
import { cloudRelayRoute } from '../live-interpretation-control.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const live = read('tenant-live.js');
const json = (_r, _e, body, status = 200) => ({ status, body });
const DB = { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) };
const allow = async t => t === 'ekodichurch' ? { config: { apiTenant: t }, actor: 'u' } : { response: { status: 403, body: { ok: false } } };
const call = (method, path, input, relay) => cloudRelayRoute({ request: { method }, env: { DB, LIVE_RELAY_CONTROL: relay }, url: new URL('https://ekodi.kr/api/realtime/cloud-relay' + path), input, json, requireHost: allow });

test('시험방송은 유튜브로만 나가고, 꺼 둔 채널은 어느 경우에도 나가지 않는다', () => {
  const rows = [{ id: 'y', platform: 'youtube', enabled: true }, { id: 'f', platform: 'facebook', enabled: true }, { id: 'z', platform: 'youtube', enabled: false }];
  assert.deepEqual(ticketDestinations(rows, 'test').map(d => d.id), ['y']);
  assert.deepEqual(ticketDestinations(rows, 'live').map(d => d.id), ['y', 'f']);
  assert.deepEqual(ticketDestinations(rows, undefined).map(d => d.id), ['y', 'f']);
});
test('시험 범위를 모르는 옛 중계장치면 시험 입장권을 내주지 않는다', async () => {
  const old = { issueTicket: async () => ({ ok: true, ticket: 'f'.repeat(64) }) };
  assert.equal((await call('POST', '/ticket', { tenant: 'ekodichurch', test: true }, old)).status, 503);
  assert.equal((await call('POST', '/ticket', { tenant: 'ekodichurch' }, old)).status, 200);
  const seen = []; const now = { issueTicket: async (t, o) => { seen.push(o); return { ok: true, ticket: 'a'.repeat(64), scope: o.test ? 'test' : 'live' }; } };
  assert.equal((await call('POST', '/ticket', { tenant: 'ekodichurch', test: true }, now)).status, 200);
  assert.deepEqual(seen, [{ test: true }]);
});
test('방송 내용은 방송 관리자만 읽고 저장하며, 모르는 종류와 제어 문자는 걸러진다', async () => {
  const saved = []; const relay = { programs: async () => ({ prayer: { text: 'a' } }), saveProgram: async (t, p) => { saved.push([t, p]); return { ok: true, activity: p.activity, program: p }; } };
  assert.equal((await call('GET', '/programs?tenant=other', null, relay)).status, 403);
  assert.equal((await call('POST', '/programs', { tenant: 'other', activity: 'prayer' }, relay)).status, 403);
  assert.deepEqual((await call('GET', '/programs?tenant=ekodichurch', null, relay)).body.programs, { prayer: { text: 'a' } });
  assert.equal((await call('POST', '/programs', { tenant: 'ekodichurch', activity: 'nope' }, relay)).status, 400);
  assert.equal((await call('POST', '/programs', { tenant: 'ekodichurch', activity: 'live', title: '라이브\n둘', text: '제목\r\n내용\u0007', layout: 'bad' }, relay)).status, 200);
  assert.deepEqual(saved, [['ekodichurch', { activity: 'live', title: '라이브 둘', text: '제목\n내용', layout: '' }]]);
  assert.equal(cleanProgram({ activity: 'live', text: 'x'.repeat(9000) }).program.text.length, 6000);
});
test('비공개 시험방은 홈페이지 「방송 중」 조회에 나오지 않고 녹화·공개하지 않는다', () => {
  assert.match(read('realtime-control.js'), /status='live' AND anonymous_viewers_enabled=1 ORDER BY updated_at DESC/);
  assert.match(live, /if\(state\.testMode\)Object\.assign\(body,\{publicViewers:false,recording:false/);
  assert.match(live, /5\*60\*1000/);
});
function program(now) {
  const src = live.slice(live.indexOf('/* LIVE-PROGRAM-001'));
  const part = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
  const ctx = { TENANT: 'ekodichurch', ORG: '에코디교회', NAMES: { sunday: '주일예배', saturday: '토요모임' }, Date, now };
  vm.createContext(ctx);
  vm.runInContext(part('  const kst=', '  const manual=') + ';Object.assign(this,{scheduled,pickDefault,toSlides,whenText});', ctx);
  return ctx;
}
test('일정에서 지금 또는 다음 방송을 고르고, 다른 사이트 모임과 시간 없는 절기는 뺀다', () => {
  const p = program(), items = [
    { source: 'ekodichurch', date: '2026-12-31', time: '23:30', title: '에코디 심야기도회', kind: 'recurring-prayer' },
    { source: 'ekodimission', date: '2027-01-02', time: '11:00', title: '토요모임', kind: 'recurring-meeting' },
    { source: 'ekodichurch', date: '2027-01-03', time: '11:00', title: '주일예배', kind: 'recurring-worship', description: '말씀 제목' },
    { source: 'ekodichurch', date: '2027-01-06', time: '', title: '주현절', kind: 'church-bulletin-event' }];
  const at = Date.parse('2026-12-31T11:20:00+09:00'), rows = p.scheduled(items, at);
  assert.deepEqual([...rows].map(r => r.activity), ['prayer', 'sunday']);
  assert.equal(p.pickDefault(rows, at).title, '에코디 심야기도회');
  assert.equal(p.pickDefault(rows, Date.parse('2027-01-03T11:40:00+09:00')).activity, 'sunday');
  assert.equal(rows[1].when, '1월 3일(일) 오전 11시'); assert.equal(rows[0].when, '12월 31일(목) 오후 11시 30분');
});
test('한 줄을 비우면 다음 화면이 된다', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(program().toSlides('제목\n내용 1\n내용 2\n\n\n둘째\n'))), [{ title: '제목', lines: ['내용 1', '내용 2'] }, { title: '둘째', lines: [] }]);
});
test('일정이 늦게 와도 직접 고른 방송을 덮어쓰지 않고, 지난 일정을 먼저 보여 준다', () => {
  assert.match(live, /touched=true;current=next/);
  assert.match(live, /const next=locked\|\|touched\|\|title/);
  assert.match(live, /localStorage\.getItem\(CACHE\)[\s\S]*shared-schedules/);
});
