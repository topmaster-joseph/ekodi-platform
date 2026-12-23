import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('mission mypage is routed, noindex and mirrors the church mypage tabs', async()=>{
  const w=await read('space-worker.js');
  assert.match(w,/\['\/ekodimission\/my','\/ekodimission-my\.page'\]/);
  assert.match(w,/MISSION_NOINDEX_PATHS=new Set\(\['\/ekodimission\/my',/);
  assert.match(w,/\['\/ekodimission\/assets\/my\.js','\/ekodimission-my\.js'\],\['\/ekodimission\/assets\/my\.css','\/ekodimission-my\.css'\]/);
  const page=await read('space/ekodimission-my.page');
  for(const tab of ['notices','saturday','devotion','community','giving','participation'])assert.match(page,new RegExp(`data-my-tab="${tab}"`));
  for(const sub of ['word','live','prep'])assert.match(page,new RegExp(`data-my-sub="${sub}"`));
  assert.match(page,/data-my-sub="prep"[^>]*hidden/,'prep sub-menu hidden until the server says manage');
  // 2026-12-23 소유자 지시(중복 삭제·설명 간단히): 관리자 카드·영문 머리말·탭과 같은 제목 없음, 참여현황은 「나의 참여」 탭 안에만.
  assert.doesNotMatch(page,/data-my-role|my-role-badge|class="eyebrow"|한 자리에서 살펴봅니다/);
  assert.doesNotMatch(page,/data-my-tab="(?!admin)\w+"[^>]*><small>/);
  assert.match(page,/id="panel-participation"[^>]*><h2 class="my-sr">나의 참여<\/h2><section class="ekodi-member-menu" data-ekodi-site-member-menu="ekodimission" hidden>/);
  assert.equal(page.match(/data-ekodi-site-member-menu/g).length,1);
  assert.match(page,/noindex,nofollow,noarchive/);
  assert.match(page,/href="\/ekodichurch\/my\/"/);
});

test('header links switch tabs in place so header and tab menu stay', async()=>{
  const js=await read('space/ekodimission-my.js');
  assert.match(js,/HEADER_TABS=/);
  assert.match(js,/header\.contains\(a\)/);
  assert.match(js,/e\.preventDefault\(\);\s*a\.closest\('details'\)/);
  assert.match(js,/state\.hidden=true/,'계정 이름은 머리글에만');
  // MYPAGE-MEMBER-ONLY-001 (2026-12-20): 모임준비실은 마이페이지에서 늘 숨고 「사이트관리」에서만 연다.
  assert.match(js,/if\(prepSub\)prepSub\.hidden=true;/);
  assert.match(js,/SUB_ALIASES=\{live:'live',prep:'word',word:'word'\}/);
  assert.match(js,/live\.removeAttribute\('href'\);live\.setAttribute\('aria-disabled','true'\)/);
  const shell=await read('space/ekodimission-shell.js');
  assert.match(shell,/const state=document\.createElement\('a'\);state\.href='\/ekodimission\/my\/';/,'머리글 사용자명이 선교회 마이페이지로(2026-12-23)');
  const sat=await read('space/ekodimission-saturday.js');
  assert.ok(sat.indexOf('window.EKODI_MISSION_SATURDAY_DETAILS=DETAIL_SATURDAYS')<sat.indexOf('if(!root)return;'));
});

test('mypage HTML carries no 준비중 text (production verifier rule); the live label is painted by script', async()=>{
  const page=await read('space/ekodimission-my.page');
  assert.doesNotMatch(page,/준비\s*중/);
});

test('hidden tabs stay hidden against mobile header button rules', async()=>{
  const css=await read('space/ekodimission-my.css');
  assert.match(css,/\.my-tabs button\[hidden\]\{display:none!important\}/);
});

test('mypage opens on 공지사항 first, read-only (2026-12-23)', async()=>{
  const page=await read('space/ekodimission-my.page'),js=await read('space/ekodimission-my.js');
  assert.equal(page.match(/data-my-tab="([^"]+)"/)[1],'notices');
  assert.match(page,/id="tab-notices"[^>]*aria-selected="true" tabindex="0"/);
  assert.match(page,/id="panel-saturday"[^>]*hidden>/);
  assert.match(js,/\[\/#notices\/,'notices'\]/,'머리글 공지는 이 탭을 연다');
  assert.match(js,/posts\?category=mission-notice/);
  assert.doesNotMatch(js,/innerHTML|method:'(?:POST|PATCH|PUT|DELETE)'/);
});
