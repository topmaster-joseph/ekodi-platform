import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { CHECKIN_MY_JS } from '../checkin-route.js';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function summary(nowIso, attendances) {
  const js = read('shell/site-mypage.js');
  const a = js.indexOf('async function fillParticipation'), src = js.slice(a, js.indexOf('\nfunction renderMy', a));
  const now = Date.parse(nowIso);
  class D extends Date { constructor(...v) { v.length ? super(...v) : super(now); } static now() { return now; } }
  const ctx = vm.createContext({ Date: D, T: ko => ko, when: () => '', ATTEND: { present: '출석' }, presence: async () => ({ status: 200, data: { attendances, requests: [] } }) });
  vm.runInContext(src, ctx);
  let out; return ctx.fillParticipation({ set: v => { out = Array.from(v).filter(Boolean).map(x => x.text); } }, { tenant: 'ekodi-church', site: 'church' }, 't').then(() => out);
}
const sunday = [{ starts_at: '2027-01-03T02:00:00Z', title: '주일예배', status: 'present' }];

test('PARTICIPATION-UPCOMING-001: 예배 시작 전에는 출석 예정·0회, 시작하면 출석·1회', async () => {
  assert.deepEqual(await summary('2027-01-03T03:19:00+09:00', sunday), ['2027년 참여 0회', '대기 0건', '주일예배 출석 예정']);
  assert.deepEqual(await summary('2027-01-03T11:00:00+09:00', sunday), ['2027년 참여 1회', '대기 0건', '최근 주일예배 출석']);
});
test('내 참여현황 화면과 전용메뉴 카드도 같은 기준이다', () => {
  assert.match(CHECKIN_MY_JS, /a\.filter\(x=>!upcoming\(x\)&&/);
  assert.match(CHECKIN_MY_JS, /upcoming\(x\)\?'출석 예정'/);
  assert.match(read('shell/site-member-menu.js'), /getTime\(\)<=Date\.now\(\)&&/);
});
