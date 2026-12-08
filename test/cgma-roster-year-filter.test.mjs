import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { toastKindForStatus, membershipYear } from '../cgma-member-admin.js';

const src = readFileSync(new URL('../cgma-member-admin.js', import.meta.url), 'utf8');

// 2026-12-07 owner report (mobile screenshot): "⏳ 동기화 중…" stayed on screen while nothing was being edited.
test('list refresh never raises the save toast; only save/delete/decision progress does', () => {
  assert.equal(toastKindForStatus('동기화 중'), '');
  assert.equal(toastKindForStatus('운영'), '');
  assert.equal(toastKindForStatus('저장 중'), 'busy');
  assert.equal(toastKindForStatus('삭제 중'), 'busy');
  assert.equal(toastKindForStatus('저장됨'), 'ok');
  assert.equal(toastKindForStatus('저장 실패'), 'error');
  assert.match(src, /else if\(kind\)saveToast\(m,kind\);else hideSaveToast\(\)/, 'a non-save status clears a lingering busy toast');
});

test('date column is 납부일자 and the roster can be viewed by 가입연도', () => {
  assert.match(src, /data-sort="joinedAt">납부일자<\/button>/);
  assert.doesNotMatch(src, />가입일<\/button>/);
  assert.match(src, /<select id="cgmaMemberYearFilter" aria-label="가입연도별 보기">/);
  // 2026-12-09: 관리자가 직접 고친 가입연도(year)가 있으면 그것, 없으면 납부일자 규칙
  assert.match(src, /const inYear=row=>!yearFilter\|\|String\(effectiveYear\(row\)\|\|''\)===yearFilter/);
  assert.match(src, /name="year" id="cgmaMemberYear"/);
  assert.match(src, /const base=yearRows\(\)/, 'search runs inside the selected year');
  assert.match(src, /rows=Array\.isArray\(data\.members\)\?data\.members:\[\];archiveRows=[^;]*;renderYearFilter\(\)/);
  // Year rule still follows the payment date: Dec of Y-1 .. Nov of Y => Y.
  assert.equal(String(membershipYear('25.12.03')), '2026');
  assert.equal(String(membershipYear('26.11.30')), '2026');
});

test('roster opens newest payment date first (2026-12-07 owner request)', async () => {
  const { paidDateKey } = await import('../cgma-member-admin.js');
  assert.match(src, /sort=\{key:'joinedAt',dir:'desc'\}/);
  assert.ok(paidDateKey('26.12.06') > paidDateKey('26.9.30'));
  assert.ok(paidDateKey('26.1.2') > paidDateKey('25.12.31'));
  assert.equal(paidDateKey('2026-03-05'), 20260305);
  assert.equal(paidDateKey(''), 0);
  assert.match(src, /sort\.key==='joinedAt'\?paidDateKey\(a\.joinedAt\)-paidDateKey\(b\.joinedAt\)\|\|Number\(a\.no\|\|0\)-Number\(b\.no\|\|0\)/);
});
