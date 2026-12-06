import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const s = readFileSync(new URL('../workspace-admin-page.js', import.meta.url), 'utf8');

test('상인회 메뉴: 정회원 명단과 신청 승인을 "정회원 명단/승인" 하나로 합친다', () => {
  assert.match(s, /\['member','정회원 명단\/승인'\]/);
  assert.doesNotMatch(s, /\['applications','정회원 신청 승인'\]/);
  // 예전 주소(/cgma/admin/applications)도 합친 화면으로 연다.
  assert.match(s, /section==='member'\|\|section==='applications'\)\)return cgmaMemberAdmin\(\)/);
});

test('합친 화면: 가입신청 승인 패널 + 명단(추가등록 포함)을 함께 띄운다', () => {
  const fn = s.slice(s.indexOf('async function cgmaMemberAdmin('), s.indexOf('function statusAdmin('));
  assert.match(fn, /data-cgma-member-review-host/);
  assert.match(fn, /mountCgmaMemberAdmin\(\{root:listHost/);
  assert.match(fn, /cgmaEmbeddedAdmin\('applications',reviewHost\)/);
  assert.match(s, /async function cgmaEmbeddedAdmin\(key,embedHost=null\)/);
  assert.match(s, /if\(!embedHost\)summary\.replaceChildren\(\)/);
});
