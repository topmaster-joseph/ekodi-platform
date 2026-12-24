// MYPAGE-HEADER-SIMPLE-001 (2026-12-19 소유자 지시)
// "모든 마이페이지 속의 마이페이지 버튼옆의 최고관리자 문구는 삭제하고 플랫폼관리 메뉴는 권한에 따라 표시할 경우 사이트관리 탭메뉴버튼 옆으로
//  배치해줘. 헤더에는 공통메뉴와 로그인 또는 마이페이지 로그아웃 메뉴만 표시하고 마이페이지 클릭후에도 헤더와 푸터는 사용자페이지와 동일하게"
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { embedScript } from '../ekodi-newsletter-module.js';

const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');

test('마이페이지 버튼 옆 등급 문구(최고관리자 등) 없음, 플랫폼관리는 사이트관리 바로 옆', () => {
  const js = read('shell/site-mypage.js');
  const labels = js.slice(js.indexOf('function labels(data){'), js.indexOf('function signedOut(){'));
  assert.doesNotMatch(labels, /ekodi-mypage__badge/);
  assert.match(labels, /b\.replaceChildren\(name\);/, '버튼에는 「마이페이지」만(등급은 화면 낭독용 이름에만)');
  assert.match(js, /for\(const id of \['my','site','platform'\]\)/, '순서: 마이페이지 · 사이트관리 · 플랫폼관리');
  const css = read('shell/site-mypage.css');
  assert.match(css, /\.ekodi-mypage__tab--window\{background:#f4f6fa\}/);
  assert.doesNotMatch(css, /\.ekodi-mypage__tab--window\{margin-left:auto/);
  assert.ok(js.includes(JSON.stringify(css)), '스크립트에 담긴 스타일도 같다');
  // 상인회 고유 마이페이지도 같게
  assert.match(read('prototypes/cgma-my.js'), /tab\('my','마이페이지'\);/);
  assert.doesNotMatch(read('prototypes/cgma-my.html'), /\.my-top-link\{margin-left:auto/);
});

test('사이트 머리글: 공통 메뉴 + 「로그인」 또는 「사용자명」·「로그아웃」 — 별도 마이페이지·AI 칩·플랫폼관리 없음', () => {
  const auth = read('shell/unified-user-auth.js');
  assert.match(auth, /const siteHeader=Boolean\(siteSubject\(\)\)&&!inSiteAdmin;/);
  assert.match(auth, /if\(siteHeader\)\{node\.dataset\.ekodiSiteHeader='1';for\(const chip of document\.querySelectorAll\('\[data-ekodi-personal-ai-chip\]'\)\)chip\.remove\(\);\}else delete node\.dataset\.ekodiSiteHeader;/);
  // HEADER-NAME-MYPAGE-001 (소유자 2026-12-23): 이름이 마이페이지 링크, 별도 「마이페이지」 링크 없음
  assert.match(auth, /label\.href=myHref;label\.dataset\.ekodiAuthAction='my';/);
  assert.match(auth, /label\.textContent=display\?shortName\(display\):T\('마이페이지','My page'\);/);
  assert.match(auth, /if\(display\)label\.dataset\.ekodiUserContent='';/);
  assert.doesNotMatch(auth, /ekodi-unified-auth__who/);
  assert.match(auth, /const ownMy=ownMyLinks\(header,node\);/, '머리글의 다른 마이페이지 링크는 숨기고 주소는 이름이 이어받는다');
  // SITE-HEADER-NAME-002 (2026-12-20): 「EKODI 회원」 대체 문구 없음 — 이름이 없으면 계정 앞부분
  assert.ok(!auth.includes("'EKODI 회원'"));
  // SITE-HEADER-ORDER-001: 언어선택 · 이름 · 마이페이지 · 로그아웃, 사이트 자체 계정 표시가 있으면 중복 없음
  assert.match(auth, /languageControl\.insertAdjacentElement\('afterend',node\)/);
  assert.match(auth, /header\.querySelector\('\[data-ekodi-page-account\]'\)/);
  assert.match(read('shell/user-language.js'), /firstAccount\.insertAdjacentElement\('beforebegin',control\)/);
  assert.match(read('space/ekodimission-shell.js'), /row\.dataset\.ekodiPageAccount=''/);
  assert.match(auth, /if\(platformAdmin&&!siteSubject\(\)\)\{const pa=actionLink/, '사이트 머리글에는 플랫폼관리 없음(마이페이지 탭에서)');
  assert.match(auth, /\(siteHeader\?'h':'-'\)/, '표시 방식이 바뀌면 다시 그린다');
  assert.match(read('shell/personal-ai-switch.js'), /if\(!s\|\|!auth\|\|auth\.hidden\|\|auth\.dataset\.ekodiSiteHeader==='1'\)\{chip\?\.remove\(\);return;\}/);
  assert.match(read('shell/user-ui-shell.css'), /\.ekodi-unified-auth\[data-ekodi-unified-auth\]:has\(\[data-ekodi-auth-action\]\) \.ekodi-unified-auth__name\{display:inline-block;max-width:16ch;/, '휴대폰에서도 이름(마이페이지 링크) 보임');
});

test('마이페이지에서도 머리·바닥은 사용자 화면과 같다 — 상인회 머리, 소식지 링크 위치', () => {
  const html = read('prototypes/cgma-my.html');
  assert.match(html, /<header class="header cgma-shared-header" data-ekodi-fixed-header="v1">/);
  assert.match(html, /<div class="cgma-header-tabs" aria-label="상시 메뉴">\s*<a href="\/cgma\/#about">상인회 소개<\/a>\s*<a href="\/cgma\/#market-map">상권지도<\/a>\s*<a href="\/cgma\/#schedule">일정<\/a>\s*<a href="\/cgma\/#news">공지·소식<\/a>\s*<button type="button" id="cgmaMoreToggle"/);
  // 2026-12-19: 더보기 속 마이페이지 삭제, 사용자 이름 링크(로그아웃 앞)로 이동
  assert.doesNotMatch(html.slice(html.indexOf('id="cgmaMoreMenu"'), html.indexOf('</nav>')), /마이페이지/);
  assert.match(html, /cgma-mypage-nav\.js\?v=/, '이름·로그아웃은 상인회 공통 머리 파일이 그린다');
  assert.match(html, /<footer data-ekodi-footer><\/footer>/);
  assert.match(read('prototypes/cgma-my.js'), /\nfitFrame\(\);boot\(\);/, '「더보기」도 공통 머리 파일이 연다');
  // 소식지: 머리글은 사용자 화면과 같은 「소식지」, 「내 소식지 설정」은 마이페이지 안 자리로
  const embed = embedScript();
  assert.doesNotThrow(() => new Function(embed));
  assert.match(embed, /var kind=\/\^\\\/\[\^\/\]\+\\\/admin\(\\\/\|\$\)\/\.test\(p\)\?'admin':'public';/);
  assert.match(embed, /function placeMy\(\)\{var slot=document\.querySelector\('\[data-ekodi-newsletter-slot="my"\]'\);/);
  assert.match(embed, /if\(my\)\{placeMy\(\);window\.addEventListener\('ekodi:site-mypage',placeMy\)\}/);
  assert.match(read('shell/site-mypage.js'), /letter\.dataset\.ekodiNewsletterSlot='my';panel\.append\(letter\);\n  const lines=accountLines\(data,s\);/);
});

test('경영동문회 「회원 공간」 링크는 모두 마이페이지 회원 공간 탭으로', () => {
  const page = read('mnubiz-public-page.js');
  assert.doesNotMatch(page, /href="\/mnubiz\/members"/);
  assert.equal((page.match(/href="\/mnubiz\/\?view=my&amp;member=profile"/g) || []).length, 4);
  assert.match(read('shell/site-mypage.js'), /searchParams\.get\('member'\)\|\|String\(location\.hash\|\|''\)\.replace\(\/\^#\(\?:mb-\)\?\/,''\)/, '#mb-directory 같은 예전 주소도 그 탭으로');
});

// SITE-HEADER-USER-001 (소유자 2026-12-20, 교회 머리글과 같게) · LANG-KO-EN-001 · 소식지 마이페이지 패널
test('site headers read 사용자명(→ 마이페이지) · 로그아웃, KO·EN buttons, and the mypage newsletter slot draws the panel', () => {
  const auth = read('shell/unified-user-auth.js');
  const lang = read('shell/user-language.js');
  assert.match(lang, /function isLocaleReady\(locale\)\{const next=normalize\(locale\)\|\|FALLBACK_LOCALE;return KO_EN\.has\(next\)&&readyLocales\(\)\.includes\(next\);\}/, '다른 언어 주소는 한국어로');
  assert.match(read('shell/user-ui-shell.css'), /\.ekodi-user-language__option\[aria-pressed="true"\]\{/);
  const embed = embedScript();
  assert.match(embed, /function placeMy\(\)\{var slot=document\.querySelector\('\[data-ekodi-newsletter-slot="my"\]'\);if\(!slot\|\|document\.querySelector\('\[data-ekodi-newsletter-panel\]'\)\)return;/);
});
