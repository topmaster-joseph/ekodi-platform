// MISSION-HISTORY-EVENTS-001 (2026-12-27 소유자 지시): 홈페이지에 등록된 행사는 항상 모두 연혁에 넣는다.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mergeMissionHistory, registeredMissionEvents, missionHistoryDay } from '../mission-history-events.js';
import worker from '../space-worker.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const history = read('space/ekodimission-history.page'), activities = read('space/ekodimission-activities.page');
const article = (key, date, title, extra = '') => `<article class="x" data-event-item data-activity-key="${key}"${extra}><time data-event-date="${date}"></time><h3>${title}</h3></article>`;
const count = (html, value) => html.split(value).length - 1;

test('등록된 행사는 빠짐없이 연혁에 있고 한 번씩만 나온다', () => {
  const merged = mergeMissionHistory(history, activities, '2999-12-31');
  const keys = [...merged.matchAll(/data-activity-keys="([^"]*)"/g)].flatMap((m) => m[1].split(' '));
  assert.equal(new Set(keys).size, keys.length);
  for (const event of registeredMissionEvents(activities)) assert.ok(keys.includes(event.key), event.key);
  assert.match(merged, /datetime="2026-12-18">12\.18–24<\/time><span>성탄 거리홍보활동/);
  assert.equal(count(merged, '제12회 사랑의 연탄 배달'), 1);
  assert.doesNotMatch(merged, /함께 나누는 성탄의 식탁/);
});

test('연혁에 적어 둔 줄은 하나도 사라지지 않는다', () => {
  const merged = mergeMissionHistory(history, activities, '2999-12-31');
  for (const [item] of history.matchAll(/<li(?: data| class="history-recurring|>)[^]*?<\/li>/g)) assert.ok(merged.includes(item), item);
});

test('시작일이 되어야 나오고, 새 연도는 맨 위에 생기며, 최근 순이다', () => {
  const added = article('270115-fukuoka', '2027-01-15', '2027 후쿠오카 선교여행') + article('270301-x', '2027-03-01', '봄 행사');
  assert.equal(mergeMissionHistory(history, added, '2027-01-14'), history);
  const merged = mergeMissionHistory(history, added, '2027-01-15');
  assert.match(merged, /<span>후쿠오카 선교여행<\/span>/);
  assert.doesNotMatch(merged, /봄 행사/);
  assert.ok(merged.indexOf('id="history-2027"') < merged.indexOf('id="history-2026"'));
  const all = mergeMissionHistory(history, activities, '2999-12-31');
  const days = [...all.slice(all.indexOf('id="history-2026"'), all.indexOf('id="history-2025"')).matchAll(/datetime="(2026-[^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(days, [...days].sort().reverse());
  assert.equal(missionHistoryDay('2026-07-31', '2026-08-01'), '07.31–08.01');
  assert.equal(missionHistoryDay('2023-10'), '10월');
});

test('운영 경로가 합친 연혁을 주고, 활동 자료를 못 읽어도 적어 둔 연혁은 보인다', async () => {
  const env = (broken) => ({ ASSETS: { fetch: async (request) => {
    const path = new URL(request.url).pathname;
    if (broken && path.includes('activities')) throw new Error('down');
    return new Response(read('space' + path));
  } } });
  const get = async (e) => { const r = await worker.fetch(new Request('https://ekodi.kr/mission/history'), e, {}); assert.equal(r.status, 200); return r.text(); };
  assert.match(await get(env(false)), /제12회 사랑의 연탄 배달/);
  assert.match(await get(env(true)), /제주 여름캠프/);
});
