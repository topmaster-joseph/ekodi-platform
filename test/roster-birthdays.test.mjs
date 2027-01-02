import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { listRosterBirthdays } from '../roster-birthdays.js';
import { SHEET_LEDGERS } from '../sheet-ledger-admin.js';

const CHURCH = ['이름', '구분', '상태', '등록일', '연락처', '생년월일', '주소', '직분·역할', '비고'];
const MISSION = ['이름', '구분', '상태', '가입일', '연락처', '이메일', '소속', '역할', '비고', '생년월일'];
const fetcher = (church, mission) => async url => {
  const u = new URL(url), rows = u.pathname.includes(SHEET_LEDGERS['roster/ekodichurch'].sheetId) ? church : mission;
  if (!rows) return new Response('{}', { status: 403 });
  return new Response(JSON.stringify(u.searchParams.get('fields') ? { sheets: [{ properties: { sheetId: 0, title: 'T', index: 0 } }] } : { values: rows }));
};

test('roster birthdays carry only name, phone and birth date of current members', async () => {
  const church = [CHURCH, ['갑', '교인', '재적', '', '0101', '1977-10-19', '비공개 주소', '', '비공개 메모'], ['을', '교인', '별세', '', '', '1950-01-01'], ['병', '교인', '재적'], ['정', '교인', '재적', '', '', '1990-13-40']];
  const mission = [MISSION, ['무', '정회원', '활동', '', '0102', 'a@example.test', '', '', '', '2000-02-29']];
  const { people, failed } = await listRosterBirthdays('t', fetcher(church, mission));
  assert.deepEqual(failed, []);
  assert.deepEqual(people.map(p => [p.site, p.unit, p.name, p.phone, p.birth]).sort(), [['church', '교인', '갑', '0101', '1977-10-19'], ['mission', '회원', '무', '0102', '2000-02-29']]);
  assert.ok(people.every(p => /^roster:(church|mission):[0-9a-f]{24}$/.test(p.id) && Object.keys(p).length === 6));
  const moved = await listRosterBirthdays('t', fetcher([church[0], church[3], church[1]], mission));
  assert.equal(moved.people.find(p => p.name === '갑').id, people.find(p => p.name === '갑').id, 'id survives row moves');
});

test('one unavailable roster does not hide the other, and the list has no public route', async () => {
  const r = await listRosterBirthdays('t', fetcher(null, [MISSION, ['무', '정회원', '활동', '', '', '', '', '', '', '2000-02-29']]));
  assert.deepEqual([r.failed, r.people.length], [['church'], 1]);
  const worker = readFileSync(new URL('../storage-worker.js', import.meta.url), 'utf8');
  assert.match(worker, /export class RosterBirthdays extends WorkerEntrypoint \{\s*async list\(\)/);
  assert.equal(worker.match(/rosterBirthdays/g).length, 2);
});
