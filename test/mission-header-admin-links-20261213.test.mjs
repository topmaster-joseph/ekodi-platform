import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
const shell=await readFile(new URL('../space/ekodimission-shell.js',import.meta.url),'utf8');
const myPage=await readFile(new URL('../space/ekodimission-my.page',import.meta.url),'utf8');
const myJs=await readFile(new URL('../space/ekodimission-my.js',import.meta.url),'utf8');
// MISSION-HEADER-USER-001 (owner 2026-12-19): 머리글은 공통 메뉴 + 「로그인」 또는 「사용자명·로그아웃」만.
// 사이트관리·플랫폼관리는 마이페이지 탭(서버 권한 확인 뒤 표시)으로 옮겼다.
test('mission header carries only login or user name + logout; admin links live in the mypage tabs',()=>{
  assert.doesNotMatch(shell,/dataset\.missionAdmin=/);
  assert.doesNotMatch(shell,/refreshMissionAdmin|MISSION_PLATFORM_ADMIN/);
  assert.match(shell,/row\.append\(state,login,logout\);/,'사용자명(→ 마이페이지) · 로그아웃 (2026-12-23)');
  assert.match(shell,/const state=document\.createElement\('a'\);state\.href='\/ekodimission\/my\/';/);
  assert.doesNotMatch(shell,/mission-auth-my|missionAuthMy/);
  assert.match(shell,/function missionDisplayName\(account\)\{[\s\S]*meta\.display_name\|\|meta\.full_name\|\|meta\.name[\s\S]*!name\.includes\('@'\)/,'메일 주소는 보이지 않는다');
  assert.match(shell,/christmasT\('로그아웃','Sign out'\)/);
  assert.match(myPage,/id="tab-admin" role="tab" data-my-tab="admin"[^>]*hidden>/);
  // 플랫폼관리는 공통 마이페이지 탭(/shell/site-mypage.js: 마이페이지·사이트관리·플랫폼관리)이 권한에 따라 그린다.
  assert.doesNotMatch(myPage,/tab-platform/);
  assert.match(myJs,/ekodi:site-admin-hub/);
});
test('mission mypage has a 소식지 tab whose panel is drawn by the shared newsletter module',()=>{
  assert.match(myPage,/id="tab-newsletter" role="tab" data-my-tab="newsletter" aria-controls="panel-newsletter"/);
  assert.match(myPage,/<section class="my-panel" id="panel-newsletter" role="tabpanel" aria-labelledby="tab-newsletter" tabindex="0" hidden>/);
  assert.match(myPage,/data-ekodi-newsletter-panel="mission"/);
});
test('mission language switch is two KO·EN buttons and the footer carries public facts only',()=>{
  assert.match(shell,/const KO_EN=Object\.freeze\(\[\['ko-KR','KO','한국어'\],\['en','EN','English'\]\]\);/);
  assert.doesNotMatch(shell,/document\.createElement\('select'\)/);
  assert.match(shell,/button\.setAttribute\('aria-pressed','false'\)/);
  assert.match(shell,/christmasT\('고유번호','Registration No\.'\),'120-82-72255'/);
  // MISSION-FOOTER-TRIM-001 (2026-12-26): 바닥글 소식지·마이페이지 링크는 뺀다(머리글 로그인 이름·마이페이지 소식지 탭에 있음).
  assert.doesNotMatch(shell,/anchor\('\/ekodimission\/my\/\?tab=newsletter'/);
  assert.match(shell,/anchor\('\/ekodimission\/transparency'/);
  assert.doesNotMatch(shell.slice(shell.indexOf('function normalizeMissionFooter'),shell.indexOf('function mountDevotionAuthNextToAdmin')),/010-|ekodimission@gmail\.com/,'선교회 바닥글에 개인 연락처를 넣지 않는다(문의는 문의 화면으로)');
});
