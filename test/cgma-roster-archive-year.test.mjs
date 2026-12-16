import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cheonggyeArchiveMembers } from '../google-drive-storage-control.js';

// Shape of the owner's '25년' tab (2026-12-07): title, blank, header from row 3, data with 만원 amounts,
// stray spaces in dates, a gap in 연번 and a '소계' row. Names here are placeholders.
const TAB = [
  ['상인회 정회원 현황(회비납부순)'], [], ['연번','일자','상호','이름','금액','비고(특이사항)'],
  ['1','24.12.30','가게A','회원1','5'],
  ['2','24.12.31','가게B','회원2','5'],
  ['58','   25.7.1','가게C','회원3','5'],
  ['60','25.8.3','가게B','회원2','10'],
  ['70','25.8.1','','회원4','5'],
  ['','소계','','0','0'],
];

test('previous-year tab parses into view-only members in won, skipping title/header/subtotal rows', () => {
  const list = cheonggyeArchiveMembers(TAB, { title:'25년', year:2025 }, new Map([['가게a|회원1','음식점']]));
  assert.equal(list.length, 5);
  assert.deepEqual(list.map(m => m.no), [1,2,58,60,70]);
  assert.equal(list[0].amount, 50000);
  assert.equal(list[3].amount, 100000);
  assert.equal(list[2].joinedAt, '25.7.1');
  assert.equal(list[0].category, '음식점');
  assert.equal(list[4].store, '');
  assert.ok(list.every(m => m.readonly === true && m.archiveYear === 2025 && m.sheet === '25년'));
});

test('list API returns the archive next to this year, and an archive failure never hides this year', () => {
  const src = readFileSync(new URL('../google-drive-storage-control.js', import.meta.url), 'utf8');
  assert.match(src, /const \{members,archive,duesYear,duesVerified\}=await cheonggyeListWithArchive\(env\); return json\(\{ok:true,scope:CHEONGGYE_SCOPE,members,archive,duesYear,duesVerified,/);
  assert.match(src, /const archive = await cheonggyeArchive\(snapshot\)\.catch\(error => \{ console\.error\('Cheonggye archive read failed', error\); return \[\]; \}\);/);
  assert.match(src, /previous:years\.slice\(1,4\)/);
});

test('admin screen shows past-year rows read-only and opens on the current year', () => {
  const ui = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');
  assert.match(ui, /archiveRows=\(Array\.isArray\(data\.archive\)\?data\.archive:\[\]\)\.flatMap/);
  assert.match(ui, /row\.readonly\?`<tr class="is-archive"/, 'archive rows have no data-row, so a click cannot open the editor');
  assert.doesNotMatch(ui.slice(ui.indexOf('row.readonly?`'), ui.indexOf('`:`<tr data-row=')), /data-row|data-edit|data-delete/);
  assert.match(ui, /if\(!yearChosen&&archiveRows\.length&&years\.length\)yearFilter=years\[0\]/);
  assert.match(ui, /yearRows=\(\)=>\[\.\.\.rows,\.\.\.archiveRows\]\.filter\(inYear\)/);
});
